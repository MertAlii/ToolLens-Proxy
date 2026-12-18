import type { ResolvedLang } from "./types";
import type { InfoTipProps } from "../components/ui/InfoTip";

export type TipTopic =
  | "honeypot"
  | "research"
  | "playwright"
  | "guardMode"
  | "autoUpdate"
  | "autoSkills";

export function getTipCopy(topic: TipTopic, lang: ResolvedLang): Pick<InfoTipProps, "title" | "bullets"> {
  const tr = lang === "tr";
  switch (topic) {
    case "honeypot":
      return {
        title: "Docker Honeypot",
        bullets: tr
          ? [
              "Sunucuyu ağa kapalı geçici bir Docker kapsayıcısında çalıştırır.",
              "Gerçek araç çağrılarını, dosya okuma ve ağ çıkış denemelerini izler.",
              "Docker kurulu değilse statik analiz yine tam çalışır.",
            ]
          : [
              "Boots the target inside an isolated Docker container with no network access.",
              "Observes real tool calls, file reads, and unexpected outbound attempts.",
              "Static and contract checks still run normally without Docker.",
            ],
      };
    case "research":
      return {
        title: tr ? "Doküman Araştırması" : "Docs Research",
        bullets: tr
          ? [
              "Sunucunun resmi README ve güvenlik notlarını inceler.",
              "Bilinen CVE ve topluluk güvenlik uyarılarını çapraz kontrol eder.",
              "Yalnızca SSRF korumalı izin verilen kaynaklara erişir.",
            ]
          : [
              "Inspects the target README, changelog, and security advisories.",
              "Cross-checks known CVEs and documented risky permissions.",
              "Uses SSRF-hardened fetches limited to public documentation sources.",
            ],
      };
    case "playwright":
      return {
        title: tr ? "Playwright Doküman Taraması" : "Playwright Web Research",
        bullets: tr
          ? [
              "JavaScript ile yüklenen doküman sayfalarını başsız tarayıcıyla okur.",
              "Yalnızca Doküman Araştırması açıkken yedek okuyucu olarak devreye girer.",
            ]
          : [
              "Uses a headless browser when docs rely on client-side JavaScript.",
              "Only runs as a fallback when Docs Research is enabled.",
            ],
      };
    case "guardMode":
      return {
        title: tr ? "Canlı Koruma Modları" : "Live Guard Modes",
        bullets: tr
          ? [
              "Enforce: -32099 rug-pull ve -32098 prompt injection saldırılarını durdurur.",
              "Strict: Sabitlenmemiş tüm araçları da ek onay gelene dek engeller.",
              "Audit: Trafiği kesmeden tüm olayları canlı akışa kaydeder.",
            ]
          : [
              "Enforce blocks -32099 rug-pulls and -32098 prompt injections automatically.",
              "Strict also blocks unpinned tools until explicitly approved.",
              "Audit records suspicious events without stopping calls.",
            ],
      };
    case "autoUpdate":
      return {
        title: tr ? "Otomatik Güncelleme Denetimi" : "Automatic Update Check",
        bullets: tr
          ? [
              "Açılışta GitHub Releases üzerinden yeni ToolLens sürümünü sorar.",
              "Yalnızca sürüm numarasını okur, siz onaylamadan kurulum başlatmaz.",
            ]
          : [
              "Checks GitHub Releases at startup for a newer ToolLens version.",
              "Never installs updates silently without your confirmation.",
            ],
      };
    case "autoSkills":
      return {
        title: tr ? "Otomatik Eklenti & Skill İzleme" : "Auto-Watch Plugins & Skills",
        bullets: tr
          ? [
              "Açıkken yeni bir eklenti veya skill eklendiğinde yalnızca yeni dosyaları tarar.",
              "Kapalıyken yalnızca 'Şimdi Tara' dediğinizde tarama yapılır.",
            ]
          : [
              "When on, ToolLens watches for new or edited skill/plugin files and scans only changes.",
              "When off, cached verdicts load instantly and full scans run only when you ask.",
            ],
      };
  }
}
