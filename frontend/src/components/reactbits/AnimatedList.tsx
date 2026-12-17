import React from "react";
import { motion } from "motion/react";
import { useApp } from "../../lib/theme";

export function AnimatedList({
  children,
  className = "",
}: {
  children: React.ReactNode[];
  className?: string;
}) {
  const { resolvedReducedMotion } = useApp();
  return (
    <div className={className}>
      {children.map((child, i) =>
        resolvedReducedMotion ? (
          <div key={i}>{child}</div>
        ) : (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: Math.min(i * 0.025, 0.15), ease: [0.22, 1, 0.36, 1] }}
          >
            {child}
          </motion.div>
        ),
      )}
    </div>
  );
}
