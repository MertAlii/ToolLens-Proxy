import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Card, IconButton, Text } from "@astryxdesign/core";
import { AlertTriangle, Info, ShieldAlert, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { NotificationItem } from "../../lib/types";

function sevStyle(sev: string): { bg: string; color: string } {
  const s = (sev || "info").toLowerCase();
  if (s === "critical") return { bg: "var(--critical-bg)", color: "var(--critical)" };
  if (s === "high") return { bg: "var(--high-bg)", color: "var(--high)" };
  if (s === "medium") return { bg: "var(--caution-bg)", color: "var(--caution)" };
  return { bg: "var(--accent-soft)", color: "var(--accent)" };
}

export function NotificationToasts() {
  const { resolvedLang, resolvedReducedMotion } = useApp();
  const { notificationToasts, dismissToast, markNotificationsRead } = useDataCache();
  const navigate = useNavigate();
  const tr = resolvedLang === "tr";

  if (notificationToasts.length === 0) return null;

  const openItem = (item: NotificationItem) => {
    void markNotificationsRead(item.id);
    dismissToast(item.id);
    if (item.route) navigate(item.route);
  };

  return (
    <div
      className="fixed bottom-4 right-4 z-[9990] flex flex-col gap-2 w-[min(360px,calc(100vw-24px))] pointer-events-none"
      aria-live="polite"
      data-testid="notification-toast-stack"
    >
      <AnimatePresence initial={false}>
        {notificationToasts.map((item) => {
          const st = sevStyle(item.severity);
          const SevIcon =
            item.severity === "critical" || item.severity === "high"
              ? ShieldAlert
              : item.severity === "medium"
                ? AlertTriangle
                : Info;
          return (
            <motion.div
              key={item.id}
              initial={resolvedReducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={resolvedReducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => openItem(item)}
              role="status"
              className="pointer-events-auto cursor-pointer"
              data-testid="notification-toast-item"
            >
              <Card elevation="med" padding={3}>
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className="w-7 h-7 rounded-[var(--r-sm)] inline-flex items-center justify-center shrink-0"
                    style={{ background: st.bg, color: st.color }}
                  >
                    <SevIcon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <Text size="xsm" weight="semibold" color="primary" display="block" maxLines={1}>
                      {tr ? item.title_tr : item.title_en}
                    </Text>
                    <Text type="supporting" size="xsm" color="secondary" display="block">
                      {tr ? item.body_tr : item.body_en}
                    </Text>
                  </div>
                  <div
                    className="shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    <IconButton
                      variant="ghost"
                      size="sm"
                      icon={<X size={14} />}
                      label={tr ? "Kapat" : "Dismiss"}
                      onClick={() => dismissToast(item.id)}
                    />
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
