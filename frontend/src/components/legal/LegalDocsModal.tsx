import { useEffect, useState } from "react";
import { ShieldCheck, Scale, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../../lib/theme";

export type LegalTab = "privacy" | "terms";

export function LegalDocsModal({
  open,
  initialTab = "privacy",
  onClose,
}: {
  open: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
}) {
  const { resolvedLang, resolvedTheme, t } = useApp();
  const [tab, setTab] = useState<LegalTab>(initialTab);
  const tr = resolvedLang === "tr";
  const solidBg = resolvedTheme === "dark" ? "#0e0e11" : "#ffffff";

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{
            background: "rgba(0, 0, 0, 0.78)",
            WebkitBackdropFilter: "blur(6px)",
            backdropFilter: "blur(6px)",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          data-testid="legal-docs-modal"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ type: "spring", stiffness: 460, damping: 34 }}
          >
            <div
              className="flex flex-col overflow-hidden"
              style={{
                width: "min(660px, 94vw)",
                maxHeight: "82vh",
                borderRadius: 20,
                backgroundColor: solidBg,
                opacity: 1,
                border: "1px solid var(--border-strong)",
                boxShadow: "0 24px 64px rgba(0, 0, 0, 0.55)",
              }}
            >
              <div className="px-5 py-3.5 flex items-center justify-between gap-3 border-b border-[var(--border)]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab("privacy")}
                    className={`${tab === "privacy" ? "btn-primary" : "btn-ghost"} !h-8 !px-3 text-[12.5px]`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{tr ? "Gizlilik Politikası" : "Privacy Policy"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("terms")}
                    className={`${tab === "terms" ? "btn-primary" : "btn-ghost"} !h-8 !px-3 text-[12.5px]`}
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>{tr ? "Kullanıcı Sözleşmesi" : "Terms & Disclaimer"}</span>
                  </button>
                </div>
                <button type="button" onClick={onClose} className="btn-ghost !h-7 !w-7 !p-0" aria-label={t("common.close")}>
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto mac-scroll p-5 space-y-4 text-[13px] leading-relaxed text-[var(--fg)]">
                {tab === "privacy" ? (
                  tr ? (
                    <>
                      <h3 className="m-0 text-[16px] font-semibold">ToolLens Gizlilik Politikası</h3>
                      <p className="m-0 text-[var(--muted)]">
                        ToolLens yerel öncelikli bir güvenlik aracıdır. Varsayılan olarak bilgisayarınızda çalışan tüm
                        taramalar, canlı proxy günlükleri, proje kayıtları ve Copilot sohbet geçmişi yalnızca kendi
                        cihazınızdaki SQLite ve JSON dosyalarında (~/.toollens) saklanır.
                      </p>
                      <ul className="m-0 pl-5 space-y-2 text-[var(--muted)] list-disc">
                        <li><strong className="text-[var(--fg)]">Telemetri Yoktur:</strong> Kullanım verisi, kimlik bilgisi veya kaynak kodunuz üçüncü taraf analitik sunucularına gönderilmez.</li>
                        <li><strong className="text-[var(--fg)]">İsteğe Bağlı Ağ İstekleri:</strong> Yalnızca sizin başlattığınız GitHub deposu taramaları, doküman araştırması veya harici güncelleme denetimi sırasında ilgili adrese istek atılır.</li>
                        <li><strong className="text-[var(--fg)]">Yapay Zekâ Sağlayıcıları:</strong> Yerel CLI veya Ollama kullandığınızda içerik makinenizden çıkmaz. OpenAI, Anthropic veya Gemini gibi uzak API seçtiğinizde yalnızca sorduğunuz Copilot iletisi ve eklediğiniz bağlam o sağlayıcıya iletilir.</li>
                        <li><strong className="text-[var(--fg)]">API Anahtarları:</strong> Kaydettiğiniz anahtarlar yerel ayarlarınızda tutulur ve arayüze geri gönderilmez.</li>
                      </ul>
                    </>
                  ) : (
                    <>
                      <h3 className="m-0 text-[16px] font-semibold">ToolLens Privacy Policy</h3>
                      <p className="m-0 text-[var(--muted)]">
                        ToolLens is designed as a local-first desktop security workspace. Scan reports, live proxy events,
                        project metadata, and Copilot thread history stay in your local SQLite and JSON files under ~/.toollens.
                      </p>
                      <ul className="m-0 pl-5 space-y-2 text-[var(--muted)] list-disc">
                        <li><strong className="text-[var(--fg)]">Zero Telemetry:</strong> No usage tracking, crash analytics, or source code leaves your machine automatically.</li>
                        <li><strong className="text-[var(--fg)]">Explicit Network Actions:</strong> Remote requests happen only when you scan a GitHub repository/HTTP server, enable Docs Research, or check GitHub Releases for updates.</li>
                        <li><strong className="text-[var(--fg)]">AI Model Providers:</strong> Local CLIs and Ollama keep prompts on-device. When you choose a cloud API (OpenAI, Anthropic, Gemini), only the Copilot prompt and attached context are sent to that provider.</li>
                        <li><strong className="text-[var(--fg)]">Key Handling:</strong> Saved API keys stay in local settings storage and are masked from UI readouts.</li>
                      </ul>
                    </>
                  )
                ) : tr ? (
                  <>
                    <h3 className="m-0 text-[16px] font-semibold">Kullanıcı Sözleşmesi ve Sorumluluk Reddi</h3>
                    <p className="m-0 text-[var(--muted)]">
                      ToolLens, MCP sunucuları, skill dosyaları ve yerel istemci yapılandırmaları hakkında otomatik risk
                      puanları ve koruma kuralları üretir.
                    </p>
                    <ul className="m-0 pl-5 space-y-2 text-[var(--muted)] list-disc">
                      <li><strong className="text-[var(--fg)]">Kesin Garanti Değildir:</strong> Statik analiz ve canlı kurallar yanlış pozitif (güvenli kodu uyarma) veya yanlış negatif (gizli bir açığı kaçırma) sonuçlar üretebilir; %100 güvenlik garantisi vermez.</li>
                      <li><strong className="text-[var(--fg)]">Kullanıcı Doğrulaması:</strong> Üretim ortamına veya hassas verilere erişim izni vermeden önce MCP araç kodunu, izinlerini ve önerilen yamaları kendiniz gözden geçirmeniz gerekir.</li>
                      <li><strong className="text-[var(--fg)]">Yapılandırma Yedekleri:</strong> &quot;Koru&quot; işlemi Antigravity, Claude, Codex veya Cursor yapılandırmalarını düzenlemeden önce zaman damgalı yedek oluşturur; değişikliklerin etkinleşmesi için ilgili AI uygulamasını yeniden başlatmanız gerekir.</li>
                    </ul>
                  </>
                ) : (
                  <>
                    <h3 className="m-0 text-[16px] font-semibold">Terms of Use &amp; Security Disclaimer</h3>
                    <p className="m-0 text-[var(--muted)]">
                      ToolLens provides automated static, protocol, and runtime inspection for MCP servers, skills, and local
                      client setups.
                    </p>
                    <ul className="m-0 pl-5 space-y-2 text-[var(--muted)] list-disc">
                      <li><strong className="text-[var(--fg)]">No 100% Guarantee:</strong> Heuristic and AST checks can produce false positives or false negatives and cannot guarantee complete security on their own.</li>
                      <li><strong className="text-[var(--fg)]">Human Review Required:</strong> Always review MCP permissions, third-party code, and Copilot suggestions before granting access to sensitive files or keys.</li>
                      <li><strong className="text-[var(--fg)]">Client Config Backups:</strong> Wrapping local MCP clients creates a timestamped backup before editing your config; restart the affected AI client so the proxy wrapper takes effect.</li>
                    </ul>
                  </>
                )}
              </div>

              <div className="px-5 py-3 border-t border-[var(--border)] flex justify-end">
                <button type="button" onClick={onClose} className="btn-primary !h-8 !px-4 text-[12.5px]">
                  {t("common.close")}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
