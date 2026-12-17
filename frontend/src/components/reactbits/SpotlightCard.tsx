import React, { useRef, useState } from "react";
import { useApp } from "../../lib/theme";

export function SpotlightCard({
  children,
  className = "",
  spotlightColor,
  style,
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  style?: React.CSSProperties;
} & React.HTMLAttributes<HTMLDivElement>) {
  const { resolvedTheme, resolvedReducedMotion } = useApp();
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0, active: false });

  const defaultGlow =
    resolvedTheme === "dark" ? "rgba(10, 132, 255, 0.14)" : "rgba(0, 122, 255, 0.08)";

  return (
    <div
      {...rest}
      ref={ref}
      onPointerMove={(e) => {
        if (resolvedReducedMotion || !ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
      }}
      onPointerLeave={() => setPos((p) => ({ ...p, active: false }))}
      className={`mac-glass-card relative overflow-hidden ${className}`}
      style={style}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: pos.active && !resolvedReducedMotion ? 1 : 0,
          transition: "opacity 200ms var(--ease-out)",
          background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, ${spotlightColor || defaultGlow}, transparent 70%)`,
        }}
        aria-hidden="true"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
