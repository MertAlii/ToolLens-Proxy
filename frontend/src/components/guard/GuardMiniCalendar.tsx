import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { GuardCalendarDay } from "../../lib/types";

const MONTHS_TR = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];
const MONTHS_SHORT_TR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_SHORT_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS_TR = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pa"];
const WEEKDAYS_EN = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function toIsoDate(year: number, monthIdx: number, day: number): string {
  return `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export function formatShortGuardDate(iso: string, tr: boolean): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return iso;
  const [, m, d] = parts;
  const shortMonths = tr ? MONTHS_SHORT_TR : MONTHS_SHORT_EN;
  return `${d} ${shortMonths[Math.max(0, Math.min(11, m - 1))]}`;
}

export function formatLongGuardDate(iso: string, tr: boolean): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return iso;
  const [y, m, d] = parts;
  const shortMonths = tr ? MONTHS_SHORT_TR : MONTHS_SHORT_EN;
  return `${d} ${shortMonths[Math.max(0, Math.min(11, m - 1))]} ${y}`;
}

export function GuardMiniCalendar({
  selectedDate,
  onSelectDate,
  calendarDays = {},
  availableDates = [],
}: {
  selectedDate: string | null;
  onSelectDate: (iso: string | null) => void;
  calendarDays?: Record<string, GuardCalendarDay>;
  availableDates?: string[];
}) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const todayIso = useMemo(() => getTodayIso(), []);
  const anchorIso = selectedDate || availableDates[0] || todayIso;

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(() => Number(anchorIso.slice(0, 4)) || new Date().getUTCFullYear());
  const [viewMonth, setViewMonth] = useState(() => Math.max(0, (Number(anchorIso.slice(5, 7)) || 1) - 1));
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const jumpToIso = (iso: string) => {
    const [y, m] = iso.split("-").map(Number);
    if (Number.isFinite(y) && Number.isFinite(m)) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
    onSelectDate(iso);
    setOpen(false);
  };

  const toggleOpen = () => {
    if (!open) {
      const targetIso = selectedDate || availableDates[0] || todayIso;
      const [y, m] = targetIso.split("-").map(Number);
      if (Number.isFinite(y) && Number.isFinite(m)) {
        setViewYear(y);
        setViewMonth(m - 1);
      }
    }
    setOpen((v) => !v);
  };

  const stepMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  };

  const cells = useMemo(() => {
    const firstDay = new Date(Date.UTC(viewYear, viewMonth, 1));
    const offset = (firstDay.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const out: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < offset; i += 1) out.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      out.push({ iso: toIsoDate(viewYear, viewMonth, d), day: d });
    }
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [viewYear, viewMonth]);

  const months = tr ? MONTHS_TR : MONTHS_EN;
  const weekdays = tr ? WEEKDAYS_TR : WEEKDAYS_EN;
  const latestActive = availableDates[0] ?? null;

  return (
    <div ref={rootRef} className="relative inline-flex items-center" data-testid="guard-mini-calendar">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-label={tr ? "Tarih seçici takvim" : "Date picker calendar"}
        data-testid="guard-calendar-trigger"
        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--r-md)] border text-[12px] font-medium cursor-pointer shrink-0 select-none"
        style={{
          background: selectedDate ? "var(--color-accent-muted)" : "var(--surface)",
          borderColor: selectedDate ? "var(--accent)" : "var(--border)",
          color: selectedDate ? "var(--ink-strong)" : "var(--color-text-secondary)",
          transition: "border-color 140ms var(--ease-out), background-color 140ms var(--ease-out)",
        }}
      >
        <Calendar size={13} className="shrink-0" />
        <span>{selectedDate ? formatShortGuardDate(selectedDate, tr) : tr ? "Takvim" : "Calendar"}</span>
        {!selectedDate && availableDates.length > 0 && (
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ background: "var(--safe-dot)" }}
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={tr ? "Geçmiş trafik takvimi" : "Historical traffic calendar"}
          data-testid="guard-calendar-popover"
          className="absolute right-0 top-full mt-2 w-[276px] z-40 rounded-[var(--r-lg)] border p-3 space-y-2.5"
          style={{
            background: "var(--color-background-popover)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--popover-shadow, 0 12px 32px rgba(0,0,0,0.28))",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label={tr ? "Önceki ay" : "Previous month"}
              className="w-7 h-7 inline-flex items-center justify-center rounded-[var(--r-sm)] border border-[var(--border)] cursor-pointer hover:border-[var(--border-strong)]"
              style={{ background: "var(--surface)", color: "var(--color-text-primary)" }}
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-[12.5px] font-semibold" style={{ color: "var(--ink-strong)" }}>
              {months[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label={tr ? "Sonraki ay" : "Next month"}
              className="w-7 h-7 inline-flex items-center justify-center rounded-[var(--r-sm)] border border-[var(--border)] cursor-pointer hover:border-[var(--border-strong)]"
              style={{ background: "var(--surface)", color: "var(--color-text-primary)" }}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {weekdays.map((wd) => (
              <span
                key={wd}
                className="text-[10.5px] font-medium py-0.5 select-none"
                style={{ color: "var(--muted)" }}
              >
                {wd}
              </span>
            ))}
            {cells.map((cell, idx) => {
              if (!cell) return <span key={`empty-${idx}`} />;
              const stat = calendarDays[cell.iso];
              const isSelected = selectedDate === cell.iso;
              const isToday = cell.iso === todayIso;
              const hasActivity = Boolean(stat && stat.total > 0);
              const tip = stat
                ? tr
                  ? `${cell.iso}: ${stat.allowed} izin · ${stat.blocked} engel`
                  : `${cell.iso}: ${stat.allowed} allow · ${stat.blocked} block`
                : cell.iso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  title={tip}
                  data-testid={`guard-cal-day-${cell.iso}`}
                  onClick={() => jumpToIso(cell.iso)}
                  className="h-8 rounded-[var(--r-sm)] flex flex-col items-center justify-center gap-0.5 text-[11.5px] tabular-num cursor-pointer border"
                  style={{
                    background: isSelected
                      ? "var(--ink-strong)"
                      : hasActivity
                        ? "var(--surface)"
                        : "transparent",
                    color: isSelected
                      ? "var(--color-background-body)"
                      : hasActivity
                        ? "var(--ink-strong)"
                        : "var(--color-text-secondary)",
                    borderColor: isSelected
                      ? "var(--ink-strong)"
                      : isToday
                        ? "var(--accent)"
                        : "transparent",
                    fontWeight: isSelected || hasActivity ? 600 : 400,
                    transition: "background-color 120ms var(--ease-out), border-color 120ms var(--ease-out)",
                  }}
                >
                  <span className="leading-none">{cell.day}</span>
                  <span
                    className="w-1 h-1 rounded-full"
                    style={{
                      background: hasActivity
                        ? stat.blocked > 0
                          ? "var(--critical)"
                          : isSelected
                            ? "var(--color-background-body)"
                            : "var(--safe-dot)"
                        : "transparent",
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              {latestActive && (
                <button
                  type="button"
                  onClick={() => jumpToIso(latestActive)}
                  className="px-2 py-1 rounded-[var(--r-sm)] border border-[var(--border)] text-[11px] font-medium cursor-pointer hover:border-[var(--border-strong)]"
                  style={{ background: "var(--surface)", color: "var(--ink-strong)" }}
                  data-testid="guard-cal-latest-btn"
                >
                  {tr ? "Son aktif gün" : "Latest active"}
                </button>
              )}
              <button
                type="button"
                onClick={() => jumpToIso(todayIso)}
                className="px-2 py-1 rounded-[var(--r-sm)] border border-[var(--border)] text-[11px] font-medium cursor-pointer hover:border-[var(--border-strong)]"
                style={{ background: "transparent", color: "var(--color-text-secondary)" }}
                data-testid="guard-cal-today-btn"
              >
                {tr ? "Bugün" : "Today"}
              </button>
            </div>
            {selectedDate && (
              <button
                type="button"
                onClick={() => {
                  onSelectDate(null);
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-[var(--r-sm)] text-[11px] cursor-pointer hover:opacity-80"
                style={{ background: "transparent", color: "var(--muted)", border: "none" }}
                data-testid="guard-cal-clear-btn"
              >
                <X size={11} />
                {tr ? "Temizle" : "Clear"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
