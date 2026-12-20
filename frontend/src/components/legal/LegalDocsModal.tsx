import { useEffect, useState } from "react";
import { Bot, Scale, ShieldCheck } from "lucide-react";
import {
  Banner,
  Button,
  Dialog,
  DialogHeader,
  Divider,
  Heading,
  Tab,
  TabList,
  Text,
} from "@astryxdesign/core";
import { useApp } from "../../lib/theme";

export type LegalTab = "privacy" | "terms" | "ai";

export function LegalDocsModal({
  open,
  initialTab = "privacy",
  onClose,
}: {
  open: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
}) {
  const { resolvedLang, t } = useApp();
  const [tab, setTab] = useState<LegalTab>(initialTab);
  const tr = resolvedLang === "tr";

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) onClose();
  };

  return (
    <Dialog
      isOpen={open}
      onOpenChange={handleOpenChange}
      width="min(680px, 94vw)"
      maxHeight="84dvh"
      padding={0}
      purpose="info"
    >
      <div className="flex flex-col max-h-[84dvh]" data-testid="legal-docs-modal">
        <div className="px-5 pt-5 pb-4 shrink-0 border-b border-[var(--border)]">
          <DialogHeader
            title={tr ? "Yasal Belgeler & Sorumluluk" : "Legal Documents & Disclaimers"}
            subtitle={
              tr
                ? "Yerel öncelikli gizlilik, kullanım koşulları ve yapay zekâ kapsamı."
                : "Local-first privacy policy, terms of use, and AI assistant boundaries."
            }
            onOpenChange={handleOpenChange}
          />
        </div>

        <div className="px-5 pt-2">
          <TabList
            value={tab}
            onChange={(next) => setTab(next as LegalTab)}
            size="sm"
            hasDivider
          >
            <Tab
              value="privacy"
              label={tr ? "Gizlilik Politikası" : "Privacy Policy"}
              icon={<ShieldCheck className="w-3.5 h-3.5" />}
            />
            <Tab
              value="terms"
              label={tr ? "Kullanım Koşulları" : "Terms of Use"}
              icon={<Scale className="w-3.5 h-3.5" />}
            />
            <Tab
              value="ai"
              label={tr ? "Yapay Zekâ Uyarısı" : "AI Disclaimer"}
              icon={<Bot className="w-3.5 h-3.5" />}
            />
          </TabList>
        </div>

        <div className="flex-1 overflow-y-auto mac-scroll px-5 py-4 space-y-4">
          {tab === "privacy" && (
            <div className="space-y-3">
              <Heading level={3} className="m-0">
                {tr ? "ToolLens Gizlilik Politikası" : "ToolLens Privacy Policy"}
              </Heading>
              <Banner
                status="info"
                title={tr ? "Yerel Öncelikli Mimari" : "Local-First Architecture"}
                description={
                  tr
                    ? "Tarama raporları, canlı proxy günlükleri ve Copilot geçmişi cihazınızdaki ~/.toollens dizininde tutulur."
                    : "Scan reports, live proxy logs, and Copilot threads stay inside ~/.toollens on your machine."
                }
                collapsible={false}
              />
              <Text type="body" color="secondary" as="p" className="m-0">
                {tr
                  ? "Varsayılan olarak bilgisayarınızda çalışan tüm analizler, proje kayıtları ve güvenlik bulguları yalnızca yerel SQLite ve JSON dosyalarında saklanır."
                  : "By default, all analyses, project metadata, and security findings are stored solely in local SQLite and JSON files on your device."}
              </Text>
              <ul className="m-0 pl-5 space-y-2 list-disc text-sm" style={{ color: "var(--muted)" }}>
                {tr ? (
                  <>
                    <li><strong style={{ color: "var(--fg)" }}>Telemetri Yoktur:</strong> Kullanım verisi, kimlik bilgisi veya kaynak kodunuz üçüncü taraf analitik sunucularına gönderilmez.</li>
                    <li><strong style={{ color: "var(--fg)" }}>İsteğe Bağlı Ağ İstekleri:</strong> Yalnızca sizin başlattığınız GitHub deposu taramaları, doküman araştırması veya güncelleme denetimi sırasında ilgili adrese istek atılır.</li>
                    <li><strong style={{ color: "var(--fg)" }}>AI Sağlayıcı Seçimi:</strong> Yerel CLI veya Ollama kullandığınızda içerik makinenizden çıkmaz. Uzak API seçtiğinizde yalnızca Copilot iletiniz ve eklediğiniz bağlam o sağlayıcıya iletilir.</li>
                    <li><strong style={{ color: "var(--fg)" }}>API Anahtarları:</strong> Kaydedilen anahtarlar yerel ayarlarınızda tutulur ve arayüze açık olarak geri döndürülmez.</li>
                  </>
                ) : (
                  <>
                    <li><strong style={{ color: "var(--fg)" }}>Zero Telemetry:</strong> No usage tracking, crash analytics, or source code leaves your machine automatically.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Explicit Network Actions:</strong> Remote requests run only when you scan a GitHub repository or HTTP endpoint, enable Docs Research, or check GitHub Releases for updates.</li>
                    <li><strong style={{ color: "var(--fg)" }}>AI Provider Routing:</strong> Local CLIs and Ollama keep prompts on-device. When you pick a cloud API, only your Copilot message and attached context are sent to that provider.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Key Protection:</strong> Saved API keys remain in local settings storage and are masked from UI readouts.</li>
                  </>
                )}
              </ul>
            </div>
          )}

          {tab === "terms" && (
            <div className="space-y-3">
              <Heading level={3} className="m-0">
                {tr ? "Kullanıcı Sözleşmesi ve Sorumluluk Reddi" : "Terms of Use & Security Disclaimer"}
              </Heading>
              <Banner
                status="warning"
                title={tr ? "İnsan Doğrulaması Gereklidir" : "Human Review Required"}
                description={
                  tr
                    ? "Otomatik analizler %100 güvenlik garantisi vermez; üretim ortamından önce kod ve izinleri gözden geçirin."
                    : "Automated checks do not guarantee 100% security; always inspect tool code and permissions before production use."
                }
                collapsible={false}
              />
              <Text type="body" color="secondary" as="p" className="m-0">
                {tr
                  ? "ToolLens, MCP sunucuları, skill dosyaları ve yerel istemci yapılandırmaları için otomatik risk puanları ve çalışma zamanı koruma kuralları üretir."
                  : "ToolLens provides automated static, protocol, and runtime inspection for MCP servers, skills, and local client configurations."}
              </Text>
              <ul className="m-0 pl-5 space-y-2 list-disc text-sm" style={{ color: "var(--muted)" }}>
                {tr ? (
                  <>
                    <li><strong style={{ color: "var(--fg)" }}>Kesin Garanti Değildir:</strong> Statik analiz ve canlı kurallar yanlış pozitif veya yanlış negatif sonuçlar üretebilir.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Kullanıcı Doğrulaması:</strong> Hassas verilere veya üretim sistemlerine erişim vermeden önce MCP araç kodunu, izinlerini ve önerilen yamaları kendiniz doğrulayın.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Yapılandırma Yedekleri:</strong> Koruma işlemi Antigravity, Claude, Codex veya Cursor yapılandırmalarını düzenlemeden önce zaman damgalı yedek oluşturur; değişikliklerin etkinleşmesi için ilgili istemciyi yeniden başlatmanız gerekir.</li>
                  </>
                ) : (
                  <>
                    <li><strong style={{ color: "var(--fg)" }}>No Complete Guarantee:</strong> Heuristic, AST, and runtime checks can yield false positives or false negatives and cannot guarantee absolute security alone.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Independent Verification:</strong> Always review MCP permissions, third-party source code, and suggested fixes before granting access to sensitive files or credentials.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Config Backups:</strong> Wrapping local MCP clients creates a timestamped backup before modifying client configs; restart the affected AI client for protection to activate.</li>
                  </>
                )}
              </ul>
            </div>
          )}

          {tab === "ai" && (
            <div className="space-y-3">
              <Heading level={3} className="m-0">
                {tr ? "Yapay Zekâ Asistanı Uyarısı" : "AI Assistant Disclaimer"}
              </Heading>
              <Banner
                status="info"
                title={tr ? "Copilot Yalnızca Karar Destek Aracıdır" : "Copilot Is Decision-Support Only"}
                description={
                  tr
                    ? "Üretilen açıklamalar, yamalar ve risk özetleri hata içerebilir. Uygulamadan önce bulgu kanıtıyla karşılaştırın."
                    : "Generated explanations, patches, and summaries may be inaccurate. Verify against concrete finding evidence before applying."
                }
                collapsible={false}
              />
              <ul className="m-0 pl-5 space-y-2 list-disc text-sm" style={{ color: "var(--muted)" }}>
                {tr ? (
                  <>
                    <li><strong style={{ color: "var(--fg)" }}>Kanıt Önceliği:</strong> ToolLens güvenlik puanlarını deterministik statik/dinamik analiz kurallarıyla hesaplar; yapay zekâ yalnızca yorumlama ve özetleme sağlar.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Hassas Veri Paylaşımı:</strong> Bulut API sağlayıcısı kullanırken API anahtarı, parola veya gizli üretim verilerini sohbet kutusuna yapıştırmayın.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Onaylı İşlemler:</strong> Varsayılan &quot;Dengeli&quot; ilke, dosya veya yapılandırma değişikliklerinden önce açık kullanıcı onayı ister.</li>
                  </>
                ) : (
                  <>
                    <li><strong style={{ color: "var(--fg)" }}>Evidence First:</strong> ToolLens computes security scores deterministically via static and runtime engines; the AI assistant only explains, summarizes, and drafts remediation guidance.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Sensitive Data Hygiene:</strong> Avoid pasting secrets, credentials, or private production data when using cloud API providers.</li>
                    <li><strong style={{ color: "var(--fg)" }}>Policy Controls:</strong> The default Balanced policy requires explicit approval before Copilot modifies files or client configurations.</li>
                  </>
                )}
              </ul>
            </div>
          )}
        </div>

        <Divider />
        <div className="px-5 py-3 flex justify-end">
          <Button variant="primary" size="sm" label={t("common.close")} onClick={onClose} />
        </div>
      </div>
    </Dialog>
  );
}
