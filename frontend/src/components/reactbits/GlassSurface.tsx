import React from "react";

export function GlassSurface({
  children,
  className = "",
  radius = 12,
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
      className={`gleap-block ${className}`}
      style={{
        borderRadius: radius,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
