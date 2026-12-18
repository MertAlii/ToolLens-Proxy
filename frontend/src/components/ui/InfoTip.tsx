import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

export interface InfoTipProps {
  title?: string;
  bullets?: string[];
  text?: string;
  label?: string;
}

export function InfoTip({ title, bullets, text, label }: InfoTipProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || pinned;

  const [coords, setCoords] = useState<{ top: number; left: number; above: boolean }>({
    top: 0,
    left: 0,
    above: false,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const tipId = useId();

  const resolvedBullets = bullets && bullets.length > 0
    ? bullets
    : text && text.includes("\n")
      ? text.split("\n").map((s) => s.trim()).filter(Boolean)
      : undefined;
  const plainText = !resolvedBullets ? text : undefined;
  const aria = label || title || resolvedBullets?.[0] || plainText || "Info";

  const clearTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleUnhover = () => {
    clearTimer();
    closeTimerRef.current = window.setTimeout(() => setHovered(false), 120);
  };

  const updatePos = () => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const above = window.innerHeight - r.bottom < 200 && r.top > 180;
    const left = Math.max(12, Math.min(window.innerWidth - width - 12, r.left + r.width / 2 - width / 2));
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
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      setPinned(false);
      setHovered(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setPinned(false);
        setHovered(false);
      }
    };
    const onRelocate = () => updatePos();
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onRelocate);
    window.addEventListener("scroll", onRelocate, true);
    return () => {
      clearTimer();
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onRelocate);
      window.removeEventListener("scroll", onRelocate, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={aria}
        aria-expanded={pinned}
        aria-describedby={open ? tipId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          clearTimer();
          updatePos();
          setPinned((prev) => !prev);
        }}
        onMouseEnter={() => {
          clearTimer();
          updatePos();
          setHovered(true);
        }}
        onMouseLeave={scheduleUnhover}
        onFocus={() => {
          clearTimer();
          updatePos();
          setHovered(true);
        }}
        onBlur={scheduleUnhover}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full border-0 bg-transparent cursor-pointer shrink-0 hover:opacity-80"
        style={{ color: pinned ? "var(--accent)" : "var(--muted)" }}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tipRef}
            id={tipId}
            role="tooltip"
            onMouseEnter={clearTimer}
            onMouseLeave={scheduleUnhover}
            className="tl-popover p-3 pointer-events-auto space-y-1.5"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: "min(320px, calc(100vw - 24px))",
              zIndex: 9999,
              transform: coords.above ? "translateY(-100%)" : undefined,
              fontSize: "12px",
              lineHeight: 1.45,
              color: "var(--fg)",
            }}
          >
            {title && <div className="font-semibold text-[12.5px] text-[var(--fg)]">{title}</div>}
            {resolvedBullets && (
              <ul className="m-0 pl-4 space-y-1 text-[var(--muted)] list-disc">
                {resolvedBullets.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
            {plainText && <div className="text-[var(--muted)]">{plainText}</div>}
          </div>,
          document.body,
        )}
    </>
  );
}
