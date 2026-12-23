import { useEffect, useRef } from 'react';

const MAX_W = 480;
const MAX_H = 320;
const SCALE = 0.3;
const FRAME_MS = 45;

function calcSize(cssW, cssH) {
  let w = Math.max(1, Math.round(cssW * SCALE));
  let h = Math.max(1, Math.round(cssH * SCALE));
  const cap = Math.min(1, MAX_W / w, MAX_H / h);
  if (cap < 1) {
    w = Math.max(1, Math.round(w * cap));
    h = Math.max(1, Math.round(h * cap));
  }
  return [w, h];
}

// Single-pass low-resolution light field with ordered stippling.
const vertex = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

const fragment = `#version 300 es
precision mediump float;
uniform vec2 size;
uniform float time;
out vec4 color;
const mat4 pattern=mat4(
  .94118,.29412,.76471,.05882,
  .47059,.70588,.23529,.52941,
  .82353,.11765,.88235,.17647,
  .35294,.58824,.41176,.64706
);
vec3 tint(float l,float c,float h){
  vec2 ab=c*vec2(cos(h),sin(h));
  vec3 v=vec3(
    l+.39633778*ab.x+.21580376*ab.y,
    l-.10556135*ab.x-.06385417*ab.y,
    l-.08948418*ab.x-1.29148555*ab.y
  );
  v=v*v*v;
  return clamp(vec3(
    dot(v,vec3(4.07674166,-3.30771159,.23096993)),
    dot(v,vec3(-1.268438,2.6097574,-.3413194)),
    dot(v,vec3(-.00419609,-.70341861,1.7076147))
  ),0.,1.);
}
void main(){
  float b=.5+.25*(sin(time*.36755006+1.)-sin(time*.55132509));
  float phase=9.5167815+time*.41123604;
  vec2 p=(gl_FragCoord.xy/max(size,vec2(1.))-.5)*vec2(size.x/max(size.y,1.),1.);
  vec2 q=(p-vec2(-.44,-.9))*(.8-b*.09094518);
  float a=1.29244596;
  q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
  mat2 fold=mat2(cos(2.1116742),sin(2.1116742),-.96933013,cos(2.1116742));
  vec3 light=vec3(0);
  for(int j=0;j<26;j++){
    float i=float(j)*3.076923+1.;
    q-=vec2(sin(q.y*.39899003+phase+i*.007)*.15701559,0);
    q.y-=sin(q.x*2.96316262-phase+i*.02)*.02137374;
    q=fold*q*.95378811;
    vec2 d=(q-vec2(.33006376+b*.1,.00528014))*vec2(2.04414448,.14609429);
    float energy=.0058/(dot(d,d)+.0055)*(.25+b*.4)*exp2(-length(q)*.26);
    float k=.5+.5*sin(i*.1421904+phase*1.2+length(q)*2.16492594);
    light+=energy*tint(.6+.31381671*k,.17*(.75+.35*k),6.2831853*(.755+.01*k));
  }
  vec3 ink=light*(2.51*light+.03)/(light*(2.43*light+.59)+.14);
  ink=pow(clamp(ink,0.,1.),vec3(.85,.92,.98));
  float l=dot(ink,vec3(.2126,.7152,.0722));
  ivec2 at=ivec2(mod(floor(gl_FragCoord.xy),4.));
  float stepTone=pow(floor(pow(max(l,0.),.8)*8.+pattern[at.x][at.y])/8.,1.25);
  vec3 bg=vec3(.07058824,.3372549,.8470588);
  vec3 c=bg+mix(ink,ink*stepTone/max(l,.0001),smoothstep(.03,.14,l)*.32)*(1.-bg);
  color=vec4(clamp(c,0.,1.),1);
}`;

export default function BlueField() {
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
    const sizeLoc = gl.getUniformLocation(program, 'size');
    const timeLoc = gl.getUniformLocation(program, 'time');

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;
    let lastInput = performance.now();
    let inView = false;
    let docVisible = !document.hidden;
    let lost = false;

    const input = () => {
      lastInput = performance.now();
    };
    const inputEvents = ['pointermove', 'pointerdown', 'scroll', 'wheel', 'keydown', 'touchstart'];
    inputEvents.forEach((e) => window.addEventListener(e, input, { passive: true }));

    const drawFrame = () => {
      if (lost || !width || !height) return;
      gl.uniform2f(sizeLoc, width, height);
      gl.uniform1f(timeLoc, elapsed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = (now) => {
      rafId = 0;
      if (lost || !inView || !docVisible) return;
      if (now - last >= FRAME_MS) {
        const dt = Math.min((now - last) / 1000, 0.1);
        last = now;
        if (!reduced && now - lastInput < 30000) elapsed += dt * 0.45;
        drawFrame();
      }
      if (!reduced) rafId = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (lost || !inView || !docVisible || reduced || rafId) return;
      last = performance.now();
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
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (!cw || !ch) return;
      const [nw, nh] = calcSize(cw, ch);
      if (width !== nw || height !== nh) {
        width = canvas.width = nw;
        height = canvas.height = nh;
        gl.viewport(0, 0, width, height);
        drawFrame();
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView && docVisible) {
          drawFrame();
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
      inputEvents.forEach((e) => window.removeEventListener(e, input));
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      gl.deleteProgram(program);
    };
  }, []);

  return <canvas className="blue-field" ref={ref} aria-hidden="true" />;
}
