import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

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
  const [rect, setRect] = useState<{ top: number; left: number; width: number; above: boolean }>({
    top: 0,
    left: 0,
    width: 180,
    above: false,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const active = options.find((o) => o.value === value) ?? options[0];

  const updatePos = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const above = spaceBelow < 220 && r.top > spaceBelow;
    const width = Math.max(r.width, 160);
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, r.right - width));
    setRect({
      top: above ? r.top - 6 : r.bottom + 6,
      left,
      width,
      above,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePos();
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    const onRelocate = () => updatePos();
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onRelocate);
    window.addEventListener("scroll", onRelocate, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onRelocate);
      window.removeEventListener("scroll", onRelocate, true);
    };
  }, [open]);

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        ref={btnRef}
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

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            className="tl-popover p-1 max-h-[260px] overflow-y-auto mac-scroll"
            style={{
              position: "fixed",
              top: rect.top,
              left: rect.left,
              minWidth: rect.width,
              maxWidth: 280,
              zIndex: 9999,
              transform: rect.above ? "translateY(-100%)" : undefined,
            }}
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
          </div>,
          document.body,
        )}
    </div>
  );
}
