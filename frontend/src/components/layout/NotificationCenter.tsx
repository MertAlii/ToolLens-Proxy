import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Bell, CheckCheck, Info, ShieldAlert, Trash2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { NotificationItem } from "../../lib/types";

function severityColor(sev: string): string {
  const s = sev.toLowerCase();
  if (s === "critical") return "var(--critical)";
  if (s === "high") return "var(--high)";
  if (s === "medium") return "var(--caution)";
  return "var(--accent)";
}

function severityBg(sev: string): string {
  const s = sev.toLowerCase();
  if (s === "critical") return "var(--critical-bg)";
  if (s === "high") return "var(--high-bg)";
  if (s === "medium") return "var(--caution-bg)";
  return "var(--accent-soft)";
}

function formatRel(ts: string, tr: boolean): string {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 1000));
  if (diffSec < 60) return tr ? "az önce" : "just now";
  const min = Math.round(diffSec / 60);
  if (min < 60) return tr ? `${min} dk` : `${min}m`;
  const hrs = Math.round(min / 60);
  if (hrs < 24) return tr ? `${hrs} sa` : `${hrs}h`;
  return tr ? `${Math.round(hrs / 24)} g` : `${Math.round(hrs / 24)}d`;
}

export function NotificationCenter({
  open,
  anchorEl,
  onClose,
}: {
  open: boolean;
  anchorEl: HTMLButtonElement | null;
  onClose: () => void;
}) {
  const { resolvedLang } = useApp();
  const {
    notifications,
    unreadNotifications,
    markNotificationsRead,
    clearNotifications,
    sendTestNotification,
  } = useDataCache();
  const navigate = useNavigate();
  const tr = resolvedLang === "tr";
  const popRef = useRef<HTMLDivElement | null>(null);
  const [testing, setTesting] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 50, right: 16 });

  useEffect(() => {
    if (!open || !anchorEl) return;
    const update = () => {
      const r = anchorEl.getBoundingClientRect();
      setPos({ top: r.bottom + 8, right: Math.max(12, window.innerWidth - r.right) });
    };
    update();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popRef.current?.contains(target) || anchorEl.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", update);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", update);
    };
  }, [open, anchorEl, onClose]);

  if (!open || typeof document === "undefined") return null;

  const handleSelect = (item: NotificationItem) => {
    void markNotificationsRead(item.id);
    if (item.route) navigate(item.route);
    onClose();
  };

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      await sendTestNotification();
    } finally {
      setTesting(false);
    }
  };

  return createPortal(
    <div
      ref={popRef}
      className="tl-popover overflow-hidden flex flex-col"
      style={{
        position: "fixed",
        top: pos.top,
        right: pos.right,
        width: "min(380px, calc(100vw - 24px))",
        maxHeight: "min(460px, calc(100vh - 80px))",
        zIndex: 9998,
      }}
      role="dialog"
      aria-label={tr ? "Bildirimler" : "Notifications"}
      data-testid="notification-center-popover"
    >
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--border)]">
        <div className="flex items-center gap-2 min-w-0">
          <Bell className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
          <span className="text-[13px] font-semibold" style={{ color: "var(--ink-strong)" }}>
            {tr ? "Bildirimler" : "Notifications"}
          </span>
          {unreadNotifications > 0 && (
            <span
              className="px-1.5 py-0.5 tabular-num text-[10.5px] font-semibold leading-none"
              style={{ borderRadius: "var(--r-full)", background: "var(--accent-soft)", color: "var(--accent-ink)" }}
            >
              {unreadNotifications}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {unreadNotifications > 0 && (
            <button
              type="button"
              onClick={() => void markNotificationsRead(null)}
              className="btn-ghost !h-6 !px-2 text-[11px]"
              title={tr ? "Tümünü okundu işaretle" : "Mark all read"}
              aria-label={tr ? "Tümünü okundu işaretle" : "Mark all read"}
            >
              <CheckCheck className="w-3.5 h-3.5" />
            </button>
          )}
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={() => void clearNotifications()}
              className="btn-ghost !h-6 !px-2 text-[11px]"
              title={tr ? "Temizle" : "Clear all"}
              aria-label={tr ? "Temizle" : "Clear all"}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto mac-scroll divide-y divide-[var(--border)]">
        {notifications.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1.5">
            <div className="text-[13px] font-medium" style={{ color: "var(--ink-strong)" }}>
              {tr ? "Yeni bildirim yok" : "No notifications yet"}
            </div>
            <p className="m-0 text-[12px]" style={{ color: "var(--muted)" }}>
              {tr
                ? "Engellenen proxy çağrıları, HITL onayları ve yüksek riskli taramalar burada görünür."
                : "Blocked proxy calls, HITL approvals, and high-risk scans appear here."}
            </p>
          </div>
        ) : (
          notifications.map((item) => {
            const sev = item.severity || "info";
            const Icon = sev === "critical" || sev === "high" ? ShieldAlert : sev === "medium" ? AlertTriangle : Info;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item)}
                className="w-full px-3.5 py-2.5 text-left border-0 bg-transparent cursor-pointer row-interactive flex items-start gap-2.5"
                style={{ opacity: item.read ? 0.72 : 1 }}
              >
                <span
                  className="w-6 h-6 rounded-[7px] inline-flex items-center justify-center shrink-0 mt-0.5"
                  style={{ background: severityBg(sev), color: severityColor(sev) }}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-medium" style={{ color: "var(--ink-strong)" }}>
                      {tr ? item.title_tr : item.title_en}
                    </span>
                    <span className="tabular-num text-[11px] shrink-0" style={{ color: "var(--muted)" }}>
                      {formatRel(item.ts, tr)}
                    </span>
                  </div>
                  <div className="text-[12px] leading-snug break-words" style={{ color: "var(--muted)" }}>
                    {tr ? item.body_tr : item.body_en}
                  </div>
                </div>
                {!item.read && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0 mt-2"
                    style={{ background: "var(--accent)" }}
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      <div
        className="px-3.5 py-2 border-t border-[var(--border)] flex items-center justify-between gap-2"
        style={{ background: "var(--bg-sidebar)" }}
      >
        <span className="text-[11px]" style={{ color: "var(--muted)" }}>
          {tr ? "Canlı güvenlik uyarıları" : "Live security alerts"}
        </span>
        <button
          type="button"
          disabled={testing}
          onClick={() => void handleTest()}
          className="btn-secondary !h-6 !px-2.5 text-[11.5px]"
          data-testid="notification-test-btn"
        >
          {tr ? "Test Bildirimi" : "Test Notification"}
        </button>
      </div>
    </div>,
    document.body,
  );
}
