import { useEffect, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import { useApp } from "../../lib/theme";

export function CountUp({
  to,
  from = 0,
  duration = 0.32,
  decimals = 0,
  suffix = "",
  className = "",
}: {
  to: number;
  from?: number;
  duration?: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const { resolvedReducedMotion } = useApp();
  const mv = useMotionValue(from);
  const [display, setDisplay] = useState(resolvedReducedMotion ? to : from);

  useEffect(() => {
    if (resolvedReducedMotion) {
      setDisplay(to);
      return;
    }
    const ctrl = animate(mv, to, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v),
    });
    return () => ctrl.stop();
  }, [to, duration, resolvedReducedMotion, mv]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : String(Math.round(display));
  return <span className={`tabular-num ${className}`}>{formatted}{suffix}</span>;
}
