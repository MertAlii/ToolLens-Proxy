import { useState } from "react";
import { Check, Download, ExternalLink, RefreshCw, ShieldAlert } from "lucide-react";
import {
  Badge,
  Banner,
  Button,
  Card,
  CheckboxInput,
  Code,
  Collapsible,
  Divider,
  Heading,
  SelectableCard,
  SelectableCardGroup,
  Text,
} from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import { APP_VERSION_TAG } from "../../lib/version";
import { useDataCache } from "../../lib/dataCache";
import { getTipCopy, type TipTopic } from "../../lib/tipCopy";
import type { AiPolicy, LangOption, ProxyPolicy, ThemeOption } from "../../lib/types";
import { AiProviderPicker, type ProviderMeta } from "../ai/AiProviderPicker";
import { LegalDocsModal, type LegalTab } from "../legal/LegalDocsModal";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { InfoTip } from "../ui/InfoTip";
import { MacSelect } from "../ui/MacSelect";
import { MacSegmented } from "../ui/MacSegmented";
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
  aiModel: string;
  aiBaseUrl: string;
  aiApiKey: string;
  aiPolicy: AiPolicy;
}

export function StepWelcomeTerms({ draft, onChange }: { draft: OnboardingDraft; onChange: (p: Partial<OnboardingDraft>) => void }) {
  const { resolvedLang, t } = useApp();
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>("privacy");
  const tr = resolvedLang === "tr";
  const openLegal = (tab: LegalTab) => { setLegalTab(tab); setLegalOpen(true); };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <img src="/toollens-logo.png" alt="ToolLens" className="w-16 h-16 rounded-2xl object-cover border border-[var(--border)] shrink-0" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral" label={`ToolLens ${APP_VERSION_TAG}`} />
            <Badge variant="info" label={tr ? "Yerel Güvenlik" : "Local-First"} />
          </div>
          <Heading level={1} className="m-0">{t("onboard.welcomeTitle")}</Heading>
          <Text type="body" color="secondary" as="p" className="m-0 leading-relaxed">{t("onboard.welcomeLead")}</Text>
        </div>
      </div>

      <Banner status="warning" icon={<ShieldAlert className="w-4 h-4" />} title={t("onboard.termsTitle")} description={t("onboard.termsBody")} />

      <Card padding={4}>
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Text type="label" color="primary">
                {tr ? "Yasal Belgeler ve AI Sorumluluk Reddi" : "Legal Documents & AI Disclaimer"}
              </Text>
              {!draft.termsAccepted && (
                <Badge variant="warning" label={tr ? "Zorunlu" : "Required"} />
              )}
            </div>
            <Text type="supporting" color="secondary" as="p" className="m-0 leading-relaxed">
              {tr
                ? "AI destekli açıklamalar yardımcı niteliktedir; kesin güvenlik onayı değildir. Devam etmeden önce gizlilik politikasını ve kullanım koşullarını inceleyip onaylayın."
                : "AI-assisted explanations are advisory and do not replace human security review. Review the privacy policy and terms of use before continuing."}
            </Text>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span data-testid="onboarding-read-privacy">
              <Button variant="secondary" size="sm" label={t("onboard.readPrivacy")} onClick={() => openLegal("privacy")} />
            </span>
            <span data-testid="onboarding-read-terms">
              <Button variant="secondary" size="sm" label={t("onboard.readTerms")} onClick={() => openLegal("terms")} />
            </span>
            <Button variant="secondary" size="sm" label={tr ? "AI Sorumluluk Reddi" : "AI Disclaimer"} onClick={() => openLegal("ai")} />
          </div>
          <Divider />
          <div data-testid="onboarding-terms-checkbox">
            <CheckboxInput
              label={t("onboard.disclaimerCheck")}
              value={draft.termsAccepted}
              onChange={(checked) => onChange({ termsAccepted: checked })}
            />
          </div>
        </div>
      </Card>

      <LegalDocsModal open={legalOpen} initialTab={legalTab} onClose={() => setLegalOpen(false)} />
    </div>
  );
}

export function StepLanguageTheme({ draft, onChange }: { draft: OnboardingDraft; onChange: (p: Partial<OnboardingDraft>) => void }) {
  const { resolvedLang, setLangPreview, setThemePreview, t } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <Heading level={2} className="m-0">{t("splash.langLabel")} &amp; {t("splash.themeLabel")}</Heading>
        <Text type="body" color="secondary" as="p" className="m-0">{t("splash.setupSubtitle")}</Text>
      </div>

      <div className="space-y-3">
        <Text type="label" color="primary" display="block">{t("splash.langLabel")}</Text>
        <SelectableCardGroup
          label={t("splash.langLabel")}
          isLabelHidden
          value={draft.lang}
          onChange={(next) => { const lang = next as LangOption; onChange({ lang }); setLangPreview(lang); }}
          orientation="horizontal"
        >
          {SUPPORTED_LANGUAGES.map((entry) => {
            const active = draft.lang === entry.code;
            return (
              <SelectableCard key={entry.code} value={entry.code} label={tr ? entry.labelTr : entry.labelEn} padding={3} data-testid={`lang-card-${entry.code}`}>
                <div className="flex items-center gap-3 min-w-[132px]">
                  <FlagIcon code={entry.code} size={22} />
                  <div className="min-w-0 text-left">
                    <Text type="label" color={active ? "primary" : "secondary"} display="block" className="truncate">
                      {tr ? entry.labelTr : entry.labelEn}
                    </Text>
                    <Text type="supporting" color="secondary" display="block">{entry.short}</Text>
                  </div>
                </div>
              </SelectableCard>
            );
          })}
        </SelectableCardGroup>
      </div>

      <Divider />

      <div className="space-y-3">
        <Text type="label" color="primary" display="block">{t("splash.themeLabel")}</Text>
        <ThemePickerCards value={draft.theme} onChange={(theme) => { onChange({ theme }); setThemePreview(theme); }} />
      </div>
    </div>
  );
}

export function StepGuardDefaults({ draft, onChange }: { draft: OnboardingDraft; onChange: (p: Partial<OnboardingDraft>) => void }) {
  const { docker, dockerChecking, refreshDocker, resolvedLang, t } = useApp();
  const [guideOpen, setGuideOpen] = useState(false);
  const tr = resolvedLang === "tr";

  const toggles: Array<{ key: "defaultResearch" | "playwrightEnabled" | "autoUpdateCheck" | "autoScanSkills"; label: string; tip: TipTopic }> = [
    { key: "defaultResearch", label: t("onboard.defaultResearch"), tip: "research" },
    { key: "playwrightEnabled", label: t("settings.playwright"), tip: "playwright" },
    { key: "autoUpdateCheck", label: t("onboard.autoUpdate"), tip: "autoUpdate" },
    { key: "autoScanSkills", label: t("onboard.autoScanSkills"), tip: "autoSkills" },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Heading level={2} className="m-0">{t("onboard.guardStepTitle")}</Heading>
        <Text type="body" color="secondary" as="p" className="m-0">{t("onboard.guardStepSub")}</Text>
      </div>

      <Card padding={4}>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <Text type="label" color="primary">{t("guard.policy")}</Text>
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
          <Text type="supporting" color="secondary" as="p" className="m-0">
            {tr
              ? "Enforce modu -32099 rug-pull ve -32098 enjeksiyon çağrılarını gerçek zamanlı durdurur."
              : "Enforce mode blocks -32099 rug-pull and -32098 injection calls in real time."}
          </Text>
        </div>
      </Card>

      <Card padding={0} className="overflow-hidden">
        <div className="divide-y divide-[var(--border)]">
          <div className="px-4 py-3.5 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Text type="label" color="primary">{t("onboard.defaultHoneypot")}</Text>
                  <InfoTip {...getTipCopy("honeypot", resolvedLang)} />
                  <StatusDot tone={docker?.available ? "safe" : "neutral"} label={docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" isLoading={dockerChecking} isDisabled={dockerChecking} label={t("splash.checkDocker")} icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => void refreshDocker(true)} />
                  {!docker?.available && (
                    <Button variant="ghost" size="sm" label={t("splash.installDocker")} icon={<Download className="w-3.5 h-3.5" />} onClick={() => setGuideOpen((v) => !v)} />
                  )}
                </div>
              </div>
              <ToggleSwitch checked={draft.defaultHoneypot} onChange={(defaultHoneypot) => onChange({ defaultHoneypot })} label={t("onboard.defaultHoneypot")} />
            </div>

            {!docker?.available && (
              <Collapsible isOpen={guideOpen} onOpenChange={setGuideOpen} trigger={<Text type="supporting" color="secondary">{tr ? "Docker kurulum rehberi" : "Docker setup guide"}</Text>}>
                <div className="mt-2 rounded-lg p-3 border border-[var(--border)] bg-[var(--surface)] space-y-1.5">
                  <Text type="supporting" color="secondary" as="p" className="m-0">{t("splash.dockerGuideBody")}</Text>
                  <a href="https://www.docker.com/products/docker-desktop/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline" style={{ fontSize: "var(--text-meta)" }}>
                    <span>docker.com/products/docker-desktop</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </Collapsible>
            )}
          </div>

          {toggles.map((item) => (
            <div key={item.key} className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 min-w-0">
                <Text type="label" color="primary">{item.label}</Text>
                <InfoTip {...getTipCopy(item.tip, resolvedLang)} />
              </div>
              <ToggleSwitch checked={draft[item.key]} onChange={(val) => onChange({ [item.key]: val })} label={item.label} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function StepAiSetup({ draft, onChange }: { draft: OnboardingDraft; onChange: (p: Partial<OnboardingDraft>) => void }) {
  const { resolvedLang, t } = useApp();
  const { refreshAiProviders } = useDataCache();
  const tr = resolvedLang === "tr";

  const policyOptions: Array<{ value: AiPolicy; label: string }> = [
    { value: "balanced", label: tr ? "Dengeli (taramalar serbest, değişiklikler onaylı)" : "Balanced (scans run, edits ask)" },
    { value: "read_only", label: tr ? "Salt okunur (yalnızca inceleme)" : "Read-only (inspect only)" },
    { value: "autonomous", label: tr ? "Tam otomatik (ajan araçları serbest)" : "Autonomous (run tools directly)" },
  ];

  const handleSelectProvider = (meta: ProviderMeta) => {
    onChange({ aiProvider: meta.id, aiModel: meta.defaultModel, aiBaseUrl: meta.defaultUrl, aiApiKey: meta.id === draft.aiProvider ? draft.aiApiKey : "" });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Heading level={2} className="m-0">{t("onboard.aiStepTitle")}</Heading>
          <Text type="body" color="secondary" as="p" className="m-0">{t("onboard.aiStepSub")}</Text>
        </div>
        <Button variant="secondary" size="sm" label={t("scan.bento.refresh")} icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => void refreshAiProviders()} />
      </div>

      <AiProviderPicker
        selectedProvider={draft.aiProvider}
        model={draft.aiModel}
        baseUrl={draft.aiBaseUrl}
        apiKey={draft.aiApiKey}
        onSelectProvider={handleSelectProvider}
        onChangeModel={(aiModel) => onChange({ aiModel })}
        onChangeBaseUrl={(aiBaseUrl) => onChange({ aiBaseUrl })}
        onChangeApiKey={(aiApiKey) => onChange({ aiApiKey })}
      />

      <Card padding={4}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <Text type="label" color="primary" display="block">{t("settings.aiPolicy")}</Text>
            <Text type="supporting" color="secondary" display="block">{tr ? "Copilot araç çalıştırma izni." : "Tool execution approval level."}</Text>
          </div>
          <MacSelect<AiPolicy> value={draft.aiPolicy} ariaLabel={t("settings.aiPolicy")} onChange={(aiPolicy) => onChange({ aiPolicy })} options={policyOptions} />
        </div>
      </Card>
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
  const providerLabel = draft.aiProvider === "auto" ? (tr ? "Otomatik" : "Auto") : (aiProviders.find((p) => p.name === draft.aiProvider)?.label || draft.aiProvider);

  const rows = [
    { label: t("splash.langLabel"), value: langLabel },
    { label: t("splash.themeLabel"), value: t(`theme.${draft.theme}` as const) },
    { label: t("guard.policy"), value: guardLabel[draft.proxyPolicy] },
    { label: "Docker Honeypot", value: draft.defaultHoneypot ? (tr ? "Varsayılan açık" : "Default on") : (tr ? "İsteğe bağlı" : "On demand") },
    { label: t("scan.research"), value: draft.defaultResearch ? (tr ? "Açık" : "Enabled") : (tr ? "Kapalı" : "Off") },
    { label: t("settings.playwright"), value: draft.playwrightEnabled ? (tr ? "Varsayılan açık" : "Default on") : (tr ? "Kapalı" : "Off") },
    { label: t("onboard.autoScanSkills"), value: draft.autoScanSkills ? (tr ? "Açık" : "On") : (tr ? "Manuel" : "Manual") },
    { label: "Copilot", value: `${providerLabel} · ${policyLabel[draft.aiPolicy]}` },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3.5">
        <span className="w-10 h-10 rounded-full flex items-center justify-center bg-[var(--safe-bg)] text-[var(--safe)] shrink-0">
          <Check className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <Heading level={2} className="m-0">{t("onboard.readyTitle")}</Heading>
          <Text type="body" color="secondary" as="p" className="m-0">{t("onboard.readySub")}</Text>
        </div>
      </div>

      <Card padding={0} className="overflow-hidden">
        <div className="divide-y divide-[var(--border)]">
          {rows.map((row) => (
            <div key={row.label} className="px-4 py-3 flex items-center justify-between gap-3">
              <Text type="supporting" color="secondary">{row.label}</Text>
              <Code size="inherit">{row.value}</Code>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
