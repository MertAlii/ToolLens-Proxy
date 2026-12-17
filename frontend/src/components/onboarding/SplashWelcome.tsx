import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import { ThemePickerCards } from "../ui/ThemePickerCards";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { RiveSlot } from "../ui/RiveSlot";

export function SplashWelcome() {
  const {
    settings,
    resolvedLang,
    t,
    setThemePreview,
    setLangPreview,
    updateSettings,
    docker,
    dockerChecking,
    refreshDocker,
    setShowSplash,
  } = useApp();

  const [stage, setStage] = useState<1 | 2>(1);
  const [dockerCheckedOnce, setDockerCheckedOnce] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const timer = window.setTimeout(() => setStage(2), reduced ? 80 : 1150);
    return () => window.clearTimeout(timer);
  }, []);

  const handleCheckDocker = async () => {
    setDockerCheckedOnce(true);
    await refreshDocker(true);
  };

  const handleLaunch = async () => {
    setLaunching(true);
    await updateSettings({
      theme: settings.theme,
      lang: settings.lang,
      onboarding_completed: true,
    });
    setShowSplash(false);
    setLaunching(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      style={{ background: "var(--bg-canvas)" }}
      role="dialog"
      aria-modal="true"
      aria-label="ToolLens Welcome"
    >
      {stage === 1 ? (
        <div className="splash-lens-enter flex flex-col items-center text-center gap-4">
          <RiveSlot
            name="toollens-splash-lens"
            stateMachine="SplashLens"
            inputs={{ stage: 1, theme: settings.theme }}
            width={96}
            height={96}
            fallback={
              <div
                className="rounded-[24px] p-4 flex items-center justify-center w-full h-full"
                style={{
                  background: "#ffffff",
                  boxShadow: "0 12px 36px -10px rgba(0,0,0,0.28), 0 0 0 1px rgba(0,0,0,0.08)",
                }}
              >
                <img
                  src="/toollens-logo.png"
                  alt="ToolLens"
                  className="w-14 h-14 object-contain"
                />
              </div>
            }
          />
          <div>
            <h1 className="text-2xl tracking-tight m-0" style={{ fontWeight: 600 }}>
              ToolLens
            </h1>
            <p className="text-sm mt-1.5 max-w-sm m-0" style={{ color: "var(--ink-secondary)" }}>
              {t("splash.tagline")}
            </p>
          </div>
        </div>
      ) : (
        <div
          className="glass-modal modal-enter w-full max-w-[488px] p-6"
          data-testid="splash-setup-card"
        >
          {/* Brand Header */}
          <div className="flex items-center gap-3.5 mb-5">
            <RiveSlot
              name="toollens-splash-lens"
              stateMachine="SplashLens"
              inputs={{ stage: 2, theme: settings.theme }}
              width={44}
              height={44}
              fallback={
                <div
                  className="rounded-[12px] p-2 flex items-center justify-center w-full h-full"
                  style={{
                    background: "#ffffff",
                    boxShadow: "0 1px 4px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.08)",
                  }}
                >
                  <img src="/toollens-logo.png" alt="ToolLens" className="w-7 h-7 object-contain" />
                </div>
              }
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg leading-tight m-0" style={{ fontWeight: 600 }}>
                  ToolLens
                </h1>
                <span
                  className="glass-pill mono-num"
                  style={{ background: "var(--accent-soft)", color: "var(--accent-ink)", fontSize: 11 }}
                >
                  v1.2.1
                </span>
              </div>
              <p className="text-xs mt-0.5 m-0" style={{ color: "var(--ink-secondary)" }}>
                {t("splash.setupSubtitle")}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* macOS Visual Desktop Appearance Cards */}
            <div>
              <label
                className="block text-xs mb-2"
                style={{ color: "var(--ink-muted)", fontWeight: 600 }}
              >
                {t("splash.themeLabel")}
              </label>
              <ThemePickerCards value={settings.theme} onChange={setThemePreview} />
            </div>

            {/* SVG Flag Language Selector */}
            <div>
              <label
                className="block text-xs mb-2"
                style={{ color: "var(--ink-muted)", fontWeight: 600 }}
              >
                {t("splash.langLabel")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {SUPPORTED_LANGUAGES.map((entry) => {
                  const active = settings.lang === entry.code;
                  return (
                    <button
                      key={entry.code}
                      type="button"
                      onClick={() => setLangPreview(entry.code)}
                      className="flex items-center justify-center gap-2 py-2 px-2.5 rounded-[10px] text-xs cursor-pointer border-0"
                      style={{
                        background: active ? "var(--accent-soft)" : "var(--chip-bg)",
                        color: active ? "var(--accent-ink)" : "var(--ink-primary)",
                        boxShadow: active
                          ? "inset 0 0 0 1.5px var(--system-blue)"
                          : "inset 0 0 0 1px var(--hairline)",
                        fontWeight: active ? 600 : 500,
                      }}
                    >
                      <FlagIcon code={entry.code} size={15} />
                      <span>{resolvedLang === "tr" ? entry.labelTr : entry.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Docker Check */}
            <div
              className="rounded-[14px] p-3.5"
              style={{
                background: "var(--bg-subtle)",
                boxShadow: "inset 0 0 0 1px var(--hairline)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img src="/providers/docker.svg" alt="Docker" className="w-4 h-4 shrink-0" />
                  <span className="text-xs truncate" style={{ fontWeight: 600 }}>
                    {t("splash.dockerLabel")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCheckDocker}
                  disabled={dockerChecking}
                  className="btn-secondary !h-7 !px-2.5 !text-xs shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${dockerChecking ? "animate-spin" : ""}`} />
                  {dockerChecking ? t("splash.checking") : t("splash.checkDocker")}
                </button>
              </div>
              <p className="text-[11.5px] mt-1.5 mb-0" style={{ color: "var(--ink-muted)" }}>
                {t("splash.dockerOptional")}
              </p>

              {(dockerCheckedOnce || docker) && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  {docker?.available ? (
                    <span
                      className="glass-pill text-xs"
                      style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t("splash.dockerVerified")}
                      {docker.version ? ` (${docker.version})` : ""}
                    </span>
                  ) : (
                    <>
                      <span
                        className="glass-pill text-xs"
                        style={{ background: "var(--caution-bg)", color: "var(--caution)" }}
                      >
                        <AlertCircle className="w-3.5 h-3.5" />
                        {t("splash.dockerMissing")}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowGuide((v) => !v)}
                        className="text-xs underline cursor-pointer bg-transparent border-0"
                        style={{ color: "var(--accent-ink)", fontWeight: 500 }}
                      >
                        {t("splash.installDocker")}
                      </button>
                    </>
                  )}
                </div>
              )}

              <div className={`t-acc-panel ${showGuide ? "is-open" : ""}`}>
                <div className="t-acc-panel-inner">
                  <div
                    className="mt-2.5 pt-2.5 text-xs space-y-2"
                    style={{ borderTop: "1px solid var(--hairline)", color: "var(--ink-secondary)" }}
                  >
                    <p className="m-0">{t("splash.dockerGuideBody")}</p>
                    <a
                      href="https://www.docker.com/products/docker-desktop/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1"
                      style={{ color: "var(--accent-ink)", fontWeight: 500 }}
                    >
                      docker.com/products/docker-desktop
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleLaunch}
              disabled={launching}
              className="btn-primary w-full !h-10"
              data-testid="splash-launch-btn"
            >
              <span>{t("splash.launch")}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {!docker?.available && (
              <button
                type="button"
                onClick={handleLaunch}
                className="text-xs py-1 bg-transparent border-0 cursor-pointer"
                style={{ color: "var(--ink-muted)" }}
              >
                {t("splash.skipDocker")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
