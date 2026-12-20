import React from "react";
import { Selector, type SelectorOptionData } from "@astryxdesign/core";

export interface MacSelectOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

export function MacSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  className = "",
}: {
  value: T;
  options: Array<MacSelectOption<T>>;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const selectorOptions: SelectorOptionData[] = options.map((opt) => ({
    value: opt.value,
    label: opt.label,
    icon: opt.icon,
  }));

  return (
    <div className={`inline-block min-w-[140px] ${className}`}>
      <Selector
        label={ariaLabel || "Select"}
        isLabelHidden
        size="sm"
        variant="input"
        value={value}
        options={selectorOptions}
        onChange={(next) => {
          if (typeof next === "string") onChange(next as T);
        }}
      />
    </div>
  );
}
