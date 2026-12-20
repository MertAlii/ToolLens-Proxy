import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { WindowChrome } from "../layout/WindowChrome";
import {
  StepAiSetup,
  StepGuardDefaults,
  StepLanguageTheme,
  StepSummary,
  StepWelcomeTerms,
  type OnboardingDraft,
} from "./OnboardingSteps";

export function OnboardingScreen() {
  const { settings, updateSettings, setShowSplash, resolvedReducedMotion, t } = useApp();
  const { aiProviders, refreshAiProviders, refreshGuard, refreshProjects } = useDataCache();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  const [draft, setDraft] = useState<OnboardingDraft>({
    termsAccepted: Boolean(settings.terms_accepted),
    lang: settings.lang,
    theme: settings.theme,
    proxyPolicy: settings.proxy_policy,
    defaultHoneypot: settings.default_honeypot ?? true,
    defaultResearch: settings.default_research ?? true,
    playwrightEnabled: settings.playwright_enabled ?? true,
    autoUpdateCheck: settings.auto_update_check ?? true,
    autoScanSkills: Boolean(settings.auto_scan_skills),
    aiProvider: settings.ai_provider || "auto",
    aiModel: settings.ai_model || "",
    aiBaseUrl: settings.ai_base_url || "",
    aiApiKey: "",
    aiPolicy: settings.ai_policy || "balanced",
  });

  useEffect(() => {
    if (step === 3) {
      void refreshAiProviders();
    }
  }, [step, refreshAiProviders]);

  const patchDraft = (patch: Partial<OnboardingDraft>) => setDraft((prev) => ({ ...prev, ...patch }));
  const totalSteps = 5;
  const canNext = step > 0 || draft.termsAccepted;

  const handleFinish = async () => {
    if (!draft.termsAccepted || saving) return;
    setSaving(true);
    try {
      const resolvedProvider =
        draft.aiProvider && draft.aiProvider !== "auto"
          ? draft.aiProvider
          : (aiProviders.find((p) => p.available)?.name ?? "");
      await updateSettings({
        terms_accepted: true,
        onboarding_completed: true,
        lang: draft.lang,
        theme: draft.theme,
        proxy_policy: draft.proxyPolicy,
        default_honeypot: draft.defaultHoneypot,
        default_research: draft.defaultResearch,
        playwright_enabled: draft.playwrightEnabled,
        auto_update_check: draft.autoUpdateCheck,
        auto_scan_skills: draft.autoScanSkills,
        ai_provider: resolvedProvider,
        ai_model: draft.aiModel || "",
        ai_base_url: draft.aiBaseUrl || "",
        ...(draft.aiApiKey.trim() ? { ai_api_key: draft.aiApiKey.trim() } : {}),
        ai_policy: draft.aiPolicy,
      });
      try {
        window.localStorage.setItem("toollens_focus_local_mcps", "1");
      } catch {
        // ignore storage errors
      }
      await Promise.allSettled([refreshGuard(), refreshProjects()]);
      setShowSplash(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-[var(--bg)] text-[var(--fg)] overflow-hidden">
      <WindowChrome minimal />

      <div className="flex-1 overflow-y-auto mac-scroll flex items-center justify-center p-4 sm:p-8">
        <div
          className="w-full max-w-[720px] gleap-block p-6 sm:p-8 space-y-6"
          data-testid="splash-setup-card"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11.5px] font-mono text-[var(--muted)]">
              {t("common.stepOf")} {step + 1} / {totalSteps}
            </span>
            <div className="flex items-center gap-1.5">
              {Array.from({ length: totalSteps }).map((_, idx) => (
                <span
                  key={idx}
                  className="h-1.5 rounded-full transition-[width,background-color] duration-200"
                  style={{
                    width: idx === step ? 24 : 8,
                    background: idx <= step ? "var(--accent)" : "var(--border-strong)",
                  }}
                />
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={resolvedReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={resolvedReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {step === 0 && <StepWelcomeTerms draft={draft} onChange={patchDraft} />}
              {step === 1 && <StepLanguageTheme draft={draft} onChange={patchDraft} />}
              {step === 2 && <StepGuardDefaults draft={draft} onChange={patchDraft} />}
              {step === 3 && <StepAiSetup draft={draft} onChange={patchDraft} />}
              {step === 4 && <StepSummary draft={draft} />}
            </motion.div>
          </AnimatePresence>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
            <div>
              {step > 0 ? (
                <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} className="btn-secondary !h-9 !px-3.5">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t("common.back")}</span>
                </button>
              ) : (
                !draft.termsAccepted && (
                  <span className="text-[11.5px] text-[var(--caution)]">{t("onboard.termsRequired")}</span>
                )
              )}
            </div>

            {step < totalSteps - 1 ? (
              <button
                type="button"
                disabled={!canNext}
                onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
                className="btn-primary !h-9 !px-4 disabled:opacity-45"
                data-testid="onboarding-next-btn"
              >
                <span>{t("common.next")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving || !draft.termsAccepted}
                onClick={() => void handleFinish()}
                className="btn-primary !h-9 !px-4"
                data-testid="splash-launch-btn"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t("onboard.finishCta")}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export const SplashWelcome = OnboardingScreen;
