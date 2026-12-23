import { useEffect, useRef } from 'react';

const MAX_W = 480;
const MAX_H = 320;
const SCALE = 0.32;
const FRAME_MS = 45;

function calcScale(cssW, cssH) {
  let sx = SCALE;
  let sy = SCALE;
  if (cssW * sx > MAX_W) sx = MAX_W / cssW;
  if (cssH * sy > MAX_H) sy = MAX_H / cssH;
  const s = Math.min(sx, sy);
  return { w: Math.max(1, Math.round(cssW * s)), h: Math.max(1, Math.round(cssH * s)), s };
}

// Procedural silk field anchored to the four-column grid.
// Single field() evaluation per pixel at low internal resolution.
const vertex = `#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}`;

const fragment = `#version 300 es
precision mediump float;
uniform vec2 size;
uniform vec2 offset;
uniform float time;
out vec4 outputColor;
vec3 tint(float l,float c,float h){
  vec2 ab=c*vec2(cos(h),sin(h));
  vec3 v=vec3(l)+vec3(
    dot(ab,vec2(.3963378,.2158038)),
    dot(ab,vec2(-.1055613,-.0638542)),
    dot(ab,vec2(-.0894842,-1.2914855))
  );
  v=v*v*v;
  return clamp(vec3(
    dot(v,vec3(4.0767417,-3.3077116,.2309699)),
    dot(v,vec3(-1.268438,2.6097574,-.3413194)),
    dot(v,vec3(-.0041961,-.7034186,1.7076147))
  ),0.,1.);
}
vec3 field(vec2 pixel){
  vec2 p=(pixel-size*.5)/max(size.y,1.);
  float breath=.5+.25*(sin(time*.36755+1.)-sin(time*.551325));
  vec2 u=(p-vec2(-.444135,-.564267))*(1.021-breath*.090945);
  float angle=1.292446;
  u=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*u;
  float flow=time*.411236+9.51678;
  mat2 fold=mat2(cos(2.111674),sin(2.111674),-.96933,cos(2.111674));
  vec3 light=vec3(0);
  for(int layer=0;layer<24;layer++){
    float n=float(layer)*3.333333+1.;
    u-=vec2(sin(u.y*.39899+flow+n*.007)*.157016,0.);
    u.y-=sin(u.x*2.963163-flow+n*.02)*.021374;
    u=fold*u*.953788;
    vec2 d=(u-vec2(.330064+breath*.1,.00528))*vec2(2.044144,.146094);
    float power=.0068/(dot(d,d)+.0055)*(.25+breath*.4)*exp2(-length(u)*.26);
    float k=.5+.5*sin(n*.14219+flow*1.2+length(u)*2.164926);
    light+=power*tint(.6+.313817*k,.17*(.75+.35*k),(.755+.01*k)*6.2831853);
  }
  light=(light*(2.51*light+.03))/(light*(2.43*light+.59)+.14);
  return pow(clamp(light,0.,1.),vec3(.85,.92,.98));
}
float threshold(ivec2 p){
  int i=(p.x%4)*4+p.y%4;
  float b[16]=float[16](
    .94118,.29412,.76471,.05882,
    .47059,.70588,.23529,.52941,
    .82353,.11765,.88235,.17647,
    .35294,.58824,.41176,.64706
  );
  return b[i];
}
void main(){
  vec2 pixel=gl_FragCoord.xy+offset;
  vec3 ground=vec3(.070588,.337255,.847059);
  vec3 smoothInk=field(pixel);
  float value=dot(smoothInk,vec3(.2126,.7152,.0722));
  float quant=pow(floor(pow(max(value,0.),.8)*8.+threshold(ivec2(floor(pixel))))/8.,1.25);
  vec3 grain=smoothInk*quant/max(value,.0001);
  vec3 result=ground+mix(smoothInk,grain,smoothstep(.03,.14,value)*.32)*(1.-ground);
  outputColor=vec4(clamp(result,0.,1.),1.);
}`;

export default function Silk() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let gl = null;
    try {
      gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      });
    } catch {
      return;
    }
    if (!gl) return;

    const compile = (type, source) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, vertex);
    const fs = compile(gl.FRAGMENT_SHADER, fragment);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    gl.useProgram(program);
    const resolution = gl.getUniformLocation(program, 'size');
    const offset = gl.getUniformLocation(program, 'offset');
    const clock = gl.getUniformLocation(program, 'time');

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let last = 0;
    const start = performance.now();
    let inView = false;
    let docVisible = !document.hidden;
    let lost = false;

    const drawFrame = (now) => {
      if (lost || !canvas.width || !canvas.height) return;
      gl.uniform1f(clock, reduced ? 0 : ((now - start) / 1000) * 0.45);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = (now) => {
      rafId = 0;
      if (lost || !inView || !docVisible) return;
      if (now - last >= FRAME_MS) {
        last = now;
        drawFrame(now);
      }
      if (!reduced) rafId = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (lost || !inView || !docVisible || reduced || rafId) return;
      rafId = requestAnimationFrame(loop);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const resize = () => {
      if (lost) return;
      const box = canvas.getBoundingClientRect();
      const gridEl = canvas.closest('.story-grid');
      if (!box.width || !box.height || !gridEl) return;
      const grid = gridEl.getBoundingClientRect();
      const { w, h, s } = calcScale(box.width, box.height);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(resolution, Math.max(1, (grid.width - 2) * s), Math.max(1, (grid.height - 2) * s));
      gl.uniform2f(offset, (box.left - grid.left - 1) * s, (grid.bottom - box.bottom - 1) * s);
      drawFrame(performance.now());
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView && docVisible) {
          drawFrame(performance.now());
          startLoop();
        } else {
          stopLoop();
        }
      },
      { rootMargin: '100px' }
    );
    io.observe(canvas);

    const onVisibility = () => {
      docVisible = !document.hidden;
      if (inView && docVisible) startLoop();
      else stopLoop();
    };
    const onContextLost = (e) => {
      e.preventDefault();
      lost = true;
      stopLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onContextLost);

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      gl.deleteProgram(program);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" />;
}
