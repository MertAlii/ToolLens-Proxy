import { useEffect, useRef, useState } from "react";
import { Mesh, Program, Renderer, Triangle, Vec3 } from "ogl";
import { useApp } from "../../lib/theme";

const VERT = `
  precision highp float;
  attribute vec2 position;
  attribute vec2 uv;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAG = `
  precision highp float;
  uniform float iTime;
  uniform vec3 iResolution;
  uniform float hue;
  uniform float hover;
  uniform float rot;
  uniform float hoverIntensity;
  varying vec2 vUv;

  vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  vec4 draw(vec2 uv) {
    float h = fract(hue / 360.0);
    vec3 c1 = hsv2rgb(vec3(h, 0.88, 0.96));
    vec3 c2 = hsv2rgb(vec3(fract(h + 0.085), 0.76, 0.88));
    vec3 c3 = hsv2rgb(vec3(fract(h - 0.055), 0.62, 1.0));
    float ang = atan(uv.y, uv.x);
    float len = length(uv);
    float n = noise(uv * 2.5 + vec2(iTime * 0.35, -iTime * 0.25));
    float ring = smoothstep(0.92, 0.78, len) * smoothstep(0.32, 0.60, len + n * 0.12);
    float hilight = smoothstep(0.46, 0.0, abs(len - 0.56 + sin(ang * 2.0 + iTime) * 0.04));
    vec3 col = mix(c2, c1, 0.5 + 0.5 * cos(ang + iTime * 0.5));
    col = mix(col, c3, hilight * 0.78);
    float alpha = clamp(ring * 1.2 + hilight * 0.48 * smoothstep(0.94, 0.74, len), 0.0, 1.0);
    return vec4(col, alpha);
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy * 2.0 - iResolution.xy) / min(iResolution.x, iResolution.y);
    float c = cos(rot); float s = sin(rot);
    uv = mat2(c, -s, s, c) * uv;
    uv.x += hover * hoverIntensity * 0.08 * sin(uv.y * 8.0 + iTime);
    uv.y += hover * hoverIntensity * 0.08 * sin(uv.x * 8.0 + iTime);
    gl_FragColor = draw(uv);
  }
`;

export function Orb({
  hue = 215,
  hoverIntensity = 0.2,
  rotateOnHover = true,
  forceHoverState = false,
  size = 24,
  className = "",
}: {
  hue?: number;
  hoverIntensity?: number;
  rotateOnHover?: boolean;
  forceHoverState?: boolean;
  size?: number;
  className?: string;
}) {
  const { resolvedReducedMotion } = useApp();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({ hue, hoverIntensity, rotateOnHover, forceHoverState });
  propsRef.current = { hue, hoverIntensity, rotateOnHover, forceHoverState };
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let raf = 0;
    try {
      const renderer = new Renderer({ alpha: true, premultipliedAlpha: false, dpr: Math.max(window.devicePixelRatio || 1, 2) });
      const gl = renderer.gl;
      gl.clearColor(0, 0, 0, 0);
      host.appendChild(gl.canvas);
      gl.canvas.style.width = "100%";
      gl.canvas.style.height = "100%";
      gl.canvas.style.display = "block";

      const geometry = new Triangle(gl);
      const program = new Program(gl, {
        vertex: VERT,
        fragment: FRAG,
        uniforms: {
          iTime: { value: 0 },
          iResolution: { value: new Vec3(size, size, 1) },
          hue: { value: propsRef.current.hue },
          hover: { value: 0 },
          rot: { value: 0 },
          hoverIntensity: { value: propsRef.current.hoverIntensity },
        },
      });
      const mesh = new Mesh(gl, { geometry, program });

      const resize = () => {
        const w = host.clientWidth || size;
        const h = host.clientHeight || size;
        renderer.setSize(w, h);
        program.uniforms.iResolution.value.set(gl.canvas.width, gl.canvas.height, gl.canvas.width / Math.max(1, gl.canvas.height));
      };
      resize();

      let pointerHover = false;
      let curHover = propsRef.current.forceHoverState ? 1 : 0;
      let rot = 0;
      let last = performance.now();

      const onEnter = () => { pointerHover = true; };
      const onLeave = () => { pointerHover = false; };
      host.addEventListener("pointerenter", onEnter);
      host.addEventListener("pointerleave", onLeave);

      const renderFrame = (now: number) => {
        const p = propsRef.current;
        const dt = Math.min(0.05, (now - last) * 0.001);
        last = now;
        const targetHover = pointerHover || p.forceHoverState ? 1 : 0;
        curHover += (targetHover - curHover) * 0.1;
        if (!resolvedReducedMotion) {
          program.uniforms.iTime.value = now * 0.001;
          if (p.rotateOnHover && curHover > 0.02) rot += dt * 0.4;
        }
        program.uniforms.hover.value = curHover;
        program.uniforms.rot.value = rot;
        program.uniforms.hue.value = p.hue;
        program.uniforms.hoverIntensity.value = p.hoverIntensity;
        renderer.render({ scene: mesh });
        if (!resolvedReducedMotion) raf = requestAnimationFrame(renderFrame);
      };
      raf = requestAnimationFrame(renderFrame);

      return () => {
        cancelAnimationFrame(raf);
        host.removeEventListener("pointerenter", onEnter);
        host.removeEventListener("pointerleave", onLeave);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        if (gl.canvas.parentElement === host) host.removeChild(gl.canvas);
      };
    } catch {
      setFallback(true);
      return undefined;
    }
  }, [size, resolvedReducedMotion]);

  if (fallback) {
    return (
      <span
        className={`inline-block rounded-full shrink-0 ${className}`}
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 30% 30%, hsl(${hue} 90% 68%), hsl(${hue} 85% 50%) 58%, hsl(${(hue + 28) % 360} 75% 42%))`,
          boxShadow: "inset 0 1px 2px rgba(255,255,255,0.6)",
        }}
        aria-hidden="true"
      />
    );
  }

  return <div ref={hostRef} className={`inline-block shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden="true" />;
}
