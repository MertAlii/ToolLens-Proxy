import type { ThemeOption } from "../../lib/types";
import { useApp } from "../../lib/theme";

function MiniMacWindow({ mode }: { mode: "light" | "dark" }) {
  const isDark = mode === "dark";
  const wall = isDark
    ? "linear-gradient(135deg, #0b1930 0%, #091322 55%, #16161c 100%)"
    : "linear-gradient(135deg, #dceeff 0%, #f1f6ff 55%, #e8ecf4 100%)";
  const winBg = isDark ? "#1c1c1e" : "#ffffff";
  const sidebarBg = isDark ? "rgba(38, 38, 42, 0.92)" : "rgba(244, 245, 248, 0.94)";
  const barBg = isDark ? "#0091ff" : "#0088ff";
  const lineBg = isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.12)";
  const lineSoft = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)";

  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{ background: wall }}
    >
      {/* Top menu bar */}
      <div
        className="w-full h-2.5 flex items-center justify-between px-1.5"
        style={{
          background: isDark ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.65)",
        }}
      >
        <span className="w-3 h-1 rounded-full" style={{ background: lineBg }} />
        <span className="w-2.5 h-1 rounded-full" style={{ background: lineBg }} />
      </div>

      {/* Rounded macOS window */}
      <div
        className="absolute left-2.5 right-2.5 top-4 bottom-2 rounded-[7px] overflow-hidden flex"
        style={{
          background: winBg,
          boxShadow: isDark
            ? "0 4px 12px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.12)"
            : "0 4px 12px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.08)",
        }}
      >
        {/* Mini sidebar */}
        <div
          className="w-[34%] h-full p-1.5 flex flex-col gap-1"
          style={{
            background: sidebarBg,
            borderRight: isDark
              ? "1px solid rgba(255,255,255,0.08)"
              : "1px solid rgba(0,0,0,0.06)",
          }}
        >
          {/* Traffic lights */}
          <div className="flex items-center gap-[3px] mb-1">
            <span className="w-[5px] h-[5px] rounded-full" style={{ background: "#FF5F56" }} />
            <span className="w-[5px] h-[5px] rounded-full" style={{ background: "#FFBD2E" }} />
            <span className="w-[5px] h-[5px] rounded-full" style={{ background: "#27C93F" }} />
          </div>
          <span className="w-full h-1.5 rounded-[3px]" style={{ background: barBg }} />
          <span className="w-4/5 h-1 rounded-full" style={{ background: lineBg }} />
          <span className="w-3/5 h-1 rounded-full" style={{ background: lineSoft }} />
        </div>

        {/* Mini content canvas */}
        <div className="flex-1 p-1.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="w-8 h-1.5 rounded-full" style={{ background: lineBg }} />
            <span className="w-3.5 h-1.5 rounded-full" style={{ background: barBg }} />
          </div>
          <div
            className="flex-1 rounded-[4px] p-1 flex flex-col gap-1"
            style={{ background: lineSoft }}
          >
            <span className="w-3/4 h-1 rounded-full" style={{ background: lineBg }} />
            <span className="w-1/2 h-1 rounded-full" style={{ background: lineBg }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ThemePickerCards({
  value,
  onChange,
  compact = false,
}: {
  value: ThemeOption;
  onChange: (next: ThemeOption) => void;
  compact?: boolean;
}) {
  const { t } = useApp();

  const items: Array<{ id: ThemeOption; label: string }> = [
    { id: "light", label: t("theme.light") },
    { id: "dark", label: t("theme.dark") },
    { id: "system", label: t("theme.system") },
  ];

  return (
    <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label={t("splash.themeLabel")}>
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(item.id)}
            className="flex flex-col items-center gap-1.5 p-0 border-0 bg-transparent cursor-pointer text-center group"
            data-testid={`theme-card-${item.id}`}
          >
            <div
              className={`w-full ${compact ? "h-[64px]" : "h-[76px]"} rounded-[12px] overflow-hidden relative`}
              style={{
                boxShadow: active
                  ? "0 0 0 2.5px var(--system-blue)"
                  : "0 0 0 1px var(--hairline-strong)",
                transition: "box-shadow 160ms var(--ease-enter), transform 140ms var(--ease-enter)",
              }}
            >
              {item.id === "system" ? (
                <div className="relative w-full h-full">
                  <div className="absolute inset-0">
                    <MiniMacWindow mode="light" />
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{ clipPath: "inset(0 0 0 50%)" }}
                  >
                    <MiniMacWindow mode="dark" />
                  </div>
                  <div
                    className="absolute top-0 bottom-0 left-1/2 w-[1px]"
                    style={{ background: "rgba(128,128,128,0.4)" }}
                  />
                </div>
              ) : (
                <MiniMacWindow mode={item.id} />
              )}
            </div>
            <span
              className="text-[11.5px] leading-tight"
              style={{
                color: active ? "var(--ink-strong)" : "var(--ink-muted)",
                fontWeight: active ? 600 : 500,
              }}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
