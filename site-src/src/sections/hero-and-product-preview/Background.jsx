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

// A folded light field rendered at low internal resolution with ordered stippling.
export default function Background() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let gl = null;
    try {
      gl = canvas.getContext('webgl', {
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

    const vert = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
    const frag = `precision mediump float;
uniform vec2 size;
uniform float time;
vec3 light(vec2 pixel){
  vec2 p=(pixel-size*.5)/max(size.y,1.);
  float t=time*.185+9.5168;
  float breath=.5+.25*(sin(time*.165+1.)-sin(time*.2475));
  vec2 v=(p-vec2(-.44,-.9))*(.8-breath*.09);
  float angle=1.292446;
  v=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*v;
  mat2 fold=mat2(cos(2.1116742),sin(2.1116742),-.9693301,cos(2.1116742));
  vec3 total=vec3(0.);
  for(int j=0;j<26;j++){
    float i=float(j)*3.076923+1.;
    v.x-=sin(v.y*.398990+t+i*.007)*.1570156;
    v.y-=sin(v.x*2.9631626-t+i*.02)*.02137374;
    v=fold*v*.9537881;
    vec2 q=(v-vec2(.3300638+breath*.1,.00528014))*vec2(2.0441445,.1460943);
    float g=.0058/(dot(q,q)+.0055)*(.25+breath*.4)*exp2(-length(v)*.26);
    float shade=sin(i*.1421904+t*1.2+length(v)*2.164926)*.5+.5;
    float hue=6.2831853*(.755+.01*shade),L=.6+.313817*shade,C=.17*(.75+.35*shade);
    float aa=C*cos(hue),bb=C*sin(hue);
    vec3 lms=vec3(L+.3963378*aa+.2158038*bb,L-.1055613*aa-.0638542*bb,L-.0894842*aa-1.2914855*bb);
    lms=lms*lms*lms;
    vec3 tint=vec3(
      dot(lms,vec3(4.0767417,-3.3077116,.2309699)),
      dot(lms,vec3(-1.268438,2.6097574,-.3413194)),
      dot(lms,vec3(-.0041961,-.7034186,1.7076147))
    );
    total+=g*clamp(tint,0.,1.);
  }
  total=(total*(2.51*total+.03))/(total*(2.43*total+.59)+.14);
  total=pow(clamp(total,0.,1.),vec3(.85,.92,.98));
  return total;
}
void main(){
  vec2 px=gl_FragCoord.xy;
  vec3 l=light(px);
  float gx=mod(floor(px.x),4.),gy=mod(floor(px.y),4.);
  float b=0.;
  if(gy<1.){if(gx<1.)b=.94118;else if(gx<2.)b=.47059;else if(gx<3.)b=.82353;else b=.35294;}
  else if(gy<2.){if(gx<1.)b=.29412;else if(gx<2.)b=.70588;else if(gx<3.)b=.11765;else b=.58824;}
  else if(gy<3.){if(gx<1.)b=.76471;else if(gx<2.)b=.23529;else if(gx<3.)b=.88235;else b=.41176;}
  else{if(gx<1.)b=.05882;else if(gx<2.)b=.52941;else if(gx<3.)b=.17647;else b=.64706;}
  float lev=dot(l,vec3(.2126,.7152,.0722));
  float quant=pow(floor(pow(max(lev,0.),.8)*8.+b)/8.,1.25);
  vec3 d=l*quant/max(lev,.0001);
  l=mix(l,d,smoothstep(.03,.14,lev)*.32);
  vec3 bg=vec3(.070588,.337255,.847059);
  gl_FragColor=vec4(bg+l*(1.-bg),1.);
}`;

    const compile = (type, src) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, vert);
    const fs = compile(gl.FRAGMENT_SHADER, frag);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }
    const pr = gl.createProgram();
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.linkProgram(pr);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      gl.deleteProgram(pr);
      return;
    }

    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const res = gl.getUniformLocation(pr, 'size');
    const timer = gl.getUniformLocation(pr, 'time');

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let start = performance.now();
    let last = 0;
    let inView = true;
    let docVisible = !document.hidden;
    let lost = false;
    let w = 0;
    let h = 0;

    const drawFrame = (now) => {
      if (lost || !w || !h) return;
      gl.uniform2f(res, w, h);
      gl.uniform1f(timer, reduced ? 1 : (now - start) / 1000);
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
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (!cw || !ch) return;
      const [nw, nh] = calcSize(cw, ch);
      if (nw !== w || nh !== h) {
        w = canvas.width = nw;
        h = canvas.height = nh;
        gl.viewport(0, 0, w, h);
        drawFrame(performance.now());
      }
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

    if (inView && docVisible) {
      drawFrame(start);
      startLoop();
    }

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      gl.deleteProgram(pr);
      gl.deleteBuffer(buf);
    };
  }, []);

  return <canvas ref={ref} className="hero-field" aria-hidden="true" />;
}
