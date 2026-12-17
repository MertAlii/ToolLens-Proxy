import { motion } from "motion/react";
import { useApp } from "../../lib/theme";

export function BlurText({
  text,
  className = "",
  delay = 0,
}: {
  text: string;
  className?: string;
  delay?: number;
}) {
  const { resolvedReducedMotion } = useApp();
  if (resolvedReducedMotion) {
    return <span className={className}>{text}</span>;
  }
  return (
    <motion.span
      initial={{ opacity: 0, filter: "blur(6px)", y: 4 }}
      animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
      transition={{ duration: 0.28, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`inline-block ${className}`}
    >
      {text}
    </motion.span>
  );
}
