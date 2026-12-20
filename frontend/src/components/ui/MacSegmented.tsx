import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core";

export function MacSegmented<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  className = "",
}: {
  value: T;
  options: Array<{ value: T; label: string; testId?: string }>;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const stringValue = String(value);

  return (
    <div className={`max-w-full overflow-x-auto mac-scroll inline-flex ${className}`}>
      <SegmentedControl
        value={stringValue}
        onChange={(nextStr) => {
          const match = options.find((opt) => String(opt.value) === nextStr);
          if (match) onChange(match.value);
        }}
        label={ariaLabel}
        size="sm"
      >
        {options.map((opt) => (
          <SegmentedControlItem
            key={String(opt.value)}
            value={String(opt.value)}
            label={opt.label}
            data-testid={opt.testId}
          />
        ))}
      </SegmentedControl>
    </div>
  );
}
