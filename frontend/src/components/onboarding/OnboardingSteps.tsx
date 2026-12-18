import { useState } from "react";
import { Check, Download, ExternalLink, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { getTipCopy } from "../../lib/tipCopy";
import type { AiPolicy, AiTestResult, LangOption, ProxyPolicy, ThemeOption } from "../../lib/types";
import { LegalDocsModal, type LegalTab } from "../legal/LegalDocsModal";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { InfoTip } from "../ui/InfoTip";
import { MacSelect } from "../ui/MacSelect";
import { MacSegmented } from "../ui/MacSegmented";
import { ProviderLogo } from "../ui/ProviderLogos";
import { StatusDot, ToggleSwitch } from "../ui/Primitives";
import { ThemePickerCards } from "../ui/ThemePickerCards";

export interface OnboardingDraft {
  termsAccepted: boolean;
  lang: LangOption;
  theme: ThemeOption;
  proxyPolicy: ProxyPolicy;
  defaultHoneypot: boolean;
  defaultResearch: boolean;
  playwrightEnabled: boolean;
  autoUpdateCheck: boolean;
  autoScanSkills: boolean;
  aiProvider: string;
  aiPolicy: AiPolicy;
}

export function StepWelcomeTerms({
  draft,
  onChange,
}: {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}) {
  const { t } = useApp();
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>("privacy");

  const openLegal = (tab: LegalTab) => {
    setLegalTab(tab);
    setLegalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <img src="/toollens-logo.png" alt="ToolLens" className="w-14 h-14 rounded-2xl object-cover border border-[var(--border)]" />
        <div>
          <span className="pill-neutral font-mono text-[11px]">ToolLens v3.1</span>
          <h1 className="mt-1.5 text-[22px] font-semibold tracking-tight text-[var(--fg)]">
            {t("onboard.welcomeTitle")}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--muted)]">{t("onboard.welcomeLead")}</p>
        </div>
      </div>

      <div className="rounded-xl p-4 space-y-3 border border-[var(--border)] bg-[var(--subtle)]">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--fg)]">
          <ShieldAlert className="w-4 h-4 text-[var(--caution)]" />
          <span>{t("onboard.termsTitle")}</span>
        </div>
        <p className="text-[12px] leading-relaxed text-[var(--muted)]">{t("onboard.termsBody")}</p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openLegal("privacy")}
            className="btn-secondary !h-7 !px-2.5 text-[11.5px]"
            data-testid="onboarding-read-privacy"
          >
            {t("onboard.readPrivacy")}
          </button>
          <button
            type="button"
            onClick={() => openLegal("terms")}
            className="btn-secondary !h-7 !px-2.5 text-[11.5px]"
            data-testid="onboarding-read-terms"
          >
            {t("onboard.readTerms")}
          </button>
        </div>

        <label className="flex items-start gap-2.5 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={draft.termsAccepted}
            onChange={(e) => onChange({ termsAccepted: e.target.checked })}
            data-testid="onboarding-terms-checkbox"
            className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)] cursor-pointer shrink-0"
          />
          <span className="text-[12.5px] leading-snug text-[var(--fg)] font-medium">
            {t("onboard.disclaimerCheck")}
          </span>
        </label>
      </div>

      <LegalDocsModal open={legalOpen} initialTab={legalTab} onClose={() => setLegalOpen(false)} />
    </div>
  );
}

export function StepLanguageTheme({
  draft,
  onChange,
}: {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}) {
  const { resolvedLang, setLangPreview, setThemePreview, t } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[18px] font-semibold text-[var(--fg)]">{t("splash.langLabel")} &amp; {t("splash.themeLabel")}</h2>
        <p className="mt-1 text-[12.5px] text-[var(--muted)]">{t("splash.setupSubtitle")}</p>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl p-3.5 border border-[var(--border)] bg-[var(--subtle)]">
        <span className="text-[13px] font-medium text-[var(--fg)]">{t("splash.langLabel")}</span>
        <MacSelect<LangOption>
          value={draft.lang}
          ariaLabel={t("splash.langLabel")}
          onChange={(lang) => {
            onChange({ lang });
            setLangPreview(lang);
          }}
          options={SUPPORTED_LANGUAGES.map((entry) => ({
            value: entry.code as LangOption,
            label: tr ? entry.labelTr : entry.labelEn,
            icon: <FlagIcon code={entry.code} size={14} />,
          }))}
        />
      </div>

      <div className="space-y-2.5">
        <div className="text-[13px] font-medium text-[var(--fg)]">{t("splash.themeLabel")}</div>
        <ThemePickerCards
          value={draft.theme}
          onChange={(theme) => {
            onChange({ theme });
            setThemePreview(theme);
          }}
        />
      </div>
    </div>
  );
}

export function StepGuardDefaults({
  draft,
  onChange,
}: {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}) {
  const { docker, dockerChecking, refreshDocker, resolvedLang, t } = useApp();
  const [guideOpen, setGuideOpen] = useState(false);
  const tr = resolvedLang === "tr";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[18px] font-semibold text-[var(--fg)]">{t("onboard.guardStepTitle")}</h2>
        <p className="mt-1 text-[12.5px] text-[var(--muted)]">{t("onboard.guardStepSub")}</p>
      </div>

      <div className="rounded-xl p-3.5 border border-[var(--border)] bg-[var(--subtle)] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-medium text-[var(--fg)]">{t("guard.policy")}</span>
            <InfoTip {...getTipCopy("guardMode", resolvedLang)} />
          </div>
          <MacSegmented<ProxyPolicy>
            value={draft.proxyPolicy}
            ariaLabel={t("guard.policy")}
            onChange={(proxyPolicy) => onChange({ proxyPolicy })}
            options={[
              { value: "enforce", label: t("guard.policy.enforce") },
              { value: "strict", label: t("guard.policy.strict") },
              { value: "audit", label: t("guard.policy.audit") },
            ]}
          />
        </div>
        <p className="text-[11.5px] text-[var(--muted)]">
          {tr
            ? "Enforce modu -32099 rug-pull ve -32098 enjeksiyon çağrılarını gerçek zamanlı durdurur."
            : "Enforce mode blocks -32099 rug-pull and -32098 injection calls in real time."}
        </p>
      </div>

      <div className="list-group overflow-hidden">
        <div className="setting-row flex-wrap">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-medium text-[var(--fg)]">{t("onboard.defaultHoneypot")}</span>
              <InfoTip {...getTipCopy("honeypot", resolvedLang)} />
              <StatusDot
                tone={docker?.available ? "safe" : "neutral"}
                label={docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")}
              />
            </div>
            <div className="flex items-center gap-2 mt-1">
              <button type="button" onClick={() => void refreshDocker(true)} disabled={dockerChecking} className="btn-ghost !h-6 !px-2 text-[11px]">
                <RefreshCw className={`w-3 h-3 ${dockerChecking ? "animate-spin" : ""}`} />
                <span>{t("splash.checkDocker")}</span>
              </button>
              {!docker?.available && (
                <button type="button" onClick={() => setGuideOpen((v) => !v)} className="btn-ghost !h-6 !px-2 text-[11px]">
                  <Download className="w-3 h-3" />
                  <span>{t("splash.installDocker")}</span>
                </button>
              )}
            </div>
            {guideOpen && !docker?.available && (
              <div className="mt-2 rounded-lg p-2.5 text-[11.5px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] space-y-1.5">
                <p>{t("splash.dockerGuideBody")}</p>
                <a href="https://www.docker.com/products/docker-desktop/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline">
                  <span>docker.com/products/docker-desktop</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
          <ToggleSwitch checked={draft.defaultHoneypot} onChange={(defaultHoneypot) => onChange({ defaultHoneypot })} label={t("onboard.defaultHoneypot")} />
        </div>

        <div className="setting-row">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-medium text-[var(--fg)]">{t("onboard.defaultResearch")}</span>
            <InfoTip {...getTipCopy("research", resolvedLang)} />
          </div>
          <ToggleSwitch checked={draft.defaultResearch} onChange={(defaultResearch) => onChange({ defaultResearch })} label={t("onboard.defaultResearch")} />
        </div>

        <div className="setting-row">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-medium text-[var(--fg)]">{t("settings.playwright")}</span>
            <InfoTip {...getTipCopy("playwright", resolvedLang)} />
          </div>
          <ToggleSwitch checked={draft.playwrightEnabled} onChange={(playwrightEnabled) => onChange({ playwrightEnabled })} label={t("settings.playwright")} />
        </div>

        <div className="setting-row">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-medium text-[var(--fg)]">{t("onboard.autoUpdate")}</span>
            <InfoTip {...getTipCopy("autoUpdate", resolvedLang)} />
          </div>
          <ToggleSwitch checked={draft.autoUpdateCheck} onChange={(autoUpdateCheck) => onChange({ autoUpdateCheck })} label={t("onboard.autoUpdate")} />
        </div>

        <div className="setting-row">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-medium text-[var(--fg)]">{t("onboard.autoScanSkills")}</span>
            <InfoTip {...getTipCopy("autoSkills", resolvedLang)} />
          </div>
          <ToggleSwitch checked={draft.autoScanSkills} onChange={(autoScanSkills) => onChange({ autoScanSkills })} label={t("onboard.autoScanSkills")} />
        </div>
      </div>
    </div>
  );
}

export function StepAiSetup({
  draft,
  onChange,
}: {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}) {
  const { resolvedLang, t } = useApp();
  const { aiProviders, refreshAiProviders } = useDataCache();
  const [testing, setTesting] = useState(false);
  const [testRes, setTestRes] = useState<AiTestResult | null>(null);
  const tr = resolvedLang === "tr";

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    setTestRes(null);
    const targetProvider =
      draft.aiProvider === "auto"
        ? (aiProviders.find((p) => p.available)?.name ?? aiProviders[0]?.name ?? "ollama")
        : draft.aiProvider;
    try {
      const res = await api.aiTest({ provider: targetProvider });
      setTestRes(res);
    } catch (err) {
      setTestRes({
        ok: false,
        provider: targetProvider,
        latency_ms: 0,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  };

  const providerOptions = [
    { value: "auto", label: tr ? "Otomatik (mevcut en iyi)" : "Auto (best available)", icon: <ProviderLogo name="antigravity" size={14} /> },
    ...aiProviders.map((p) => ({
      value: p.name,
      label: p.label || p.name,
      icon: (
        <span className="inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: p.available ? "#22c55e" : "#ef4444" }} />
          <ProviderLogo name={p.name} size={14} />
        </span>
      ),
    })),
  ];

  const policyOptions: Array<{ value: AiPolicy; label: string }> = [
    { value: "balanced", label: tr ? "Dengeli (taramalar serbest, değişiklikler onaylı)" : "Balanced (scans run, edits ask)" },
    { value: "read_only", label: tr ? "Salt okunur (yalnızca inceleme)" : "Read-only (inspect only)" },
    { value: "autonomous", label: tr ? "Tam otomatik (ajan araçları serbest)" : "Autonomous (run tools directly)" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-semibold text-[var(--fg)]">{t("onboard.aiStepTitle")}</h2>
          <p className="mt-1 text-[12.5px] text-[var(--muted)]">{t("onboard.aiStepSub")}</p>
        </div>
        <button type="button" onClick={() => void refreshAiProviders()} className="btn-secondary !h-8 !px-3 text-[12px]">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t("scan.bento.refresh")}</span>
        </button>
      </div>

      <div className="list-group overflow-hidden">
        <div className="setting-row flex-wrap gap-2">
          <div>
            <div className="text-[13px] font-medium text-[var(--fg)]">{tr ? "AI Sağlayıcı" : "AI Provider"}</div>
            <div className="text-[11.5px] text-[var(--muted)]">
              {testRes ? (
                <span style={{ color: testRes.ok ? "#22c55e" : "#ef4444" }}>
                  {testRes.ok
                    ? `✓ ${Math.round(testRes.latency_ms)}ms · ${testRes.provider}`
                    : tr && /api key is required/i.test(testRes.message)
                      ? "API anahtarı gerekli."
                      : testRes.message}
                </span>
              ) : tr ? (
                "Bağlantıyı hemen test edebilir veya Ayarlar > Copilot'tan değiştirebilirsiniz."
              ) : (
                "Test connection now or change later in Settings > Copilot."
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <MacSelect
              value={draft.aiProvider}
              ariaLabel="AI Provider"
              onChange={(aiProvider) => {
                setTestRes(null);
                onChange({ aiProvider });
              }}
              options={providerOptions}
            />
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="btn-secondary !h-8 !px-2.5 text-[12px]"
              data-testid="onboarding-ai-test-btn"
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{t("ai.test")}</span>
            </button>
          </div>
        </div>

        <div className="setting-row flex-wrap gap-2">
          <div>
            <div className="text-[13px] font-medium text-[var(--fg)]">{t("settings.aiPolicy")}</div>
            <div className="text-[11.5px] text-[var(--muted)]">{tr ? "Copilot araç çalıştırma izni." : "Tool execution approval level."}</div>
          </div>
          <MacSelect<AiPolicy>
            value={draft.aiPolicy}
            ariaLabel={t("settings.aiPolicy")}
            onChange={(aiPolicy) => onChange({ aiPolicy })}
            options={policyOptions}
          />
        </div>
      </div>
    </div>
  );
}

export function StepSummary({ draft }: { draft: OnboardingDraft }) {
  const { resolvedLang, t } = useApp();
  const { aiProviders } = useDataCache();
  const tr = resolvedLang === "tr";

  const langLabel = draft.lang === "tr" ? "Türkçe" : draft.lang === "en" ? "English" : tr ? "Sistem (Türkçe)" : "System (English)";
  const guardLabel: Record<ProxyPolicy, string> = {
    enforce: tr ? "Engelle (Enforce)" : "Enforce",
    strict: tr ? "Sıkı (Strict)" : "Strict",
    audit: tr ? "İzleme (Audit)" : "Audit",
    hitl: tr ? "Onaylı (HITL)" : "HITL",
  };
  const policyLabel: Record<AiPolicy, string> = {
    balanced: tr ? "Dengeli" : "Balanced",
    read_only: tr ? "Salt okunur" : "Read-Only",
    autonomous: tr ? "Otonom" : "Autonomous",
  };
  const providerLabel = draft.aiProvider === "auto"
    ? (tr ? "Otomatik" : "Auto")
    : (aiProviders.find((p) => p.name === draft.aiProvider)?.label || draft.aiProvider);

  const rows = [
    { label: t("splash.langLabel"), value: langLabel },
    { label: t("splash.themeLabel"), value: t(`theme.${draft.theme}` as const) },
    { label: t("guard.policy"), value: guardLabel[draft.proxyPolicy] },
    { label: "Docker Honeypot", value: draft.defaultHoneypot ? (tr ? "Varsayılan açık" : "Default on") : (tr ? "İsteğe bağlı" : "On demand") },
    { label: t("scan.research"), value: draft.defaultResearch ? (tr ? "Açık" : "Enabled") : (tr ? "Kapalı" : "Off") },
    { label: t("onboard.autoScanSkills"), value: draft.autoScanSkills ? (tr ? "Açık" : "On") : (tr ? "Manuel" : "Manual") },
    { label: "Copilot", value: `${providerLabel} · ${policyLabel[draft.aiPolicy]}` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--safe-bg)] text-[var(--safe)]">
          <Check className="w-4 h-4" />
        </span>
        <div>
          <h2 className="text-[18px] font-semibold text-[var(--fg)]">{t("onboard.readyTitle")}</h2>
          <p className="text-[12.5px] text-[var(--muted)]">{t("onboard.readySub")}</p>
        </div>
      </div>

      <div className="list-group overflow-hidden">
        {rows.map((row) => (
          <div key={row.label} className="setting-row">
            <span className="text-[12.5px] text-[var(--muted)]">{row.label}</span>
            <span className="text-[12.5px] font-medium font-mono text-[var(--fg)]">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
