import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Laptop,
  Moon,
  RefreshCw,
  Sun,
  AlertCircle,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import type { LangOption, ThemeOption } from "../../lib/types";

export function SplashWelcome() {
  const {
    settings,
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
    const timer = window.setTimeout(() => setStage(2), reduced ? 80 : 1200);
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

  const themeOptions: Array<{ value: ThemeOption; label: string; icon: typeof Sun }> = [
    { value: "light", label: t("theme.light"), icon: Sun },
    { value: "dark", label: t("theme.dark"), icon: Moon },
    { value: "system", label: t("theme.system"), icon: Laptop },
  ];

  const langOptions: Array<{ value: LangOption; label: string }> = [
    { value: "tr", label: t("lang.tr") },
    { value: "en", label: t("lang.en") },
    { value: "system", label: t("lang.system") },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      style={{ background: "var(--bg-canvas)", backgroundImage: "var(--aura-lens)" }}
      role="dialog"
      aria-modal="true"
      aria-label="ToolLens Welcome"
    >
      {stage === 1 ? (
        <div className="splash-lens-enter flex flex-col items-center text-center gap-5">
          <div
            className="glass-sweep-ring rounded-[32px] p-5 flex items-center justify-center"
            style={{
              width: 116,
              height: 116,
              boxShadow: "var(--modal-shadow)",
            }}
          >
            <img
              src="/toollens-logo.png"
              alt="ToolLens"
              className="w-16 h-16 object-contain"
            />
          </div>
          <div>
            <h1 className="text-2xl tracking-tight" style={{ fontWeight: 600 }}>
              ToolLens
            </h1>
            <p className="text-sm mt-1 max-w-sm" style={{ color: "var(--ink-muted)" }}>
              {t("splash.tagline")}
            </p>
          </div>
        </div>
      ) : (
        <div
          className="glass-modal modal-enter w-full max-w-[468px] p-6 sm:p-7"
          data-testid="splash-setup-card"
        >
          {/* Header with mini lens */}
          <div className="flex items-center gap-3.5 mb-5">
            <div
              className="glass-sweep-ring rounded-2xl p-2 flex items-center justify-center shrink-0"
              style={{ width: 52, height: 52 }}
            >
              <img
                src="/toollens-logo.png"
                alt="ToolLens"
                className="w-8 h-8 object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg leading-tight" style={{ fontWeight: 600 }}>
                  ToolLens
                </h1>
                <span
                  className="glass-pill mono-num"
                  style={{ background: "var(--accent-soft)", color: "var(--accent-ink)", fontSize: 11 }}
                >
                  v5.0
                </span>
              </div>
              <p className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                {t("splash.setupSubtitle")}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Theme Picker */}
            <div>
              <label
                className="block text-xs mb-2"
                style={{ color: "var(--ink-muted)", fontWeight: 550 }}
              >
                {t("splash.themeLabel")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {themeOptions.map(({ value, label, icon: Icon }) => {
                  const active = settings.theme === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setThemePreview(value)}
                      className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-[14px] text-xs cursor-pointer"
                      style={{
                        background: active ? "var(--accent-soft)" : "var(--chip-bg)",
                        color: active ? "var(--accent-ink)" : "var(--ink-primary)",
                        boxShadow: active
                          ? "inset 0 0 0 1.5px var(--accent)"
                          : "inset 0 0 0 1px var(--glass-border)",
                        fontWeight: active ? 600 : 500,
                      }}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Language Picker */}
            <div>
              <label
                className="block text-xs mb-2"
                style={{ color: "var(--ink-muted)", fontWeight: 550 }}
              >
                {t("splash.langLabel")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {langOptions.map(({ value, label }) => {
                  const active = settings.lang === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setLangPreview(value)}
                      className="py-2 px-3 rounded-[14px] text-xs cursor-pointer"
                      style={{
                        background: active ? "var(--accent-soft)" : "var(--chip-bg)",
                        color: active ? "var(--accent-ink)" : "var(--ink-primary)",
                        boxShadow: active
                          ? "inset 0 0 0 1.5px var(--accent)"
                          : "inset 0 0 0 1px var(--glass-border)",
                        fontWeight: active ? 600 : 500,
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Docker Check */}
            <div
              className="rounded-[16px] p-3.5"
              style={{
                background: "var(--bg-subtle)",
                boxShadow: "inset 0 0 0 1px var(--glass-border)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img src="/providers/docker.svg" alt="Docker" className="w-4 h-4 shrink-0" />
                  <span className="text-xs truncate" style={{ fontWeight: 550 }}>
                    {t("splash.dockerLabel")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCheckDocker}
                  disabled={dockerChecking}
                  className="btn-secondary !h-8 !px-3 !text-xs shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${dockerChecking ? "animate-spin" : ""}`} />
                  {dockerChecking ? t("splash.checking") : t("splash.checkDocker")}
                </button>
              </div>
              <p className="text-[11.5px] mt-1.5" style={{ color: "var(--ink-muted)" }}>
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
                        style={{ color: "var(--accent-ink)", fontWeight: 550 }}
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
                    style={{ borderTop: "1px solid var(--glass-border)", color: "var(--ink-secondary)" }}
                  >
                    <p className="m-0">{t("splash.dockerGuideBody")}</p>
                    <a
                      href="https://www.docker.com/products/docker-desktop/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1"
                      style={{ color: "var(--accent-ink)", fontWeight: 550 }}
                    >
                      docker.com/products/docker-desktop
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Primary Launch CTA */}
          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleLaunch}
              disabled={launching}
              className="btn-primary w-full !h-11"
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
