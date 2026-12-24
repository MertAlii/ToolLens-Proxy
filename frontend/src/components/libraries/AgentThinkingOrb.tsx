import { useEffect, useState } from "react";
import { ThinkingOrb, type OrbSize, type OrbState } from "thinking-orbs";
import { useApp } from "../../lib/theme";

export type AgentOrbMode = "idle" | "tool" | "thinking" | "streaming" | "error";

const MODE_TO_ORB_STATE: Record<AgentOrbMode, OrbState> = {
  idle: "listening",
  tool: "connecting",
  thinking: "solving",
  streaming: "composing",
  error: "shaping",
};

export function AgentThinkingOrb({
  mode = "idle",
  state,
  size = 20,
  color,
  className = "",
}: {
  mode?: AgentOrbMode;
  state?: OrbState;
  size?: OrbSize;
  color?: string;
  className?: string;
}) {
  const { resolvedTheme, resolvedReducedMotion } = useApp();
  const resolvedState = state ?? MODE_TO_ORB_STATE[mode];
  const [criticalColor, setCriticalColor] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (color || mode !== "error" || typeof document === "undefined") {
      setCriticalColor(undefined);
      return;
    }
    const token = getComputedStyle(document.documentElement)
      .getPropertyValue("--critical")
      .trim();
    setCriticalColor(token || undefined);
  }, [color, mode, resolvedTheme]);

  const resolvedColor = color ?? (mode === "error" ? criticalColor : undefined);

  return (
    <ThinkingOrb
      state={resolvedState}
      size={size}
      theme={resolvedTheme}
      paused={resolvedReducedMotion}
      color={resolvedColor}
      speed={mode === "idle" ? 0.65 : 1}
      className={className}
      aria-label={`Copilot status: ${mode}`}
    />
  );
}
