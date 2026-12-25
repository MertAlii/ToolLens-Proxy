import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Badge, Banner, Button, Divider, Heading, Step, Stepper, Text } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { APP_VERSION_TAG } from "../../lib/version";
import { BottomHorizonAura } from "../ui/BottomHorizonAura";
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
  const { settings, settingsLoaded, updateSettings, setShowSplash, resolvedLang, resolvedReducedMotion, t } = useApp();
  const { aiProviders, refreshAiProviders, refreshGuard, refreshProjects, loadCachedSkills } = useDataCache();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const syncedRef = useRef(false);
  const dirtyRef = useRef<Set<keyof OnboardingDraft>>(new Set());
  const tr = resolvedLang === "tr";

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
    if (!settingsLoaded || syncedRef.current) return;
    syncedRef.current = true;
    const hydrated: Omit<OnboardingDraft, "aiApiKey"> = {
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
      aiPolicy: settings.ai_policy || "balanced",
    };
    setDraft((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(hydrated) as Array<keyof typeof hydrated>) {
        if (!dirtyRef.current.has(k)) {
          (next as Record<string, unknown>)[k] = hydrated[k];
        }
      }
      return next;
    });
  }, [settingsLoaded, settings]);

  useEffect(() => {
    if (step === 3) {
      void refreshAiProviders();
    }
  }, [step, refreshAiProviders]);

  const patchDraft = (patch: Partial<OnboardingDraft>) => {
    for (const k of Object.keys(patch) as Array<keyof OnboardingDraft>) {
      dirtyRef.current.add(k);
    }
    setDraft((prev) => ({ ...prev, ...patch }));
  };
  const totalSteps = 5;
  const canNext = step > 0 || draft.termsAccepted;

  const stepMeta = [
    {
      label: tr ? "Hoş Geldiniz" : "Welcome",
      description: tr ? "Koşullar ve sorumluluk bildirimi" : "Terms & disclaimer",
    },
    {
      label: tr ? "Dil ve Tema" : "Language & Theme",
      description: tr ? "Görünüm tercihleri" : "Regional & visual setup",
    },
    {
      label: tr ? "Güvenlik Varsayılanları" : "Guard Defaults",
      description: tr ? "İlke, Docker ve Playwright" : "Policy, Docker & Playwright",
    },
    {
      label: tr ? "AI Copilot" : "AI Copilot",
      description: tr ? "İsteğe bağlı sağlayıcı" : "Optional model provider",
      optional: true,
    },
    {
      label: tr ? "Hazır" : "Ready",
      description: tr ? "Ayar özeti ve başlatma" : "Review & launch",
    },
  ];

  const handleStepClick = (index: number) => {
    if (index === step) return;
    if (index > 0 && !draft.termsAccepted) return;
    if (index <= step || draft.termsAccepted) {
      setStep(index);
    }
  };

  const handleFinish = async () => {
    if (!draft.termsAccepted || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const resolvedProvider =
        draft.aiProvider && draft.aiProvider !== "auto"
          ? draft.aiProvider
          : (aiProviders.find((p) => p.available)?.name ?? "");
      const payload = {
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
      };
      // Verify backend persistence explicitly so errors surface instead of silently dropping users back into setup.
      const persisted = await api.updateSettings(payload);
      if (!settings.onboarding_completed) {
        await api.clearGuardEvents(true).catch(() => {});
      }
      await updateSettings(
        { ...persisted, onboarding_completed: true, terms_accepted: true },
        { skipRemote: true },
      );
      try {
        window.localStorage.setItem("toollens_focus_local_mcps", "1");
      } catch {
        // ignore storage errors
      }
      await Promise.allSettled([refreshGuard(), refreshProjects(), loadCachedSkills()]);
      setShowSplash(false);
    } catch {
      setSaveError(t("onboard.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-screen w-full flex flex-col bg-[var(--bg)] text-[var(--fg)] overflow-hidden">
      <WindowChrome minimal />

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Desktop Editorial Stepper Rail */}
        <aside
          className="hidden lg:flex w-[300px] shrink-0 flex-col justify-between p-7 border-r border-[var(--border)] overflow-y-auto mac-scroll"
          style={{ background: "var(--surface)" }}
          aria-label={tr ? "Kurulum adımları" : "Setup steps"}
        >
          <div className="space-y-8">
            <div className="flex items-center gap-3">
              <img
                src="/toollens-logo.png"
                alt="ToolLens"
                className="w-10 h-10 rounded-[10px] object-cover border border-[var(--border)] shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Heading level={4} accessibilityLevel={2} className="m-0">
                    ToolLens
                  </Heading>
                  <Badge variant="neutral" label={APP_VERSION_TAG} />
                </div>
                <Text type="supporting" color="secondary" display="block" className="truncate">
                  {tr ? "Yerel MCP Güvenlik Konsolu" : "Local MCP Security Console"}
                </Text>
              </div>
            </div>

            <Stepper
              activeStep={step}
              orientation="vertical"
              density="balanced"
              onStepClick={handleStepClick}
              label={tr ? "İlk kurulum adımları" : "Onboarding progress"}
            >
              {stepMeta.map((item, idx) => (
                <Step
                  key={item.label}
                  step={idx}
                  label={item.label}
                  description={item.description}
                  isOptional={false}
                  endContent={
                    item.optional ? (
                      <span
                        className="text-[11px] font-normal shrink-0"
                        style={{ color: "var(--muted)" }}
                      >
                        &bull; {t("common.optional")}
                      </span>
                    ) : undefined
                  }
                  isDisabled={idx > 0 && !draft.termsAccepted}
                  status={idx < step ? "success" : idx === step ? "accent" : undefined}
                />
              ))}
            </Stepper>
          </div>

          <div
            className="pt-5 border-t border-[var(--border)] flex items-start gap-2.5"
            style={{ color: "var(--muted)" }}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--safe)]" />
            <Text type="supporting" color="secondary" as="p" className="m-0 leading-relaxed">
              {tr
                ? "İlk açılışta otomatik tarama yapılmaz. Tüm taramalar ve proxy işlemleri bilgisayarınızda yerel olarak çalışır."
                : "No unsolicited scan runs on first launch. Analysis and live guard operate locally on your machine."}
            </Text>
          </div>
        </aside>

        {/* Main Editorial Content Area */}
        <main className="relative flex-1 min-w-0 overflow-hidden flex flex-col">
          <BottomHorizonAura />
          <div className="relative z-10 flex-1 min-h-0 overflow-y-auto mac-scroll flex flex-col">
            <div
              className="flex-1 w-full max-w-[780px] mx-auto px-4 sm:px-8 lg:px-12 py-6 sm:py-10 flex flex-col gap-7"
              data-testid="splash-setup-card"
            >
            {/* Compact Mobile/Tablet Stepper */}
            <div className="lg:hidden space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src="/toollens-logo.png"
                    alt="ToolLens"
                    className="w-7 h-7 rounded-[7px] object-cover border border-[var(--border)] shrink-0"
                  />
                  <Text type="label" color="primary" className="truncate">
                    ToolLens
                  </Text>
                  <Badge variant="neutral" label={APP_VERSION_TAG} />
                </div>
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {t("common.stepOf")} {step + 1} / {totalSteps}
                </Text>
              </div>
              <Stepper
                activeStep={step}
                orientation="horizontal"
                density="compact"
                onStepClick={handleStepClick}
                label={tr ? "İlk kurulum adımları" : "Onboarding progress"}
                horizontalOptions={{ minimumStepWidth: 88, collapsedVariant: "withLabelAndControls" }}
              >
                {stepMeta.map((item, idx) => (
                  <Step
                    key={item.label}
                    step={idx}
                    label={item.label}
                    isDisabled={idx > 0 && !draft.termsAccepted}
                    status={idx < step ? "success" : idx === step ? "accent" : undefined}
                  />
                ))}
              </Stepper>
              <Divider />
            </div>

            {/* Active Step Meta (Desktop) */}
            <div className="hidden lg:flex items-center justify-between gap-3">
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {t("common.stepOf")} {step + 1} / {totalSteps}
              </Text>
              <Text type="supporting" color="secondary">
                {stepMeta[step]?.label}
              </Text>
            </div>

            {saveError && (
              <Banner
                status="error"
                title={t("common.error")}
                description={saveError}
                collapsible={false}
              />
            )}

            {/* Step Body */}
            <div className="flex-1 min-w-0">
              <AnimatePresence mode="wait">
                <motion.div
                  key={step}
                  initial={resolvedReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={resolvedReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: resolvedReducedMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
                >
                  {step === 0 && <StepWelcomeTerms draft={draft} onChange={patchDraft} />}
                  {step === 1 && <StepLanguageTheme draft={draft} onChange={patchDraft} />}
                  {step === 2 && <StepGuardDefaults draft={draft} onChange={patchDraft} />}
                  {step === 3 && <StepAiSetup draft={draft} onChange={patchDraft} />}
                  {step === 4 && <StepSummary draft={draft} />}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Footer Navigation */}
            <div className="pt-5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                {step > 0 ? (
                  <Button
                    variant="secondary"
                    size="md"
                    label={t("common.back")}
                    icon={<ArrowLeft className="w-4 h-4" />}
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                  />
                ) : (
                  !draft.termsAccepted && (
                    <Text type="supporting" as="span" style={{ color: "var(--caution)" }}>
                      {t("onboard.termsRequired")}
                    </Text>
                  )
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {step < totalSteps - 1 ? (
                  <span data-testid="onboarding-next-btn">
                    <Button
                      variant="primary"
                      size="md"
                      isDisabled={!canNext}
                      label={t("common.next")}
                      endContent={<ArrowRight className="w-4 h-4" />}
                      onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
                    />
                  </span>
                ) : (
                  <span data-testid="splash-launch-btn">
                    <Button
                      variant="primary"
                      size="md"
                      isLoading={saving}
                      isDisabled={saving || !draft.termsAccepted}
                      label={t("onboard.finishCta")}
                      icon={<Sparkles className="w-4 h-4" />}
                      onClick={() => void handleFinish()}
                    />
                  </span>
                )}
              </div>
            </div>
          </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export const SplashWelcome = OnboardingScreen;
