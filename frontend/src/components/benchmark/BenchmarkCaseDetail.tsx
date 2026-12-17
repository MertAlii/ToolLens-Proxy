import { ExternalLink } from "lucide-react";
import type { EnrichedCaseRecord } from "./BenchmarkCasesTable";

export function BenchmarkCaseDetail({
  item,
  description,
  tr,
}: {
  item: EnrichedCaseRecord;
  description: string;
  tr: boolean;
}) {
  return (
    <tr style={{ borderBottom: "1px solid var(--border)" }}>
      <td colSpan={6} className="px-4 pb-3.5 pt-0">
        <div
          className="p-3.5 space-y-2.5 ml-4"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
        >
          <p
            className="m-0 leading-relaxed"
            style={{ fontSize: "var(--text-meta)", color: "var(--fg)" }}
          >
            {description}
          </p>

          <div
            className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-num"
            style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
          >
            <span>
              {tr ? "Beklenen:" : "Expected:"}{" "}
              <strong style={{ color: "var(--fg)", fontWeight: 600 }}>
                {item.expected_vulnerable
                  ? tr ? "Zafiyetli" : "Vulnerable"
                  : tr ? "Güvenli" : "Safe"}
              </strong>
            </span>
            <span>
              {tr ? "Dil:" : "Language:"} {item.language}
            </span>
            {typeof item.files_scanned === "number" && (
              <span>
                {tr ? "Dosya:" : "Files:"} {item.files_scanned}
              </span>
            )}
            {typeof item.tools_inspected === "number" && (
              <span>
                {tr ? "Araç:" : "Tools:"} {item.tools_inspected}
              </span>
            )}
            <span>
              {tr ? "Süre:" : "Time:"} {Math.round(item.duration_ms)} ms
            </span>
            {item.commit_sha && (
              <span className="mono-num">SHA: {item.commit_sha.slice(0, 7)}</span>
            )}
          </div>

          {item.rule_ids.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {item.rule_ids.map((rid) => (
                <span
                  key={rid}
                  className="mono-num px-2 py-0.5"
                  style={{
                    borderRadius: "var(--r-xs)",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    fontSize: "var(--text-caption)",
                    color: "var(--fg)",
                  }}
                >
                  {rid}
                </span>
              ))}
            </div>
          )}

          {item.source_url && (
            <div className="pt-0.5">
              <a
                href={item.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary !h-7 !px-2.5 inline-flex items-center gap-1.5"
                style={{ fontSize: "var(--text-caption)" }}
              >
                <ExternalLink className="w-3 h-3" />
                {tr ? "GitHub kaynak kodunu incele" : "Inspect source on GitHub"}
              </a>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}
