import { useEffect, useRef, useState } from "react";
import { Color, Mesh, Program, Renderer, Triangle } from "ogl";
import { useApp } from "../../lib/theme";

const VERT = `
  attribute vec2 position;
  void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

const FRAG = `
  precision highp float;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec3 uColor1;
  uniform vec3 uColor2;
  uniform vec3 uColor3;
  uniform float uAlpha;

  float wave(vec2 uv, float freq, float speed, float offset) {
    return sin(uv.x * freq + uTime * speed + offset) * 0.5 + 0.5;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uResolution.xy;
    float w1 = wave(uv, 2.4, 0.14, 0.0);
    float w2 = wave(uv.yx, 1.9, -0.11, 1.7);
    vec3 col = mix(uColor1, uColor2, smoothstep(0.1, 0.9, w1));
    col = mix(col, uColor3, smoothstep(0.25, 0.95, w2) * 0.6);
    float mask = smoothstep(1.1, 0.05, uv.y) * 0.85 + 0.15;
    gl_FragColor = vec4(col, uAlpha * mask);
  }
`;

export function Aurora({ className = "" }: { className?: string }) {
  const { resolvedTheme, resolvedReducedMotion } = useApp();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);
  const isDark = resolvedTheme === "dark";

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let raf = 0;
    try {
      const renderer = new Renderer({ alpha: true, premultipliedAlpha: true, dpr: 1 });
      const gl = renderer.gl;
      gl.clearColor(0, 0, 0, 0);
      host.appendChild(gl.canvas);
      gl.canvas.style.width = "100%";
      gl.canvas.style.height = "100%";
      gl.canvas.style.display = "block";

      const c1 = new Color(isDark ? "#0a2a5e" : "#dbeafe");
      const c2 = new Color(isDark ? "#281956" : "#ede9fe");
      const c3 = new Color(isDark ? "#0c3b4a" : "#cffafe");

      const geometry = new Triangle(gl);
      const program = new Program(gl, {
        vertex: VERT,
        fragment: FRAG,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uResolution: { value: [host.clientWidth || 800, host.clientHeight || 600] },
          uColor1: { value: c1 },
          uColor2: { value: c2 },
          uColor3: { value: c3 },
          uAlpha: { value: isDark ? 0.34 : 0.42 },
        },
      });
      const mesh = new Mesh(gl, { geometry, program });

      const onResize = () => {
        const w = host.clientWidth || 800;
        const h = host.clientHeight || 600;
        renderer.setSize(w, h);
        program.uniforms.uResolution.value = [gl.canvas.width, gl.canvas.height];
      };
      onResize();
      window.addEventListener("resize", onResize);

      const renderFrame = (now: number) => {
        if (!resolvedReducedMotion) program.uniforms.uTime.value = now * 0.001;
        renderer.render({ scene: mesh });
        if (!resolvedReducedMotion) raf = requestAnimationFrame(renderFrame);
      };
      raf = requestAnimationFrame(renderFrame);

      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", onResize);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        if (gl.canvas.parentElement === host) host.removeChild(gl.canvas);
      };
    } catch {
      setFallback(true);
      return undefined;
    }
  }, [isDark, resolvedReducedMotion]);

  if (fallback) {
    return (
      <div
        className={`pointer-events-none ${className}`}
        style={{
          background: isDark
            ? "radial-gradient(ellipse at 18% 10%, rgba(10,132,255,0.18), transparent 55%), radial-gradient(ellipse at 84% 12%, rgba(94,92,230,0.16), transparent 50%)"
            : "radial-gradient(ellipse at 18% 10%, rgba(0,122,255,0.12), transparent 55%), radial-gradient(ellipse at 84% 12%, rgba(175,82,222,0.10), transparent 50%)",
        }}
        aria-hidden="true"
      />
    );
  }

  return <div ref={hostRef} className={`pointer-events-none ${className}`} aria-hidden="true" />;
}
