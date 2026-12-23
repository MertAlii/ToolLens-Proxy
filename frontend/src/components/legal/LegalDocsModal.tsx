import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, BookOpen, Calendar, Clock, FileText, Scale, ShieldCheck } from "lucide-react";
import {
  Badge,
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
import {
  countLegalDocumentWords,
  estimateReadingMinutes,
  LEGAL_DOCUMENTS,
  type LegalTab,
} from "../../lib/legalDocs";
import { useApp } from "../../lib/theme";

export type { LegalTab };

export function LegalDocsModal({
  open,
  initialTab = "privacy",
  onClose,
}: {
  open: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
}) {
  const { resolvedLang, resolvedReducedMotion, t } = useApp();
  const [tab, setTab] = useState<LegalTab>(initialTab);
  const [activeSectionId, setActiveSectionId] = useState<string>("");
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const tr = resolvedLang === "tr";

  const doc = LEGAL_DOCUMENTS[resolvedLang][tab];
  const wordCount = useMemo(() => countLegalDocumentWords(doc), [doc]);
  const readMinutes = useMemo(() => estimateReadingMinutes(wordCount), [wordCount]);
  const formattedWords = useMemo(
    () => new Intl.NumberFormat(tr ? "tr-TR" : "en-US").format(wordCount),
    [wordCount, tr],
  );

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    setActiveSectionId(doc.sections[0]?.id ?? "");
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [tab, open, doc.sections]);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) onClose();
  };

  const handleJumpTo = (sectionId: string) => {
    setActiveSectionId(sectionId);
    const el = document.getElementById(`legal-${tab}-${sectionId}`);
    const container = scrollContainerRef.current;
    if (!el || !container) return;
    const containerRect = container.getBoundingClientRect();
    const targetRect = el.getBoundingClientRect();
    const nextTop = container.scrollTop + (targetRect.top - containerRect.top) - 16;
    container.scrollTo({
      top: Math.max(0, nextTop),
      behavior: resolvedReducedMotion ? "auto" : "smooth",
    });
  };

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const containerTop = container.getBoundingClientRect().top + 48;
    let current = doc.sections[0]?.id ?? "";
    for (const sec of doc.sections) {
      const el = document.getElementById(`legal-${tab}-${sec.id}`);
      if (!el) continue;
      if (el.getBoundingClientRect().top <= containerTop) {
        current = sec.id;
      } else {
        break;
      }
    }
    if (current && current !== activeSectionId) {
      setActiveSectionId(current);
    }
  };

  return (
    <Dialog
      isOpen={open}
      onOpenChange={handleOpenChange}
      width="min(780px, 94vw)"
      maxHeight="86dvh"
      padding={0}
      purpose="info"
    >
      <div
        className="flex flex-col max-h-[86dvh]"
        style={{ background: "var(--surface)", color: "var(--fg)" }}
        data-testid="legal-docs-modal"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 shrink-0 border-b border-[var(--border)]">
          <DialogHeader
            title={tr ? "Yasal Belgeler & Sorumluluk" : "Legal Documents & Disclaimers"}
            subtitle={
              tr
                ? "Yerel öncelikli gizlilik, lisans ve kullanım koşulları ile yapay zekâ sorumluluk reddi."
                : "Local-first privacy policy, open-source license terms, and AI assistant boundaries."
            }
            onOpenChange={handleOpenChange}
          />
        </div>

        {/* Tab Bar */}
        <div className="px-5 sm:px-6 pt-2 shrink-0">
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
              label={tr ? "Kullanıcı Sözleşmesi & EULA" : "Terms of Use & EULA"}
              icon={<Scale className="w-3.5 h-3.5" />}
            />
            <Tab
              value="ai"
              label={tr ? "Yapay Zekâ ve Güvenlik" : "AI & Security Disclaimer"}
              icon={<Bot className="w-3.5 h-3.5" />}
            />
          </TabList>
        </div>

        {/* Scrollable Document Body */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto mac-scroll px-5 sm:px-6 py-5 space-y-5"
        >
          {/* Title & Metadata Line */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral" label={doc.version} />
              <Badge
                variant="info"
                label={tr ? `${doc.sections.length} Madde` : `${doc.sections.length} Articles`}
              />
            </div>

            <Heading level={2} className="m-0 leading-snug">
              {doc.title}
            </Heading>

            <Text type="body" color="secondary" as="p" className="m-0 leading-relaxed">
              {doc.subtitle}
            </Text>

            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs"
              style={{ color: "var(--muted)" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {tr ? "Yürürlük Tarihi:" : "Effective Date:"}{" "}
                  <strong style={{ color: "var(--fg)" }}>{doc.effectiveDate}</strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {tr ? `${formattedWords} kelime` : `${formattedWords} words`}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {tr ? `~${readMinutes} dk okuma` : `~${readMinutes} min read`}
                </span>
              </span>
            </div>
          </div>

          {/* Clickable Section-Jump TOC Pills */}
          <nav
            aria-label={tr ? "Belge içindekiler" : "Document table of contents"}
            className="rounded-xl p-3 border border-[var(--border)] space-y-2"
            style={{ background: "var(--surface-soft)" }}
          >
            <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--muted)" }}>
              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{tr ? "Bölüme Git" : "Jump to Article"}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {doc.sections.map((sec) => {
                const isActive = activeSectionId === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => handleJumpTo(sec.id)}
                    className="px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      background: isActive ? "var(--fg)" : "var(--surface)",
                      color: isActive ? "var(--bg)" : "var(--fg)",
                      borderColor: isActive ? "var(--fg)" : "var(--border)",
                      fontWeight: isActive ? 600 : 500,
                    }}
                  >
                    {sec.number}: {sec.tocLabel}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Status Banner */}
          <Banner
            status={doc.bannerStatus}
            title={doc.bannerTitle}
            description={doc.bannerDescription}
            collapsible={false}
          />

          {/* Executive Summary Card */}
          <div
            className="rounded-xl p-4 border border-[var(--border)] space-y-2"
            style={{ background: "var(--surface-soft)" }}
          >
            <Text type="label" color="primary" display="block">
              {doc.summaryTitle}
            </Text>
            <ul className="m-0 pl-5 space-y-1.5 list-disc text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
              {doc.summaryPoints.map((pt) => (
                <li key={pt} style={{ color: "var(--fg)" }}>
                  <span style={{ color: "var(--muted)" }}>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <Divider />

          {/* Numbered Formal Articles */}
          <div className="space-y-6 pb-2">
            {doc.sections.map((sec) => (
              <article
                key={sec.id}
                id={`legal-${tab}-${sec.id}`}
                className="space-y-2.5 scroll-mt-4 pb-5 border-b border-[var(--border)] last:border-b-0 last:pb-0"
              >
                <div className="flex flex-wrap items-baseline gap-2">
                  <span
                    className="text-xs font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md border border-[var(--border)] shrink-0"
                    style={{ background: "var(--surface-soft)", color: "var(--fg)" }}
                  >
                    {sec.number}
                  </span>
                  <Heading level={4} accessibilityLevel={3} className="m-0 leading-snug">
                    {sec.title}
                  </Heading>
                </div>

                {sec.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="m-0 text-sm leading-[1.72]"
                    style={{ color: "var(--muted)" }}
                  >
                    {paragraph}
                  </p>
                ))}

                {sec.bullets && sec.bullets.length > 0 && (
                  <ul
                    className="m-0 pl-5 space-y-2 list-disc text-sm leading-[1.68]"
                    style={{ color: "var(--muted)" }}
                  >
                    {sec.bullets.map((item, idx) => (
                      <li key={idx}>
                        {item.label && (
                          <strong style={{ color: "var(--fg)" }}>{item.label}: </strong>
                        )}
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {sec.note && (
                  <div
                    className="rounded-lg px-3.5 py-2.5 border border-[var(--border)] text-xs leading-relaxed"
                    style={{
                      background: "var(--surface-soft)",
                      color: "var(--fg)",
                    }}
                  >
                    {sec.note}
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>

        <Divider />

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <Text type="supporting" color="secondary">
            ToolLens {doc.version} · {doc.effectiveDate}
          </Text>
          <Button variant="primary" size="sm" label={t("common.close")} onClick={onClose} />
        </div>
      </div>
    </Dialog>
  );
}
