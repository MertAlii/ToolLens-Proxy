import { useEffect, useRef } from "react";
import { useApp } from "../../lib/theme";

interface DotMatrixLogoProps {
  size?: number;
  className?: string;
}

const DARK_PALETTE = ["#52525b", "#a1a1aa", "#e4e4e7", "#f4f4f5"];
const LIGHT_PALETTE = ["#d4d4d8", "#71717a", "#3f3f46", "#18181b"];

export function DotMatrixLogo({ size = 132, className = "" }: DotMatrixLogoProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { resolvedTheme, resolvedReducedMotion } = useApp();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isDark = resolvedTheme === "dark";
    const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    const cx = size / 2;
    const cy = size / 2;
    const maxR = size * 0.45;
    const step = Math.max(5.5, size / 22);
    const baseDot = step * 0.34;
    const blades = 6;

    const renderFrame = (angle: number) => {
      ctx.clearRect(0, 0, size, size);

      for (let gx = -maxR; gx <= maxR; gx += step) {
        for (let gy = -maxR; gy <= maxR; gy += step) {
          const dist = Math.hypot(gx, gy);
          if (dist > maxR) continue;

          const normR = dist / maxR;
          const theta = Math.atan2(gy, gx);

          // Hexagonal aperture cutout in the center
          const hexSector = ((theta + angle * 0.55) % ((Math.PI * 2) / blades) + (Math.PI * 2) / blades) % ((Math.PI * 2) / blades);
          const hexDist = Math.abs(Math.cos(hexSector - Math.PI / blades));
          const innerAperture = 0.23 / Math.max(0.75, hexDist);

          if (normR < innerAperture * 0.88) {
            continue;
          }

          // Spiral iris blade modulation
          const spiral = theta + normR * 2.15 - angle;
          const bladeWave = Math.sin(spiral * blades);
          const ridge = (bladeWave + 1) * 0.5;

          // Outer reticle ring & mid lens element ring
          const outerRing = Math.exp(-Math.pow((normR - 0.93) / 0.065, 2));
          const midRing = Math.exp(-Math.pow((normR - 0.56) / 0.08, 2)) * 0.45;
          const irisRim = Math.exp(-Math.pow((normR - innerAperture) / 0.075, 2));

          // Soft directional sweep for depth
          const sweep = (Math.cos(theta - angle * 0.7) + 1) * 0.5;

          let intensity =
            ridge * 0.56 +
            outerRing * 0.62 +
            midRing * 0.38 +
            irisRim * 0.82;

          // Fade smoothly along edges and boost bright blade crests
          intensity *= 0.68 + sweep * 0.42;
          intensity *= Math.min(1, (1 - normR) / 0.14 + 0.55);

          if (intensity < 0.22) continue;

          const clamped = Math.min(1, intensity);
          const colorIdx = Math.min(
            palette.length - 1,
            Math.floor(clamped * palette.length),
          );
          const dotRadius = baseDot * (0.46 + clamped * 0.62);
          const alpha = isDark ? 0.24 + clamped * 0.72 : 0.22 + clamped * 0.74;

          ctx.globalAlpha = alpha;
          ctx.fillStyle = palette[colorIdx];
          ctx.beginPath();
          ctx.arc(cx + gx, cy + gy, dotRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Crisp micro center focus dot
      ctx.globalAlpha = isDark ? 0.78 : 0.72;
      ctx.fillStyle = palette[3];
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.5, baseDot * 0.72), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    if (resolvedReducedMotion) {
      renderFrame(0.35);
      return;
    }

    let rafId = 0;
    let start = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      renderFrame(elapsed * 0.42);
      rafId = window.requestAnimationFrame(tick);
    };

    renderFrame(0);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [size, resolvedTheme, resolvedReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={`block select-none pointer-events-none ${className}`}
      aria-hidden="true"
      data-testid="terminal-dot-matrix-logo"
    />
  );
}
