import React, { useMemo } from "react";
import {
  MetalFx,
  isMetalFxSupported,
  type MetalFxPreset,
  type MetalFxVariant,
} from "metal-fx";
import { useApp } from "../../lib/theme";

export function MetalSeal({
  children,
  variant = "button",
  preset = "silver",
  borderRadius = 14,
  strength = 0.85,
  paused = false,
  className = "",
}: {
  children: React.ReactNode;
  variant?: MetalFxVariant;
  preset?: MetalFxPreset;
  borderRadius?: number;
  strength?: number;
  paused?: boolean;
  className?: string;
}) {
  const { resolvedTheme, resolvedReducedMotion } = useApp();
  const supported = useMemo(() => {
    try {
      return isMetalFxSupported();
    } catch {
      return false;
    }
  }, []);

  if (!supported || resolvedReducedMotion) {
    return (
      <div
        className={`inline-flex items-center justify-center ${className}`}
        style={{
          borderRadius,
          border: "1px solid var(--border-strong)",
          background:
            resolvedTheme === "dark"
              ? "linear-gradient(145deg, rgba(255,255,255,0.10), rgba(255,255,255,0.03))"
              : "linear-gradient(145deg, rgba(255,255,255,0.95), rgba(226,232,240,0.65))",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.35)",
        }}
      >
        {children}
      </div>
    );
  }

  return (
    <MetalFx
      variant={variant}
      preset={preset}
      theme={resolvedTheme}
      borderRadius={borderRadius}
      strength={strength}
      paused={paused || resolvedReducedMotion}
      className={className}
    >
      {children}
    </MetalFx>
  );
}
