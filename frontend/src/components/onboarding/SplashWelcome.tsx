import { useState } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { LangOption } from "../../lib/types";
import { GlassSurface } from "../reactbits/GlassSurface";
import { Orb } from "../reactbits/Orb";
import { BlurText } from "../reactbits/BlurText";
import { MetalSeal } from "../libraries/MetalSeal";
import { MacSegmented } from "../ui/MacSegmented";
import { StatusPill } from "../ui/Primitives";

export function SplashWelcome() {
  const {
    settings,
    resolvedLang,
    t,
    setLangPreview,
    updateSettings,
    docker,
    dockerChecking,
    refreshDocker,
    setShowSplash,
  } = useApp();

  const [dockerCheckedOnce, setDockerCheckedOnce] = useState(false);
  const [launching, setLaunching] = useState(false);
  const tr = resolvedLang === "tr";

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
      style={{ background: "var(--backdrop)" }}
      role="dialog"
      aria-modal="true"
      aria-label="ToolLens Welcome"
    >
      <GlassSurface
        radius={22}
        className="tl-modal modal-enter w-full max-w-[460px] p-6 space-y-5"
        data-testid="splash-setup-card"
      >
        <div className="flex flex-col items-center text-center gap-3">
          <Orb size={180} hue={215} hoverIntensity={0.3} />

          <div className="space-y-1.5">
            <div className="flex items-center justify-center gap-2.5">
              <h1 className="m-0" style={{ fontSize: "var(--text-page)", fontWeight: 600 }}>
                <BlurText text="ToolLens" />
              </h1>
              <MetalSeal variant="button" preset="silver" borderRadius={12}>
                <span className="px-2.5 py-0.5" style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-caption)", fontWeight: 600 }}>
                  v2.0.0
                </span>
              </MetalSeal>
            </div>
            <p className="m-0" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
              {t("splash.tagline")}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span style={{ fontSize: "var(--text-meta)", color: "var(--muted)", fontWeight: 500 }}>
            {t("splash.langLabel")}
          </span>
          <MacSegmented<LangOption>
            value={settings.lang}
            onChange={setLangPreview}
            ariaLabel={t("splash.langLabel")}
            options={[
              { value: "system", label: tr ? "Sistem" : "System" },
              { value: "tr", label: "Türkçe" },
              { value: "en", label: "English" },
            ]}
          />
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
            <StatusPill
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
          className="btn-primary w-full !h-10"
          data-testid="splash-launch-btn"
        >
          <span>{t("splash.launch")}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </GlassSurface>
    </div>
  );
}
