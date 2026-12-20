import React from "react";
import { Heading, Text } from "@astryxdesign/core";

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
        <Heading level={1} className="m-0">
          {title}
        </Heading>
        {subtitle && (
          <Text type="supporting" color="secondary" as="p" className="m-0 mt-1">
            {subtitle}
          </Text>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </header>
  );
}
