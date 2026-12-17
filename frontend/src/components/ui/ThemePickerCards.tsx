import type { ThemeOption } from "../../lib/types";
import { useApp } from "../../lib/theme";

function MiniMacWindow({ mode }: { mode: "light" | "dark" }) {
  const isDark = mode === "dark";
  const wall = isDark
    ? "linear-gradient(135deg, #0b1930 0%, #091322 55%, #141418 100%)"
    : "linear-gradient(135deg, #dceeff 0%, #f1f6ff 55%, #e8ecf4 100%)";
  const winBg = isDark ? "#0e0e11" : "#ffffff";
  const sidebarBg = isDark ? "#17171b" : "#f2f2f4";
  const barBg = isDark ? "#3d8bff" : "#0057ff";
  const lineBg = isDark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.14)";
  const lineSoft = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

  return (
    <div className="relative w-full h-full overflow-hidden" style={{ background: wall }}>
      <div
        className="w-full h-2 flex items-center justify-between px-1.5"
        style={{ background: isDark ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.7)" }}
      >
        <span className="w-2.5 h-0.5 rounded-full" style={{ background: lineBg }} />
        <span className="w-2 h-0.5 rounded-full" style={{ background: lineBg }} />
      </div>

      <div
        className="absolute left-2 right-2 top-3 bottom-1.5 overflow-hidden flex"
        style={{
          background: winBg,
          borderRadius: "4px",
          border: isDark ? "1px solid rgba(255,255,255,0.12)" : "1px solid rgba(0,0,0,0.08)",
        }}
      >
        <div
          className="w-[34%] h-full p-1 flex flex-col gap-1"
          style={{
            background: sidebarBg,
            borderRight: isDark ? "1px solid rgba(255,255,255,0.08)" : "1px solid rgba(0,0,0,0.06)",
          }}
        >
          <div className="flex items-center gap-[2px] mb-0.5">
            <span className="w-[4px] h-[4px] rounded-full" style={{ background: "#FF5F56" }} />
            <span className="w-[4px] h-[4px] rounded-full" style={{ background: "#FFBD2E" }} />
            <span className="w-[4px] h-[4px] rounded-full" style={{ background: "#27C93F" }} />
          </div>
          <span className="w-full h-1 rounded-[2px]" style={{ background: barBg }} />
          <span className="w-4/5 h-0.5 rounded-full" style={{ background: lineBg }} />
          <span className="w-3/5 h-0.5 rounded-full" style={{ background: lineSoft }} />
        </div>

        <div className="flex-1 p-1 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="w-6 h-1 rounded-full" style={{ background: lineBg }} />
            <span className="w-3 h-1 rounded-full" style={{ background: barBg }} />
          </div>
          <div className="flex-1 rounded-[3px] p-1 flex flex-col gap-1" style={{ background: lineSoft }}>
            <span className="w-3/4 h-0.5 rounded-full" style={{ background: lineBg }} />
            <span className="w-1/2 h-0.5 rounded-full" style={{ background: lineBg }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ThemePickerCards({
  value,
  onChange,
}: {
  value: ThemeOption;
  onChange: (next: ThemeOption) => void;
}) {
  const { t } = useApp();

  const items: Array<{ id: ThemeOption; label: string }> = [
    { id: "light", label: t("theme.light") },
    { id: "dark", label: t("theme.dark") },
    { id: "system", label: t("theme.system") },
  ];

  return (
    <div className="flex flex-wrap items-start gap-4" role="radiogroup" aria-label={t("splash.themeLabel")}>
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(item.id)}
            className="flex flex-col items-center gap-1.5 p-0 border-0 bg-transparent cursor-pointer text-center"
            data-testid={`theme-card-${item.id}`}
          >
            <div
              className="overflow-hidden relative"
              style={{
                width: 88,
                height: 56,
                borderRadius: "var(--r-md)",
                boxShadow: active ? "0 0 0 2px var(--accent)" : "0 0 0 1px var(--border-strong)",
                transition: "box-shadow 140ms var(--ease-out)",
              }}
            >
              {item.id === "system" ? (
                <div className="relative w-full h-full">
                  <div className="absolute inset-0">
                    <MiniMacWindow mode="light" />
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}
                  >
                    <MiniMacWindow mode="dark" />
                  </div>
                </div>
              ) : (
                <MiniMacWindow mode={item.id} />
              )}
            </div>
            <span
              style={{
                fontSize: "var(--text-meta)",
                color: active ? "var(--fg)" : "var(--muted)",
                fontWeight: active ? 600 : 400,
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
