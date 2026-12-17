import React from "react";
import { VoiceBeam, type VoiceBeamColorVariant } from "voice-glow";
import { useApp } from "../../lib/theme";

export function CopilotVoiceGlow({
  children,
  active = false,
  level = 0,
  borderRadius = 16,
  colorVariant = "ocean",
  className = "",
}: {
  children: React.ReactNode;
  active?: boolean;
  level?: number;
  borderRadius?: number;
  colorVariant?: VoiceBeamColorVariant;
  className?: string;
}) {
  const { resolvedTheme, resolvedReducedMotion } = useApp();

  if (resolvedReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <VoiceBeam
      type="default"
      theme={resolvedTheme}
      colorVariant={colorVariant}
      active={active}
      paused={resolvedReducedMotion}
      level={level}
      borderRadius={borderRadius}
      strength={0.78}
      className={className}
    >
      {children}
    </VoiceBeam>
  );
}
