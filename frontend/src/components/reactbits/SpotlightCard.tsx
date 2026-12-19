import React, { useRef } from "react";

export function SpotlightCard({
  children,
  className = "",
  spotlightColor: _spotlightColor,
  style,
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  style?: React.CSSProperties;
} & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement | null>(null);

  return (
    <div
      {...rest}
      ref={ref}
      className={`gleap-block relative overflow-hidden ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}
