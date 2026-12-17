import { useEffect, useState } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import { useApp } from "../../lib/theme";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { RiveSlot } from "../ui/RiveSlot";
import { StatusDot } from "../ui/Primitives";

export function SplashWelcome() {
  const {
    settings,
    resolvedLang,
    resolvedReducedMotion,
    t,
    setLangPreview,
    updateSettings,
    docker,
    dockerChecking,
    refreshDocker,
    setShowSplash,
  } = useApp();

  const [ready, setReady] = useState(false);
  const [dockerCheckedOnce, setDockerCheckedOnce] = useState(false);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), resolvedReducedMotion ? 50 : 650);
    return () => window.clearTimeout(timer);
  }, [resolvedReducedMotion]);

  const handleCheckDocker = async () => {
    setDockerCheckedOnce(true);
    await refreshDocker(true);
  };

  const handleLaunch = async () => {
    setLaunching(true);
    await updateSettings({
      lang: settings.lang,
      onboarding_completed: true,
    });
    setShowSplash(false);
    setLaunching(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      style={{ background: "var(--bg)" }}
      role="dialog"
      aria-modal="true"
      aria-label="ToolLens Welcome"
    >
      <div
        className="tl-modal modal-enter w-full max-w-[440px] p-6 space-y-5"
        data-testid="splash-setup-card"
      >
        <div className="flex flex-col items-center text-center gap-3">
          <RiveSlot
            name="toollens-splash-lens"
            stateMachine="Main"
            inputs={{ progress: ready ? 100 : 40, ready }}
            width={160}
            height={160}
          />
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2">
              <h1 className="m-0" style={{ fontSize: "var(--text-page)", fontWeight: 600 }}>
                ToolLens
              </h1>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                v1.3.0
              </span>
            </div>
            <p className="m-0" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
              {t("splash.tagline")}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div style={{ fontSize: "var(--text-meta)", color: "var(--muted)", fontWeight: 500 }}>
            {t("splash.langLabel")}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {SUPPORTED_LANGUAGES.map((entry) => {
              const active = settings.lang === entry.code;
              return (
                <button
                  key={entry.code}
                  type="button"
                  onClick={() => setLangPreview(entry.code)}
                  className={`option-card !py-2 !px-2.5 flex-row items-center justify-center gap-1.5 ${active ? "is-selected" : ""}`}
                >
                  <FlagIcon code={entry.code} size={14} />
                  <span style={{ fontSize: "var(--text-meta)", fontWeight: active ? 600 : 500, color: "var(--fg)" }}>
                    {resolvedLang === "tr" ? entry.labelTr : entry.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="list-group p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img src="/providers/docker.svg" alt="Docker" className="w-4 h-4 shrink-0" />
              <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                {t("splash.dockerLabel")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCheckDocker()}
              disabled={dockerChecking}
              className="btn-secondary !h-7 !px-2.5"
              style={{ fontSize: "var(--text-meta)" }}
            >
              <RefreshCw className={`w-3 h-3 ${dockerChecking ? "animate-spin" : ""}`} />
              <span>{dockerChecking ? t("splash.checking") : t("splash.checkDocker")}</span>
            </button>
          </div>
          <p className="m-0" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {t("splash.dockerOptional")}
          </p>
          {(dockerCheckedOnce || docker) && (
            <StatusDot
              tone={docker?.available ? "safe" : "caution"}
              label={
                docker?.available
                  ? `${t("splash.dockerVerified")}${docker.version ? ` (${docker.version})` : ""}`
                  : t("splash.dockerMissing")
              }
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleLaunch()}
          disabled={launching}
          className="btn-primary w-full !h-9"
          data-testid="splash-launch-btn"
        >
          <span>{t("splash.launch")}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
