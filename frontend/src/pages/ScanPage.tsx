import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  Folder,
  Github,
  Globe,
  Loader2,
  Plus,
  Radar,
  Terminal,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import type {
  GuardStatus,
  LocalClientInfo,
  ScanHistoryItem,
  ScanReport,
  SkillDiscoverResponse,
} from "../lib/types";
import { ReportView } from "../components/scan/ReportView";
import { ScanBentoGrid } from "../components/scan/ScanBentoGrid";
import { ToggleSwitch } from "../components/ui/GlassPrimitives";

function detectTargetKind(raw: string): { kind: string; icon: typeof Globe } {
  const s = raw.trim();
  if (!s) return { kind: "Auto", icon: Radar };
  if (/^https?:\/\/(www\.)?github\.com\//i.test(s)) return { kind: "GitHub Repo", icon: Github };
  if (/^https?:\/\//i.test(s)) return { kind: "HTTP / SSE", icon: Globe };
  if (/^(npx|uvx|node|python|python3|docker|go|cargo|deno)\b/i.test(s)) {
    return { kind: "stdio MCP", icon: Terminal };
  }
  return { kind: "Local Path", icon: Folder };
}

export function ScanPage() {
  const { docker, t } = useApp();
  const [target, setTarget] = useState("");
  const [honeypot, setHoneypot] = useState(false);
  const [research, setResearch] = useState(false);
  const [headersOpen, setHeadersOpen] = useState(false);
  const [headerRows, setHeaderRows] = useState<Array<{ key: string; value: string }>>([
    { key: "", value: "" },
  ]);

  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [clients, setClients] = useState<LocalClientInfo[]>([]);
  const [skills, setSkills] = useState<SkillDiscoverResponse | null>(null);
  const [guard, setGuard] = useState<GuardStatus | null>(null);
  const [liveTesting, setLiveTesting] = useState(false);
  const [liveTestBanner, setLiveTestBanner] = useState<string | null>(null);

  const detected = useMemo(() => detectTargetKind(target), [target]);
  const DetectedIcon = detected.icon;

  const loadDashboard = useCallback(async () => {
    const [scansRes, clientsRes, skillsRes, guardRes] = await Promise.allSettled([
      api.listScans(),
      api.guardClients(),
      api.discoverSkills(),
      api.guardStatus(),
    ]);
    if (scansRes.status === "fulfilled") {
      setHistory(scansRes.value);
    }
    if (clientsRes.status === "fulfilled") {
      setClients(clientsRes.value.clients);
    }
    if (skillsRes.status === "fulfilled") {
      setSkills(skillsRes.value);
    }
    if (guardRes.status === "fulfilled") {
      setGuard(guardRes.value);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const executeScan = async (overrideTarget?: string) => {
    const value = (overrideTarget ?? target).trim();
    if (!value || scanning) return;
    if (overrideTarget) setTarget(overrideTarget);
    setError(null);
    setScanning(true);

    const headers: Record<string, string> = {};
    for (const row of headerRows) {
      if (row.key.trim() && row.value.trim()) {
        headers[row.key.trim()] = row.value.trim();
      }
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
      void loadDashboard();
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
      setHistory((prev) => prev.filter((item) => item.scan_id !== scanId));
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
      void loadDashboard();
    } catch (err) {
      setLiveTestBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setLiveTesting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Smart Scan Block */}
      <section
        className={`glass-card p-5 sm:p-6 bento-enter ${scanning ? "glass-sweep-ring" : ""}`}
        style={{ ["--stagger" as string]: 0 }}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl m-0" style={{ fontWeight: 600 }}>
                {t("scan.heroTitle")}
              </h1>
              <p className="text-xs sm:text-sm m-0 mt-1" style={{ color: "var(--ink-muted)" }}>
                {t("scan.heroSub")}
              </p>
            </div>
            <span
              className="glass-pill mono-num text-xs"
              style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}
            >
              <DetectedIcon className="w-3.5 h-3.5" />
              {detected.kind}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeScan();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={t("scan.placeholder")}
              className="glass-input flex-1 !h-11"
              aria-label="Scan target"
            />
            <button
              type="submit"
              disabled={scanning || !target.trim()}
              className="btn-primary !h-11 sm:px-6 shrink-0"
            >
              {scanning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Radar className="w-4 h-4" />
              )}
              <span>{scanning ? t("scan.scanning") : t("scan.cta")}</span>
            </button>
          </form>

          {/* Options Row: Docker Honeypot, Docs Research, Collapsible Auth Headers */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <ToggleSwitch
                  checked={honeypot}
                  onChange={setHoneypot}
                  label={t("scan.honeypot")}
                />
                <span style={{ color: "var(--ink-secondary)", fontWeight: 500 }}>
                  {t("scan.honeypot")}
                  {!docker?.available && (
                    <span className="ml-1" style={{ color: "var(--ink-quiet)" }}>
                      (Docker)
                    </span>
                  )}
                </span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <ToggleSwitch
                  checked={research}
                  onChange={setResearch}
                  label={t("scan.research")}
                />
                <span style={{ color: "var(--ink-secondary)", fontWeight: 500 }}>
                  {t("scan.research")}
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => setHeadersOpen((v) => !v)}
              className="btn-secondary !h-8 !px-3 !text-xs"
            >
              <span>{t("scan.authHeaders")}</span>
              <ChevronDown
                className="w-3.5 h-3.5"
                style={{
                  transform: headersOpen ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform 180ms var(--ease-enter)",
                }}
              />
            </button>
          </div>

          <div className={`t-acc-panel ${headersOpen ? "is-open" : ""}`}>
            <div className="t-acc-panel-inner">
              <div
                className="pt-3 space-y-2"
                style={{ borderTop: "1px solid var(--glass-border)" }}
              >
                {headerRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={row.key}
                      onChange={(e) =>
                        setHeaderRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)),
                        )
                      }
                      placeholder="Authorization"
                      className="glass-input !h-9 sm:col-span-4"
                    />
                    <input
                      type="password"
                      value={row.value}
                      onChange={(e) =>
                        setHeaderRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)),
                        )
                      }
                      placeholder="Bearer ..."
                      className="glass-input !h-9 sm:col-span-7"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setHeaderRows((prev) =>
                          prev.length > 1 ? prev.filter((_, i) => i !== idx) : [{ key: "", value: "" }],
                        )
                      }
                      className="btn-secondary !h-9 sm:col-span-1"
                      aria-label="Remove header"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setHeaderRows((prev) => [...prev, { key: "", value: "" }])}
                  className="btn-secondary !h-8 !px-3 !text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t("scan.addHeader")}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div
              className="rounded-[14px] px-3.5 py-2.5 flex items-center gap-2 text-xs"
              style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}

          {liveTestBanner && (
            <div
              className="rounded-[14px] px-3.5 py-2.5 text-xs mono-num"
              style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
            >
              {liveTestBanner}
            </div>
          )}
        </div>
      </section>

      {/* Instant Report View */}
      {report && <ReportView report={report} />}

      {/* Modular Bento Grid + Quick Targets + History */}
      <ScanBentoGrid
        clients={clients}
        skills={skills}
        guard={guard}
        history={history}
        onQuickScan={(tgt) => void executeScan(tgt)}
        onSelectScan={(id) => void handleSelectScan(id)}
        onDeleteScan={(id) => void handleDeleteScan(id)}
        onLiveTest={() => void handleLiveTest()}
        liveTesting={liveTesting}
      />
    </div>
  );
}
