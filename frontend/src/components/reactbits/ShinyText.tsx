import React from "react";
import { useApp } from "../../lib/theme";

export function ShinyText({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { resolvedReducedMotion } = useApp();
  return (
    <span
      className={`${resolvedReducedMotion ? "" : "mac-shiny-text"} ${className}`}
      style={style}
    >
      {children}
    </span>
  );
}
