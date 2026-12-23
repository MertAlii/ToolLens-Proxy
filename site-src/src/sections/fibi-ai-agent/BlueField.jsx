import React, { useEffect, useRef } from 'react';

const MAX_W = 480;
const MAX_H = 320;
const SCALE = 0.32;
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

// Procedural blue silk rendered at low internal resolution with gentle stippling.
export default function BlueField() {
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

    const vs = compile(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
    const fs = compile(
      gl.FRAGMENT_SHADER,
      `precision mediump float;
uniform vec2 resolution;
uniform float time;
void main(){
  vec2 pixel=gl_FragCoord.xy;
  vec2 p=(pixel-resolution*.5)/max(resolution.y,1.);
  float t=time*.4;
  float breathe=sin(time*.16)*.035;
  vec2 u=p-vec2(-.425,.39);
  float a=-.24;
  u=mat2(cos(a),sin(a),-sin(a),cos(a))*u;
  float sum=0.;
  for(int k=0;k<26;k++){
    float i=float(k)*3.461538;
    u+=vec2(sin(u.y*.55+t+i*.008)*-.112,sin(u.x*2.26-t+i*.022)*-.022);
    u=mat2(-.539,.842,-.956,-.539)*u*.958;
    vec2 q=(u-vec2(.386+breathe,.048))*vec2(2.42,.194);
    sum+=.0052/(dot(q,q)+.0048)*exp(-length(u)*.32);
  }
  float light=1.-exp(-sum*.9);
  light=pow(max(light,0.),2.35);
  vec3 blue=vec3(.085,.34,.865);
  vec3 pale=vec3(.89,.97,1.);
  vec3 col=mix(blue,pale,smoothstep(.2,.88,light));
  vec2 cell=floor(pixel);
  vec2 lo=mod(cell,2.);
  vec2 hi=mod(floor(cell/2.),2.);
  float threshold=(4.*(mod(lo.x+lo.y,2.)*2.+lo.y)+(mod(hi.x+hi.y,2.)*2.+hi.y)+.5)/16.;
  float dither=(step(threshold,fract(light*12.))-.5)*.06;
  col+=dither*(.3+sin(light*3.14)*.7);
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`
    );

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
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pLoc = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(pLoc);
    gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 0, 0);
    const resLoc = gl.getUniformLocation(program, 'resolution');
    const timeLoc = gl.getUniformLocation(program, 'time');

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    const start = performance.now();
    let last = 0;
    let inView = false;
    let docVisible = !document.hidden;
    let lost = false;
    let w = 0;
    let h = 0;

    const drawFrame = (now) => {
      if (lost || !w || !h) return;
      gl.uniform2f(resLoc, w, h);
      gl.uniform1f(timeLoc, reduced ? 0 : (now - start) / 1000);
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

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      gl.deleteProgram(program);
      gl.deleteBuffer(buf);
    };
  }, []);

  return <canvas ref={ref} className="blue-field" aria-hidden="true" />;
}
