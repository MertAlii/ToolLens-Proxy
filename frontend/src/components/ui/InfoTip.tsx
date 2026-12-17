import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

export function InfoTip({ text, label }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; above: boolean }>({
    top: 0,
    left: 0,
    above: false,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const tipId = useId();

  const updatePos = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const above = window.innerHeight - r.bottom < 160 && r.top > 160;
    const left = Math.max(12, Math.min(window.innerWidth - 272, r.left + r.width / 2 - 130));
    setCoords({
      top: above ? r.top - 8 : r.bottom + 8,
      left,
      above,
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePos();
    const onDoc = (e: MouseEvent) => {
      if (btnRef.current && !btnRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onRelocate = () => updatePos();
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onRelocate);
    window.addEventListener("scroll", onRelocate, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onRelocate);
      window.removeEventListener("scroll", onRelocate, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={label || text}
        aria-describedby={open ? tipId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onMouseEnter={() => {
          updatePos();
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => {
          updatePos();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full border-0 bg-transparent cursor-pointer shrink-0"
        style={{ color: "var(--muted)" }}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            id={tipId}
            role="tooltip"
            className="tl-popover px-3 py-2 pointer-events-none"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: 260,
              zIndex: 9999,
              transform: coords.above ? "translateY(-100%)" : undefined,
              fontSize: "var(--text-meta)",
              lineHeight: 1.4,
              color: "var(--fg)",
            }}
          >
            {text}
          </div>,
          document.body,
        )}
    </>
  );
}
