import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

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
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const active = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (hostRef.current && !hostRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={hostRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="field !h-8 flex items-center justify-between gap-2 cursor-pointer text-left"
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {active?.icon}
          <span className="truncate">{active?.label ?? value}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--muted)" }} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="tl-popover absolute right-0 mt-1.5 min-w-full w-max max-w-[260px] p-1 z-50"
          >
            {options.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className="w-full px-2.5 py-1.5 flex items-center justify-between gap-3 border-0 bg-transparent cursor-pointer text-left row-interactive"
                  style={{
                    borderRadius: "var(--r-sm)",
                    fontSize: "var(--text-body)",
                    color: selected ? "var(--accent)" : "var(--fg)",
                    fontWeight: selected ? 500 : 400,
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {opt.icon}
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
