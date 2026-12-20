import { ExternalLink } from "lucide-react";
import { Badge, Button, Dialog, DialogHeader, Divider, Text } from "@astryxdesign/core";
import type { EnrichedCaseRecord } from "./BenchmarkCasesTable";
import { StatusPill, type StatusTone } from "../ui/Primitives";

function outcomeTone(outcome: string): StatusTone {
  if (outcome === "TP" || outcome === "TN") return "safe";
  if (outcome === "FN") return "caution";
  return "critical";
}

function verdictTone(verdict: string): StatusTone {
  if (verdict === "safe") return "safe";
  if (verdict === "caution") return "caution";
  if (verdict === "high_risk") return "high";
  if (verdict === "critical_risk") return "critical";
  return "neutral";
}

export function BenchmarkCaseDetail({
  item,
  description,
  tr,
  open,
  onClose,
}: {
  item: EnrichedCaseRecord;
  description: string;
  tr: boolean;
  open?: boolean;
  onClose?: () => void;
}) {
  const title = item.label && item.label !== item.case_id ? item.label : item.case_id;

  const body = (
    <div className="space-y-4">
      <Text type="body" color="primary" as="p" className="m-0 leading-relaxed">
        {description}
      </Text>

      <div className="flex flex-wrap items-center gap-2">
        <StatusPill
          tone={outcomeTone(item.outcome)}
          label={`${tr ? "Sonuç" : "Outcome"}: ${item.outcome}`}
        />
        <StatusPill
          tone={verdictTone(item.verdict)}
          label={
            item.score === null
              ? item.verdict
              : `${item.verdict} · ${item.score.toFixed(1)}/100`
          }
        />
        <Badge
          variant={item.expected_vulnerable ? "warning" : "success"}
          label={
            item.expected_vulnerable
              ? tr ? "Beklenen: Zafiyetli" : "Expected: Vulnerable"
              : tr ? "Beklenen: Güvenli" : "Expected: Safe"
          }
        />
      </div>

      <Divider />

      <dl
        className="grid grid-cols-2 sm:grid-cols-3 gap-3 m-0 text-xs tabular-num"
        style={{ color: "var(--muted)" }}
      >
        <div>
          <dt className="font-medium">{tr ? "Vaka Kimliği" : "Case ID"}</dt>
          <dd className="m-0 mt-0.5 font-mono" style={{ color: "var(--fg)" }}>
            {item.case_id}
          </dd>
        </div>
        <div>
          <dt className="font-medium">{tr ? "Dil" : "Language"}</dt>
          <dd className="m-0 mt-0.5 font-mono" style={{ color: "var(--fg)" }}>
            {item.language}
          </dd>
        </div>
        <div>
          <dt className="font-medium">{tr ? "Tarama Süresi" : "Duration"}</dt>
          <dd className="m-0 mt-0.5 font-mono" style={{ color: "var(--fg)" }}>
            {Math.round(item.duration_ms)} ms
          </dd>
        </div>
        {typeof item.files_scanned === "number" && (
          <div>
            <dt className="font-medium">{tr ? "Taranan Dosya" : "Files Scanned"}</dt>
            <dd className="m-0 mt-0.5 font-mono" style={{ color: "var(--fg)" }}>
              {item.files_scanned}
            </dd>
          </div>
        )}
        {typeof item.tools_inspected === "number" && (
          <div>
            <dt className="font-medium">{tr ? "İncelenen Araç" : "Tools Inspected"}</dt>
            <dd className="m-0 mt-0.5 font-mono" style={{ color: "var(--fg)" }}>
              {item.tools_inspected}
            </dd>
          </div>
        )}
        {item.commit_sha && (
          <div>
            <dt className="font-medium">Commit SHA</dt>
            <dd className="m-0 mt-0.5 font-mono" style={{ color: "var(--fg)" }}>
              {item.commit_sha.slice(0, 7)}
            </dd>
          </div>
        )}
      </dl>

      {item.rule_ids.length > 0 && (
        <div className="space-y-1.5">
          <Text type="supporting" weight="medium" color="secondary" display="block">
            {tr ? "Tetiklenen Kurallar" : "Matched Rules"} ({item.rule_ids.length})
          </Text>
          <div className="flex flex-wrap gap-1.5">
            {item.rule_ids.map((rid) => (
              <Badge key={rid} variant="neutral" label={rid} />
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if (typeof open === "boolean" && onClose) {
    return (
      <Dialog
        isOpen={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        width="min(580px, 94vw)"
        maxHeight="82dvh"
        padding={0}
        purpose="info"
      >
        <div className="flex flex-col max-h-[82dvh]">
          <div className="px-5 pt-5 pb-4 shrink-0 border-b border-[var(--border)]">
            <DialogHeader
              title={title}
              subtitle={item.dataset_id}
              onOpenChange={(next) => {
                if (!next) onClose();
              }}
            />
          </div>
          <div className="flex-1 overflow-y-auto mac-scroll p-5">{body}</div>
          <Divider />
          <div className="px-5 py-3 flex items-center justify-between gap-2">
            {item.source_url ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<ExternalLink className="w-3.5 h-3.5" />}
                label={tr ? "GitHub kaynak kodu" : "Inspect on GitHub"}
                href={item.source_url}
                target="_blank"
                rel="noopener noreferrer"
              />
            ) : (
              <span />
            )}
            <Button variant="primary" size="sm" label={tr ? "Kapat" : "Close"} onClick={onClose} />
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
      <td colSpan={6} className="p-4">
        {body}
        {item.source_url && (
          <div className="pt-3">
            <Button
              variant="secondary"
              size="sm"
              icon={<ExternalLink className="w-3.5 h-3.5" />}
              label={tr ? "GitHub kaynak kodunu incele" : "Inspect source on GitHub"}
              href={item.source_url}
              target="_blank"
              rel="noopener noreferrer"
            />
          </div>
        )}
      </td>
    </tr>
  );
}
