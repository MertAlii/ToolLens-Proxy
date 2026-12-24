import { NavLink, useLocation } from "react-router-dom";
import { Badge, Divider, IconButton, StatusDot, Text, Tooltip } from "@astryxdesign/core";
import { BarChart3, Blocks, Compass, Settings, ShieldCheck, Terminal, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";

const NAV_ITEMS: Array<{
  to: string;
  key: "nav.scanShort" | "nav.guard" | "nav.skills" | "nav.benchmark" | "nav.terminal";
  icon: typeof Compass;
}> = [
  { to: "/", key: "nav.scanShort", icon: Compass },
  { to: "/guard", key: "nav.guard", icon: ShieldCheck },
  { to: "/skills", key: "nav.skills", icon: Blocks },
  { to: "/benchmark", key: "nav.benchmark", icon: BarChart3 },
  { to: "/terminal", key: "nav.terminal", icon: Terminal },
];

export function Sidebar({
  collapsed = false,
  onClose,
}: {
  collapsed?: boolean;
  onClose?: () => void;
}) {
  const { t, resolvedLang, openSettings, updateAvailable } = useApp();
  const {
    sseConnected,
    guardEvents,
    guardStatus,
    guardServers,
    skillsData,
  } = useDataCache();
  const location = useLocation();
  const tr = resolvedLang === "tr";

  const protectedServers =
    guardStatus?.wrapped_servers_count ?? guardServers.filter((s) => s.wrapped).length;
  const blockedCount = guardEvents.filter(
    (e) => e.server_name !== "live-test-server" && (e.action === "block" || e.action === "blocked"),
  ).length;
  const skillsTotal = skillsData?.counts?.total ?? 0;

  return (
    <div
      className={`flex flex-col h-full justify-between select-none border-r border-[var(--border)] ${
        collapsed ? "px-2 py-3 items-center" : "p-3"
      }`}
      style={{ background: "var(--color-background-surface)" }}
      data-testid="workspace-sidebar"
    >
      <div className={`space-y-3 min-h-0 overflow-y-auto mac-scroll ${collapsed ? "w-full" : ""}`}>
        {!collapsed && (
          <div className="flex items-center justify-between px-2 pt-0.5">
            <Text
              type="supporting"
              size="xsm"
              weight="semibold"
              color="secondary"
              className="uppercase tracking-[0.06em]"
            >
              {tr ? "Çalışma Alanı" : "Workspace"}
            </Text>
            {onClose && (
              <IconButton
                variant="ghost"
                size="sm"
                icon={<X size={14} />}
                label={t("common.close")}
                onClick={onClose}
              />
            )}
          </div>
        )}

        <nav aria-label={tr ? "Ana gezinme" : "Primary"} className={`space-y-1 ${collapsed ? "flex flex-col items-center" : ""}`}>
          {NAV_ITEMS.map(({ to, key, icon: NavIcon }) => {
            const active = to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);
            const isGuard = to === "/guard";
            const isSkills = to === "/skills";
            const label = t(key);

            const guardDotColor =
              blockedCount > 0
                ? "var(--critical)"
                : protectedServers > 0
                  ? "var(--safe-dot)"
                  : sseConnected
                    ? "var(--caution)"
                    : null;

            const showCollapsedDot =
              collapsed && ((isGuard && Boolean(guardDotColor)) || (isSkills && skillsTotal > 0));

            const linkNode = (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={onClose}
                aria-label={label}
                className={`relative flex items-center rounded-[var(--r-md)] no-underline ${
                  collapsed
                    ? "w-10 h-10 justify-center p-0"
                    : "w-full justify-between gap-2 px-2.5 py-2"
                }`}
                style={{
                  background: active ? "var(--color-background-card)" : "transparent",
                  border: active ? "1px solid var(--border-strong)" : "1px solid transparent",
                  color: active ? "var(--color-text-primary)" : "var(--color-text-secondary)",
                  fontWeight: active ? 600 : 500,
                  fontSize: "var(--text-meta)",
                  transition:
                    "background-color var(--dur-press) var(--ease-out), border-color var(--dur-press) var(--ease-out), color var(--dur-press) var(--ease-out)",
                }}
              >
                <span className="relative flex items-center gap-2.5 min-w-0">
                  <NavIcon
                    size={18}
                    strokeWidth={1.75}
                    className="shrink-0"
                    style={{
                      color: active ? "var(--color-text-primary)" : "var(--color-text-secondary)",
                    }}
                  />
                  {!collapsed && <span className="truncate">{label}</span>}
                  {showCollapsedDot && (
                    <span
                      className="pointer-events-none absolute -top-0.5 -right-1 w-2 h-2 rounded-full"
                      style={{
                        background: isGuard
                          ? guardDotColor ?? "var(--color-text-secondary)"
                          : "var(--color-text-secondary)",
                        boxShadow: "0 0 0 1.5px var(--color-background-surface)",
                      }}
                      aria-hidden="true"
                    />
                  )}
                </span>

                {!collapsed && (
                  <span className="flex items-center gap-1.5 shrink-0">
                    {isGuard && sseConnected && (
                      <StatusDot
                        variant={protectedServers > 0 ? "success" : "warning"}
                        label={
                          protectedServers > 0
                            ? tr
                              ? `Canlı koruma aktif (${protectedServers} sunucu)`
                              : `Live guard active (${protectedServers} servers)`
                            : tr
                              ? "Canlı akış bağlı · henüz sarılı sunucu yok"
                              : "Live stream connected · no wrapped servers yet"
                        }
                        tooltip={
                          protectedServers > 0
                            ? tr
                              ? `Canlı koruma (${protectedServers})`
                              : `Live guard (${protectedServers})`
                            : tr
                              ? "Henüz sarılı sunucu yok"
                              : "No wrapped servers yet"
                        }
                      />
                    )}
                    {isGuard && blockedCount > 0 ? (
                      <Badge variant="error" label={String(blockedCount)} />
                    ) : isGuard && protectedServers > 0 ? (
                      <Badge variant="success" label={String(protectedServers)} />
                    ) : null}
                    {isSkills && skillsTotal > 0 && (
                      <Badge variant="neutral" label={String(skillsTotal)} />
                    )}
                  </span>
                )}
              </NavLink>
            );

            if (collapsed) {
              return (
                <Tooltip key={to} content={label} placement="end">
                  {linkNode}
                </Tooltip>
              );
            }
            return linkNode;
          })}
        </nav>
      </div>

      <div className={`pt-2.5 mt-2 space-y-2 shrink-0 ${collapsed ? "w-full flex flex-col items-center" : ""}`}>
        <div className="w-full">
          <Divider />
        </div>

        {(() => {
          const settingsBtn = (
            <button
              type="button"
              onClick={() => {
                openSettings(updateAvailable ? "updates" : undefined);
                onClose?.();
              }}
              aria-label={t("topbar.settings")}
              data-testid="sidebar-settings-btn"
              className={`relative flex items-center rounded-[var(--r-md)] bg-transparent cursor-pointer ${
                collapsed
                  ? "w-10 h-10 justify-center p-0"
                  : "w-full justify-between gap-2 px-2.5 py-2"
              }`}
              style={{
                border: "1px solid transparent",
                color: "var(--color-text-secondary)",
                fontSize: "var(--text-meta)",
                fontWeight: 500,
                transition:
                  "background-color var(--dur-press) var(--ease-out), color var(--dur-press) var(--ease-out)",
              }}
            >
              <span className="relative flex items-center gap-2.5 min-w-0">
                <Settings
                  size={18}
                  strokeWidth={1.75}
                  className="shrink-0"
                  style={{ color: "var(--color-text-secondary)" }}
                />
                {!collapsed && <span className="truncate">{t("topbar.settings")}</span>}
                {updateAvailable && (
                  <span
                    className={`pointer-events-none absolute w-2 h-2 rounded-full ${
                      collapsed ? "-top-0.5 -right-1" : "top-0 left-3.5"
                    }`}
                    style={{
                      background: "var(--accent)",
                      boxShadow: "0 0 0 1.5px var(--color-background-surface)",
                    }}
                    aria-label={tr ? "Güncelleme mevcut" : "Update available"}
                  />
                )}
              </span>
            </button>
          );

          if (collapsed) {
            return (
              <Tooltip content={t("topbar.settings")} placement="end">
                {settingsBtn}
              </Tooltip>
            );
          }
          return settingsBtn;
        })()}
      </div>
    </div>
  );
}
