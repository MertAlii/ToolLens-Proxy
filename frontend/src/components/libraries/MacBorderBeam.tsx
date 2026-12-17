import React from "react";
import { BorderBeam, type BorderBeamColorVariant, type BorderBeamSize } from "border-beam";
import { useApp } from "../../lib/theme";

export function MacBorderBeam({
  children,
  active = true,
  variant = "ocean",
  size = "md",
  borderRadius = 20,
  strength = 0.8,
  duration = 2.6,
  className = "",
}: {
  children: React.ReactNode;
  active?: boolean;
  variant?: BorderBeamColorVariant;
  size?: BorderBeamSize;
  borderRadius?: number;
  strength?: number;
  duration?: number;
  className?: string;
}) {
  const { resolvedTheme, resolvedReducedMotion } = useApp();

  if (resolvedReducedMotion || !active) {
    return <div className={className}>{children}</div>;
  }

  return (
    <BorderBeam
      theme={resolvedTheme}
      colorVariant={variant}
      size={size}
      borderRadius={borderRadius}
      strength={strength}
      duration={duration}
      active={active}
      className={className}
    >
      {children}
    </BorderBeam>
  );
}
