import { SelectableCard, SelectableCardGroup } from "@astryxdesign/core";
import type { ThemeOption } from "../../lib/types";
import { useApp } from "../../lib/theme";

function MiniPreviewWindow({ mode }: { mode: "light" | "dark" }) {
  const isDark = mode === "dark";
  const wall = isDark ? "var(--color-background-body)" : "var(--color-background-muted)";
  const winBg = "var(--color-background-card)";
  const sidebarBg = "var(--color-background-surface)";
  const barBg = isDark ? "var(--accent)" : "var(--color-background-inverted)";
  const lineBg = isDark ? "rgba(245,245,247,0.30)" : "rgba(20,20,22,0.22)";
  const lineSoft = isDark ? "var(--subtle)" : "var(--subtle)";

  return (
    <div
      data-theme={mode}
      className="relative w-full h-full overflow-hidden"
      style={{ background: wall }}
    >
      <div
        className="w-full h-2 flex items-center justify-between px-1.5"
        style={{ background: isDark ? "rgba(0,0,0,0.45)" : "rgba(255,255,255,0.65)" }}
      >
        <span className="w-2.5 h-0.5 rounded-full" style={{ background: lineBg }} />
        <span className="w-2 h-0.5 rounded-full" style={{ background: lineBg }} />
      </div>

      <div
        className="absolute left-2 right-2 top-3 bottom-1.5 overflow-hidden flex"
        style={{
          background: winBg,
          borderRadius: "5px",
          border: isDark ? "1px solid rgba(255,255,255,0.14)" : "1px solid rgba(0,0,0,0.08)",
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
            <span className="w-[4px] h-[4px] rounded-full" style={{ background: "var(--safe-dot)" }} />
            <span className="w-3 h-[3px] rounded-full" style={{ background: lineBg }} />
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
    <div className="w-full flex justify-center">
      <SelectableCardGroup
        label={t("splash.themeLabel")}
        isLabelHidden
        value={value}
        onChange={(next) => onChange(next as ThemeOption)}
        orientation="horizontal"
      >
      {items.map((item) => {
        const active = value === item.id;
        return (
          <SelectableCard
            key={item.id}
            value={item.id}
            label={item.label}
            padding={2}
            data-testid={`theme-card-${item.id}`}
          >
            <div className="flex flex-col items-center gap-1.5 text-center">
              <div
                className="overflow-hidden relative"
                style={{
                  width: 96,
                  height: 62,
                  borderRadius: "var(--r-sm)",
                  border: "1px solid var(--border)",
                }}
              >
                {item.id === "system" ? (
                  <div className="relative w-full h-full">
                    <div className="absolute inset-0">
                      <MiniPreviewWindow mode="light" />
                    </div>
                    <div
                      className="absolute inset-0"
                      style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}
                    >
                      <MiniPreviewWindow mode="dark" />
                    </div>
                  </div>
                ) : (
                  <MiniPreviewWindow mode={item.id} />
                )}
              </div>
              <span
                style={{
                  fontSize: "var(--text-meta)",
                  color: active ? "var(--ink-strong)" : "var(--muted)",
                  fontWeight: active ? 600 : 400,
                }}
              >
                {item.label}
              </span>
            </div>
          </SelectableCard>
        );
      })}
      </SelectableCardGroup>
    </div>
  );
}
