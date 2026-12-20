import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FileCode2, ShieldCheck, Sparkles } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Code,
  CodeBlock,
  Collapsible,
  EmptyState,
  Tab,
  TabList,
  Text,
} from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { Finding, ToolContract } from "../../lib/types";
import { readActionHint, readPlainReason } from "../skills/skillFindingsHelpers";
import { StatusPill, type StatusTone } from "../ui/Primitives";

const SEV_TONE: Record<string, StatusTone> = {
  critical: "critical",
  high: "high",
  medium: "caution",
  low: "accent",
  info: "neutral",
};

interface AiTriageInfo {
  verdict?: string;
  is_false_positive?: boolean;
  reason_tr?: string;
  reason_en?: string;
  action_tr?: string;
  action_en?: string;
}

function readAiTriage(f: Finding): AiTriageInfo | null {
  const raw = f.metadata?.ai_triage;
  if (!raw || typeof raw !== "object") return null;
  return raw as AiTriageInfo;
}

function aiTriageBadge(triage: AiTriageInfo, t: (k: "finding.aiFalsePositive" | "finding.aiVerified" | "finding.aiSuspicious") => string) {
  if (triage.is_false_positive) {
    return <Badge variant="neutral" label={t("finding.aiFalsePositive")} />;
  }
  const v = (triage.verdict || "").toLowerCase();
  if (v === "confirmed" || v === "true_positive" || v === "verified" || v === "high_risk" || v === "critical_risk") {
    return <Badge variant="warning" label={t("finding.aiSuspicious")} />;
  }
  return <Badge variant="info" label={t("finding.aiVerified")} />;
}

interface FindingGroup {
  ruleId: string;
  primary: Finding;
  items: Finding[];
}

export function FindingsTable({
  findings,
  tools,
  onAskAi,
}: {
  findings: Finding[];
  tools: ToolContract[];
  onAskAi: (f: Finding) => void;
}) {
  const { resolvedLang, t } = useApp();
  const [tab, setTab] = useState<"findings" | "tools">("findings");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [openSchemas, setOpenSchemas] = useState<Record<string, boolean>>({});
  const tr = resolvedLang === "tr";

  const groups = useMemo<FindingGroup[]>(() => {
    const map = new Map<string, Finding[]>();
    for (const f of findings) {
      const key = f.rule_id || f.title;
      const bucket = map.get(key) || [];
      bucket.push(f);
      map.set(key, bucket);
    }
    return Array.from(map.entries()).map(([ruleId, items]) => ({
      ruleId,
      primary: items[0],
      items,
    }));
  }, [findings]);

  return (
    <Card padding={0} className="overflow-hidden" data-testid="findings-table">
      <div className="px-4 pt-2">
        <TabList
          value={tab}
          onChange={(next) => setTab(next as "findings" | "tools")}
          hasDivider
          edge="outset"
          size="md"
        >
          <Tab
            value="findings"
            label={t("report.findings")}
            endContent={<Badge variant={findings.length > 0 ? "warning" : "neutral"} label={String(findings.length)} />}
          />
          <Tab
            value="tools"
            label={t("report.contracts")}
            endContent={<Badge variant="neutral" label={String(tools.length)} />}
          />
        </TabList>
      </div>

      <div className="p-3 sm:p-4">
        {tab === "findings" ? (
          findings.length === 0 ? (
            <EmptyState
              isCompact
              icon={<ShieldCheck className="w-7 h-7 text-[var(--safe)]" />}
              title={t("report.noFindings")}
              description={
                tr
                  ? "Bu taramada güvenlik bulgusu tespit edilmedi."
                  : "No security issues were detected during this scan."
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {groups.map((grp) => {
                const f = grp.primary;
                const isOpen = openGroup === grp.ruleId;
                const title = tr && f.title_tr ? f.title_tr : f.title;
                const sev = (f.severity || "info").toLowerCase();
                const groupTriage = readAiTriage(f);

                return (
                  <div key={grp.ruleId} className="py-1 first:pt-0 last:pb-0">
                    <Collapsible
                      isOpen={isOpen}
                      onOpenChange={(next) => setOpenGroup(next ? grp.ruleId : null)}
                      trigger={
                        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 w-full pr-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                            <StatusPill
                              tone={SEV_TONE[sev] ?? "neutral"}
                              label={sev.charAt(0).toUpperCase() + sev.slice(1)}
                            />
                            {groupTriage && aiTriageBadge(groupTriage, t)}
                            {f.owasp_mcp && <Badge variant="info" label={f.owasp_mcp} />}
                            {f.evidence_tier && (
                              <Badge variant="neutral" label={f.evidence_tier} />
                            )}
                            {grp.items.length > 1 && (
                              <Badge
                                variant="neutral"
                                label={`×${grp.items.length}`}
                              />
                            )}
                            <Text type="label" color="primary" className="truncate min-w-0">
                              {title}
                            </Text>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Code color="secondary" size="inherit">
                              {f.rule_id}
                            </Code>
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                              }}
                            >
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={<Sparkles className="w-3.5 h-3.5" />}
                                label={t("report.askAi")}
                                onClick={() => onAskAi(f)}
                              />
                            </span>
                          </div>
                        </div>
                      }
                    >
                      <div className="px-1 sm:px-2 pb-3 pt-2 space-y-3">
                        {grp.items.map((occ, occIdx) => {
                          const whyRisky = readPlainReason(occ, tr);
                          const whatToDo = readActionHint([occ], sev === "critical" ? "critical_risk" : sev === "high" ? "high_risk" : "caution", tr);
                          const triage = readAiTriage(occ);
                          const triageReason = triage ? (tr ? triage.reason_tr || triage.reason_en : triage.reason_en || triage.reason_tr) : "";
                          const triageAction = triage ? (tr ? triage.action_tr || triage.action_en : triage.action_en || triage.action_tr) : "";
                          return (
                            <div
                              key={occIdx}
                              className="rounded-xl p-3.5 space-y-3 border border-[var(--border)] bg-[var(--surface)]"
                            >
                              {triage && (triageReason || triageAction) && (
                                <div
                                  className="rounded-lg p-3 space-y-1.5 border"
                                  style={{
                                    borderColor: triage.is_false_positive ? "var(--border)" : "var(--accent-border)",
                                    background: triage.is_false_positive ? "var(--card)" : "var(--accent-soft)",
                                  }}
                                  data-testid="finding-ai-triage-note"
                                >
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Sparkles className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                                    <Text type="label" color="primary">{t("finding.aiTriageNote")}</Text>
                                    {aiTriageBadge(triage, t)}
                                  </div>
                                  {triageReason && (
                                    <Text type="supporting" color="primary" as="p" className="m-0 leading-relaxed">
                                      {triageReason}
                                    </Text>
                                  )}
                                  {triageAction && (
                                    <Text type="supporting" color="secondary" as="p" className="m-0 leading-relaxed">
                                      {triageAction}
                                    </Text>
                                  )}
                                </div>
                              )}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div
                                  className="rounded-lg p-3 space-y-1 border border-[var(--border)]"
                                  style={{ background: "var(--card)" }}
                                >
                                  <div className="flex items-center gap-1.5" style={{ color: "var(--caution)" }}>
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                    <Text type="label" color="inherit">
                                      {tr ? "Neden riskli?" : "Why risky?"}
                                    </Text>
                                  </div>
                                  <Text type="supporting" color="primary" as="p" className="m-0 leading-relaxed">
                                    {whyRisky}
                                  </Text>
                                </div>

                                <div
                                  className="rounded-lg p-3 space-y-1 border border-[var(--border)]"
                                  style={{ background: "var(--safe-bg)" }}
                                >
                                  <div className="flex items-center gap-1.5" style={{ color: "var(--safe)" }}>
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    <Text type="label" color="inherit">
                                      {tr ? "Ne yapmalıyım?" : "What should I do?"}
                                    </Text>
                                  </div>
                                  <Text type="supporting" color="primary" as="p" className="m-0 leading-relaxed">
                                    {whatToDo}
                                  </Text>
                                </div>
                              </div>

                              {(occ.location || occ.tool_name) && (
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <FileCode2 className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]" />
                                    <span className="break-all">
                                      <Code color="secondary" size="inherit">
                                        {occ.location || occ.tool_name}
                                        {occ.line ? `:${occ.line}` : ""}
                                      </Code>
                                    </span>
                                  </div>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={<Sparkles className="w-3.5 h-3.5" />}
                                    label={t("report.askAi")}
                                    onClick={() => onAskAi(occ)}
                                  />
                                </div>
                              )}

                              {occ.evidence && (
                                <CodeBlock
                                  code={occ.evidence}
                                  language="plaintext"
                                  hasLanguageLabel={false}
                                  hasCopyButton
                                  isWrapped
                                  size="sm"
                                  width="100%"
                                  maxHeight={220}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </Collapsible>
                  </div>
                );
              })}
            </div>
          )
        ) : tools.length === 0 ? (
          <EmptyState
            isCompact
            title={t("report.noTools")}
            description={
              tr
                ? "Bu hedefte incelemeye alınmış MCP araç sözleşmesi bulunamadı."
                : "No MCP tool contracts were discovered for this target."
            }
          />
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {tools.map((tool, idx) => {
              const key = `${tool.name}-${tool.schema_hash || idx}`;
              const schema = tool.inputSchema || tool.input_schema || {};
              const props =
                schema && typeof schema.properties === "object" && schema.properties
                  ? Object.keys(schema.properties as Record<string, unknown>)
                  : [];
              const schemaOpen = Boolean(openSchemas[key]);

              return (
                <div key={key} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Code size="inherit">{tool.name}</Code>
                        {props.length > 0 && (
                          <Text type="supporting" color="secondary">
                            ({props.slice(0, 6).join(", ")}
                            {props.length > 6 ? ", …" : ""})
                          </Text>
                        )}
                      </div>
                      {tool.description && (
                        <Text
                          type="supporting"
                          color="secondary"
                          as="p"
                          className="m-0 leading-relaxed whitespace-pre-wrap break-words"
                        >
                          {tool.description}
                        </Text>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {tool.schema_hash && (
                        <Code color="secondary" size="inherit">
                          {tool.schema_hash.slice(0, 10)}
                        </Code>
                      )}
                      {Object.keys(schema).length > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          label={schemaOpen ? t("report.hideSchema") : t("report.showSchema")}
                          onClick={() => setOpenSchemas((prev) => ({ ...prev, [key]: !prev[key] }))}
                        />
                      )}
                    </div>
                  </div>

                  {schemaOpen && (
                    <CodeBlock
                      code={JSON.stringify(schema, null, 2)}
                      language="json"
                      title={`${tool.name} inputSchema`}
                      hasCopyButton
                      width="100%"
                      maxHeight={320}
                      size="sm"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
