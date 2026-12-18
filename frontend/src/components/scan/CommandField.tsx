import { useMemo, useState } from "react";
import { FileCode, Folder, FolderOpen, Github, Globe, Loader2, Plus, Radar, Settings2, Terminal, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../../lib/theme";
import { getTipCopy } from "../../lib/tipCopy";
import { pickLocalPath } from "../../lib/windowBridge";
import { InfoTip } from "../ui/InfoTip";
import { MacSquircleIcon, ToggleSwitch, type SquircleTone } from "../ui/Primitives";
import { MacBorderBeam } from "../libraries/MacBorderBeam";

export interface HeaderRow {
  key: string;
  value: string;
}

export function detectTargetKind(
  raw: string,
  tr: boolean,
): { kind: string; icon: typeof Globe; tone: SquircleTone; detected: boolean } {
  const s = raw.trim();
  if (!s) return { kind: "Auto", icon: Radar, tone: "slate", detected: false };
  if (/^https?:\/\/(www\.)?github\.com\//i.test(s)) return { kind: "GitHub", icon: Github, tone: "violet", detected: true };
  if (/^https?:\/\//i.test(s)) return { kind: "HTTP/SSE", icon: Globe, tone: "blue", detected: true };
  if (/^(npx|uvx|node|python|python3|docker|go|cargo|deno)\b/i.test(s)) return { kind: "stdio", icon: Terminal, tone: "emerald", detected: true };
  return { kind: tr ? "Klasör" : "Folder", icon: Folder, tone: "amber", detected: true };
}

export function CommandField({
  target,
  onTargetChange,
  onSubmit,
  scanning,
  honeypot,
  onHoneypotChange,
  research,
  onResearchChange,
  headerRows,
  onHeaderRowsChange,
}: {
  target: string;
  onTargetChange: (v: string) => void;
  onSubmit: () => void;
  scanning: boolean;
  honeypot: boolean;
  onHoneypotChange: (v: boolean) => void;
  research: boolean;
  onResearchChange: (v: boolean) => void;
  headerRows: HeaderRow[];
  onHeaderRowsChange: (rows: HeaderRow[]) => void;
}) {
  const { docker, resolvedLang, t } = useApp();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const tr = resolvedLang === "tr";
  const detected = useMemo(() => detectTargetKind(target, tr), [target, tr]);

  const handlePick = async (mode: "folder" | "file") => {
    if (picking || scanning) return;
    setPicking(true);
    try {
      const chosen = await pickLocalPath(mode);
      if (chosen) onTargetChange(chosen);
    } finally {
      setPicking(false);
    }
  };

  const activeOptsCount =
    (honeypot ? 1 : 0) +
    (research ? 1 : 0) +
    headerRows.filter((r) => r.key.trim() && r.value.trim()).length;

  return (
    <div className="relative space-y-1.5">
      <MacBorderBeam active={scanning || detected.detected} variant="ocean" size="md" borderRadius={16} strength={0.8}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="mac-glass-surface h-12 px-2 flex items-center gap-2.5"
          style={{ borderRadius: 16 }}
        >
          <span
            className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 shrink-0"
            style={{
              background: "var(--subtle)",
              borderRadius: "var(--r-md)",
              fontSize: "var(--text-meta)",
              fontWeight: 500,
              color: detected.detected ? "var(--fg)" : "var(--muted)",
            }}
          >
            <MacSquircleIcon icon={detected.icon} tone={detected.tone} size={20} />
            <span>{detected.kind}</span>
          </span>

          <input
            type="text"
            value={target}
            onChange={(e) => onTargetChange(e.target.value)}
            placeholder={t("scan.placeholder")}
            className="flex-1 min-w-0 h-full border-0 bg-transparent focus:outline-none focus:shadow-none"
            style={{ fontSize: "var(--text-body)", color: "var(--fg)" }}
            aria-label="Scan target"
          />

          <button
            type="button"
            disabled={picking || scanning}
            onClick={() => void handlePick("folder")}
            className="btn-ghost !h-8 !w-8 !p-0 shrink-0"
            title={t("scan.pickFolder")}
            aria-label={t("scan.pickFolder")}
            data-testid="scan-pick-folder-btn"
          >
            <FolderOpen className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={picking || scanning}
            onClick={() => void handlePick("file")}
            className="btn-ghost !h-8 !w-8 !p-0 shrink-0"
            title={t("scan.pickFile")}
            aria-label={t("scan.pickFile")}
            data-testid="scan-pick-file-btn"
          >
            <FileCode className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setOptionsOpen((v) => !v)}
            className="btn-ghost !h-8 !px-2 shrink-0"
            style={optionsOpen || activeOptsCount > 0 ? { color: "var(--accent)" } : undefined}
            aria-label={tr ? "Tarama seçenekleri" : "Scan options"}
            data-testid="scan-options-btn"
          >
            <Settings2 className="w-4 h-4" />
            {activeOptsCount > 0 && (
              <span className="tabular-num" style={{ fontSize: "var(--text-caption)" }}>
                {activeOptsCount}
              </span>
            )}
          </button>

          <button
            type="submit"
            disabled={scanning || !target.trim()}
            className="btn-primary !h-8 !px-4 shrink-0"
            data-testid="scan-submit-btn"
          >
            {scanning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{scanning ? t("scan.scanning") : t("scan.cta")}</span>
          </button>
        </form>
      </MacBorderBeam>

      <AnimatePresence>
        {optionsOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="tl-popover absolute right-0 top-14 z-30 w-full max-w-[440px] p-4 space-y-3"
            data-testid="scan-options-popover"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                  {t("scan.honeypot")}
                  {!docker?.available && (
                    <span className="ml-1.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)", fontWeight: 400 }}>
                      (Docker)
                    </span>
                  )}
                </span>
                <InfoTip {...getTipCopy("honeypot", resolvedLang)} />
              </div>
              <ToggleSwitch checked={honeypot} onChange={onHoneypotChange} label={t("scan.honeypot")} />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2.5" style={{ borderTop: "1px solid var(--border)" }}>
              <div className="flex items-center gap-1.5">
                <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                  {t("scan.research")}
                </span>
                <InfoTip {...getTipCopy("research", resolvedLang)} />
              </div>
              <ToggleSwitch checked={research} onChange={onResearchChange} label={t("scan.research")} />
            </div>

            <div className="pt-2.5 space-y-2" style={{ borderTop: "1px solid var(--border)" }}>
              <div style={{ fontSize: "var(--text-meta)", color: "var(--muted)", fontWeight: 500 }}>
                {t("scan.authHeaders")}
              </div>
              {headerRows.map((row, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={row.key}
                    onChange={(e) =>
                      onHeaderRowsChange(headerRows.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)))
                    }
                    placeholder="Authorization"
                    className="field !h-8 flex-[2]"
                  />
                  <input
                    type="password"
                    value={row.value}
                    onChange={(e) =>
                      onHeaderRowsChange(headerRows.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)))
                    }
                    placeholder="Bearer ..."
                    className="field !h-8 flex-[3]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onHeaderRowsChange(headerRows.length > 1 ? headerRows.filter((_, i) => i !== idx) : [{ key: "", value: "" }])
                    }
                    className="btn-ghost !h-8 !w-8 !p-0 shrink-0"
                    aria-label="Remove header"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => onHeaderRowsChange([...headerRows, { key: "", value: "" }])}
                className="btn-secondary !h-7 !px-2.5"
                style={{ fontSize: "var(--text-meta)" }}
              >
                <Plus className="w-3 h-3" />
                {t("scan.addHeader")}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
