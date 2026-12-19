import { useState } from "react";
import { Check, ShieldAlert, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { HitlApproval } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { StatusPill } from "../ui/Primitives";

export function HitlApprovalBanner({
  approvals,
  onDecide,
}: {
  approvals: HitlApproval[];
  onDecide: (approvalId: string, decision: "allow" | "deny") => Promise<void>;
}) {
  const { resolvedLang } = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

  if (approvals.length === 0) return null;

  const handle = async (id: string, decision: "allow" | "deny") => {
    setBusyId(id);
    try {
      await onDecide(id, decision);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SpotlightCard
      className="p-4 space-y-3"
      style={{
        borderRadius: 12,
        border: "1px solid var(--caution)",
        background: "var(--caution-bg)",
      }}
      data-testid="hitl-approval-banner"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: "var(--caution)" }} />
          <span className="text-[13.5px] font-medium text-[var(--ink-strong)]">
            {tr ? "HITL Onay Bekleyen Çağrılar" : "Pending HITL Approvals"} ({approvals.length})
          </span>
        </div>
        <StatusPill tone="caution" label={tr ? "Anlık Onay" : "Live Approval"} />
      </div>

      <div className="space-y-2">
        {approvals.map((item) => (
          <div
            key={item.id}
            className="p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 border border-[var(--border)] bg-[var(--card)]"
            data-testid={`hitl-row-${item.id}`}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12.5px] font-semibold text-[var(--fg)]">
                  {item.server_name} · {item.tool_name}
                </span>
                {item.rule_ids.map((r) => (
                  <StatusPill key={r} tone="critical" label={r} />
                ))}
              </div>
              <div className="text-[12px] text-[var(--muted)]">{item.reason}</div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => void handle(item.id, "allow")}
                className="btn-primary !h-7 !px-3 text-[12px]"
                data-testid={`hitl-allow-${item.id}`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{tr ? "İzin Ver" : "Allow"}</span>
              </button>
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => void handle(item.id, "deny")}
                className="btn-danger !h-7 !px-3 text-[12px]"
                data-testid={`hitl-deny-${item.id}`}
              >
                <X className="w-3.5 h-3.5" />
                <span>{tr ? "Reddet" : "Deny"}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </SpotlightCard>
  );
}
