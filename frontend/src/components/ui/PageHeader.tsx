import React from "react";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="m-0" style={{ color: "var(--ink-strong)", fontWeight: 500, letterSpacing: "-0.015em" }}>
          {title}
        </h1>
        {subtitle && (
          <p
            className="m-0 mt-1"
            style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}
          >
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </header>
  );
}
