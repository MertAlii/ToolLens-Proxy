import { motion } from "motion/react";
import { useApp } from "../../lib/theme";

export function BottomHorizonAura() {
  const { resolvedTheme, resolvedReducedMotion } = useApp();
  const isDark = resolvedTheme === "dark";

  const baseGradient = isDark
    ? "radial-gradient(125% 125% at 50% 10%, var(--color-background-body) 46%, rgba(102, 51, 238, 0.42) 86%, rgba(102, 51, 238, 0.72) 100%)"
    : "radial-gradient(125% 125% at 50% 10%, var(--color-background-body) 48%, rgba(102, 51, 238, 0.14) 86%, rgba(102, 51, 238, 0.28) 100%)";

  const rimGradient = isDark
    ? "radial-gradient(ellipse 90% 48% at 50% 106%, rgba(132, 94, 247, 0.45) 0%, rgba(102, 51, 238, 0.22) 45%, transparent 78%)"
    : "radial-gradient(ellipse 90% 48% at 50% 106%, rgba(132, 94, 247, 0.24) 0%, rgba(102, 51, 238, 0.11) 46%, transparent 78%)";

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
      data-testid="bottom-horizon-aura"
    >
      <div className="absolute inset-0" style={{ background: baseGradient }} />
      {resolvedReducedMotion ? (
        <div className="absolute inset-[-8%_-8%_-4%_-8%]" style={{ background: rimGradient, opacity: 0.85 }} />
      ) : (
        <motion.div
          className="absolute inset-[-8%_-8%_-4%_-8%]"
          style={{ background: rimGradient, willChange: "transform, opacity" }}
          animate={{ y: [10, -8, 10], scale: [1, 1.05, 1], opacity: [0.76, 1, 0.76] }}
          transition={{ duration: 6.5, ease: "easeInOut", repeat: Infinity }}
        />
      )}
    </div>
  );
}
