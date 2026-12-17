import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Folder,
  Github,
  Globe,
  Loader2,
  Plus,
  Radar,
  SlidersHorizontal,
  Terminal,
  Trash2,
} from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { ScanReport } from "../lib/types";
import { ReportView } from "../components/scan/ReportView";
import { ScanBentoGrid } from "../components/scan/ScanBentoGrid";
import { ToggleSwitch } from "../components/ui/GlassPrimitives";
import { RiveSlot } from "../components/ui/RiveSlot";

function detectTargetKind(raw: string): { kind: string; icon: typeof Globe } {
  const s = raw.trim();
  if (!s) return { kind: "Auto", icon: Radar };
  if (/^https?:\/\/(www\.)?github\.com\//i.test(s)) return { kind: "GitHub", icon: Github };
  if (/^https?:\/\//i.test(s)) return { kind: "HTTP/SSE", icon: Globe };
  if (/^(npx|uvx|node|python|python3|docker|go|cargo|deno)\b/i.test(s)) return { kind: "stdio", icon: Terminal };
  return { kind: "Path", icon: Folder };
}

export function ScanPage() {
  const { docker, resolvedLang, t } = useApp();
  const { scans, setScans, refreshScans, guardClients, skillsData, guardStatus, refreshGuard } =
    useDataCache();

  const [target, setTarget] = useState("");
  const [honeypot, setHoneypot] = useState(false);
  const [research, setResearch] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [headerRows, setHeaderRows] = useState<Array<{ key: string; value: string }>>([
    { key: "", value: "" },
  ]);

  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [liveTesting, setLiveTesting] = useState(false);
  const [liveTestBanner, setLiveTestBanner] = useState<string | null>(null);

  const detected = useMemo(() => detectTargetKind(target), [target]);
  const DetectedIcon = detected.icon;

  const executeScan = async (overrideTarget?: string) => {
    const value = (overrideTarget ?? target).trim();
    if (!value || scanning) return;
    if (overrideTarget) setTarget(overrideTarget);
    setError(null);
    setScanning(true);

    const headers: Record<string, string> = {};
    for (const row of headerRows) {
      if (row.key.trim() && row.value.trim()) headers[row.key.trim()] = row.value.trim();
    }

    try {
      const res = await api.createScan({
        target: value,
        headers: Object.keys(headers).length ? headers : undefined,
        honeypot,
        research,
        include_skills: true,
      });
      setReport(res);
      void refreshScans();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  };

  const handleSelectScan = async (scanId: string) => {
    setError(null);
    try {
      const res = await api.getScan(scanId);
      setReport(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteScan = async (scanId: string) => {
    try {
      await api.deleteScan(scanId);
      setScans((prev) => prev.filter((item) => item.scan_id !== scanId));
      if (report?.scan_id === scanId) setReport(null);
    } catch {
      // ignore
    }
  };

  const handleLiveTest = async () => {
    setLiveTesting(true);
    setLiveTestBanner(null);
    try {
      const res = await api.runLiveTest();
      setLiveTestBanner(
        res.passed
          ? `PASS · Rug-Pull ${res.rug_pull_code ?? -32099} · Injection ${res.injection_code ?? -32098}`
          : res.details || "Live test failed",
      );
      void refreshGuard();
    } catch (err) {
      setLiveTestBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setLiveTesting(false);
    }
  };

  const activeOptsCount =
    (honeypot ? 1 : 0) +
    (research ? 1 : 0) +
    headerRows.filter((r) => r.key.trim() && r.value.trim()).length;

  return (
    <div className="space-y-4">
      {/* Clean Seline Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <RiveSlot
            name="scan-radar"
            stateMachine="State Machine 1"
            inputs={{ scanning }}
            width={30}
            height={30}
          />
          <div>
            <h1 className="text-[22px] leading-tight m-0" style={{ fontWeight: 600 }}>
              {t("scan.heroTitle")}
            </h1>
            <p className="text-xs m-0 mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              {t("scan.heroSub")}
            </p>
          </div>
        </div>
        <span
          className="glass-pill mono-num text-[11px]"
          style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)", border: "1px solid var(--border)" }}
        >
          <DetectedIcon className="w-3 h-3" style={{ color: "var(--accent)" }} />
          {detected.kind}
        </span>
      </div>

      {/* Integrated Quick Scan Bar + Options Popover */}
      <section className="glass-card p-3.5 sm:p-4 bento-enter space-y-3" style={{ ["--stagger" as string]: 0 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeScan();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={t("scan.placeholder")}
            className="glass-input flex-1 !h-9"
            aria-label="Scan target"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOptionsOpen((v) => !v)}
              className="btn-secondary !h-9 !px-3"
              style={
                optionsOpen || activeOptsCount > 0
                  ? { borderColor: "var(--accent)", color: "var(--accent-ink)", background: "var(--accent-soft)" }
                  : undefined
              }
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{resolvedLang === "tr" ? "Seçenekler" : "Options"}</span>
              {activeOptsCount > 0 && <span className="mono-num text-[11px]">({activeOptsCount})</span>}
            </button>
            <button
              type="submit"
              disabled={scanning || !target.trim()}
              className="btn-primary !h-9 !px-4"
            >
              {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radar className="w-3.5 h-3.5" />}
              <span>{scanning ? t("scan.scanning") : t("scan.cta")}</span>
            </button>
          </div>
        </form>

        {/* Collapsible Options Drawer (Headers / Honeypot / Research) */}
        <div className={`t-acc-panel ${optionsOpen ? "is-open" : ""}`}>
          <div className="t-acc-panel-inner">
            <div className="pt-3 space-y-3" style={{ borderTop: "1px solid var(--border)" }}>
              <div className="flex flex-wrap items-center gap-5">
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <ToggleSwitch checked={honeypot} onChange={setHoneypot} label={t("scan.honeypot")} />
                  <span style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
                    {t("scan.honeypot")}
                    {!docker?.available && <span className="ml-1" style={{ color: "var(--ink-muted)" }}>(Docker)</span>}
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <ToggleSwitch checked={research} onChange={setResearch} label={t("scan.research")} />
                  <span style={{ color: "var(--ink-primary)", fontWeight: 500 }}>{t("scan.research")}</span>
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-[11.5px]" style={{ color: "var(--ink-secondary)", fontWeight: 500 }}>
                  {t("scan.authHeaders")}
                </div>
                {headerRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={row.key}
                      onChange={(e) =>
                        setHeaderRows((prev) => prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)))
                      }
                      placeholder="Authorization"
                      className="glass-input !h-8 sm:col-span-4"
                    />
                    <input
                      type="password"
                      value={row.value}
                      onChange={(e) =>
                        setHeaderRows((prev) => prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)))
                      }
                      placeholder="Bearer ..."
                      className="glass-input !h-8 sm:col-span-7"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setHeaderRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ key: "", value: "" }]))
                      }
                      className="btn-secondary !h-8 sm:col-span-1"
                      aria-label="Remove header"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setHeaderRows((prev) => [...prev, { key: "", value: "" }])}
                  className="btn-secondary !h-7 !px-2.5 !text-xs"
                >
                  <Plus className="w-3 h-3" />
                  {t("scan.addHeader")}
                </button>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-[9px] px-3 py-2 flex items-center gap-2 text-xs" style={{ background: "var(--critical-bg)", color: "var(--critical)" }}>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {liveTestBanner && (
          <div className="rounded-[9px] px-3 py-2 text-xs mono-num" style={{ background: "var(--safe-bg)", color: "var(--safe)" }}>
            {liveTestBanner}
          </div>
        )}
      </section>

      {report && <ReportView report={report} />}

      <ScanBentoGrid
        clients={guardClients}
        skills={skillsData}
        guard={guardStatus}
        history={scans}
        onQuickScan={(tgt) => void executeScan(tgt)}
        onSelectScan={(id) => void handleSelectScan(id)}
        onDeleteScan={(id) => void handleDeleteScan(id)}
        onLiveTest={() => void handleLiveTest()}
        liveTesting={liveTesting}
      />
    </div>
  );
}
