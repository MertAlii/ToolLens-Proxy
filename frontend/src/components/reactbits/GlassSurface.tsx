import React from "react";

export function GlassSurface({
  children,
  className = "",
  radius = 20,
  style,
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  radius?: number;
  style?: React.CSSProperties;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={`mac-glass-surface ${className}`}
      style={{
        borderRadius: radius,
        WebkitBackdropFilter: "blur(24px) saturate(180%)",
        backdropFilter: "blur(24px) saturate(180%)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
