import { useId } from "react";
import { motion } from "motion/react";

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
  const groupId = useId();

  return (
    <div className={`segmented max-w-full overflow-x-auto mac-scroll ${className}`} role="radiogroup" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`seg-btn shrink-0 whitespace-nowrap ${active ? "is-active" : ""}`}
            data-testid={opt.testId}
          >
            {active && (
              <motion.span
                layoutId={`mac-seg-${groupId}`}
                transition={{ type: "spring", stiffness: 520, damping: 38 }}
                className="absolute inset-0"
                  style={{
                    background: "var(--tabs-pill)",
                    borderRadius: "var(--r-full)",
                    boxShadow: "var(--tabs-pill-shadow)",
                  }}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
