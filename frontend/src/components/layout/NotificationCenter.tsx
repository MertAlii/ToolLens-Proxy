import React from "react";
import { useNavigate } from "react-router-dom";
import {
  Badge,
  Divider,
  EmptyState,
  IconButton,
  Popover,
  Text,
} from "@astryxdesign/core";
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
  onOpenChange,
  trigger,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  trigger: React.ReactNode;
}) {
  const { resolvedLang } = useApp();
  const {
    notifications,
    unreadNotifications,
    markNotificationsRead,
    clearNotifications,
  } = useDataCache();
  const navigate = useNavigate();
  const tr = resolvedLang === "tr";

  const handleSelect = (item: NotificationItem) => {
    void markNotificationsRead(item.id);
    if (item.route) navigate(item.route);
    onOpenChange(false);
  };

  const content = (
    <div
      className="flex flex-col overflow-hidden"
      style={{ maxHeight: "min(460px, calc(100vh - 90px))" }}
      data-testid="notification-center-popover"
    >
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Bell className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
          <Text size="sm" weight="semibold" color="primary">
            {tr ? "Bildirimler" : "Notifications"}
          </Text>
          {unreadNotifications > 0 && (
            <Badge variant="info" label={String(unreadNotifications)} />
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {unreadNotifications > 0 && (
            <IconButton
              variant="ghost"
              size="sm"
              icon={<CheckCheck size={14} />}
              label={tr ? "Tümünü okundu işaretle" : "Mark all read"}
              tooltip={tr ? "Tümünü okundu işaretle" : "Mark all read"}
              onClick={() => void markNotificationsRead(null)}
            />
          )}
          {notifications.length > 0 && (
            <IconButton
              variant="ghost"
              size="sm"
              icon={<Trash2 size={14} />}
              label={tr ? "Temizle" : "Clear all"}
              tooltip={tr ? "Temizle" : "Clear all"}
              onClick={() => void clearNotifications()}
            />
          )}
        </div>
      </div>

      <Divider />

      <div className="flex-1 overflow-y-auto mac-scroll divide-y divide-[var(--border)]">
        {notifications.length === 0 ? (
          <div className="px-4 py-6">
            <EmptyState
              isCompact
              icon={<Bell size={20} style={{ color: "var(--color-text-disabled)" }} />}
              title={tr ? "Yeni bildirim yok" : "No notifications yet"}
              description={
                tr
                  ? "Engellenen proxy çağrıları, HITL onayları ve yüksek riskli taramalar burada görünür."
                  : "Blocked proxy calls, HITL approvals, and high-risk scans appear here."
              }
            />
          </div>
        ) : (
          notifications.map((item) => {
            const sev = item.severity || "info";
            const SevIcon =
              sev === "critical" || sev === "high"
                ? ShieldAlert
                : sev === "medium"
                  ? AlertTriangle
                  : Info;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item)}
                className="w-full px-3.5 py-2.5 text-left border-0 bg-transparent cursor-pointer row-interactive flex items-start gap-2.5"
                style={{ opacity: item.read ? 0.72 : 1 }}
              >
                <span
                  className="w-7 h-7 rounded-[var(--r-sm)] inline-flex items-center justify-center shrink-0 mt-0.5"
                  style={{ background: severityBg(sev), color: severityColor(sev) }}
                >
                  <SevIcon className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <Text size="xsm" weight="medium" color="primary" maxLines={1}>
                      {tr ? item.title_tr : item.title_en}
                    </Text>
                    <Text size="2xs" color="secondary" hasTabularNumbers className="shrink-0">
                      {formatRel(item.ts, tr)}
                    </Text>
                  </div>
                  <Text type="supporting" size="xsm" color="secondary" display="block">
                    {tr ? item.body_tr : item.body_en}
                  </Text>
                </div>
                {!item.read && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0 mt-2"
                    style={{ background: "var(--accent)" }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <Popover
      isOpen={open}
      onOpenChange={onOpenChange}
      placement="below"
      alignment="end"
      width={380}
      padding={0}
      label={tr ? "Bildirimler" : "Notifications"}
      content={content}
    >
      {trigger}
    </Popover>
  );
}
