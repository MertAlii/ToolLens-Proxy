import { useState } from "react";
import { Check, ShieldAlert, X } from "lucide-react";
import { Banner, Button, Code, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { HitlApproval } from "../../lib/types";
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
    <div data-testid="hitl-approval-banner">
      <Banner
        status="warning"
        collapsible={false}
        icon={<ShieldAlert className="w-4 h-4" />}
        title={`${tr ? "HITL Onay Bekleyen Çağrılar" : "Pending HITL Approvals"} (${approvals.length})`}
        description={
          tr
            ? "Aşağıdaki yüksek riskli araç çağrıları siz karar verene kadar bekletiliyor."
            : "The following high-risk tool calls are paused until you allow or deny them."
        }
        endContent={<StatusPill tone="caution" label={tr ? "Anlık Onay" : "Live Approval"} />}
      >
        <div className="space-y-2">
          {approvals.map((item) => {
            const busy = busyId === item.id;
            return (
              <div
                key={item.id}
                className="p-3 rounded-[var(--r-md)] flex flex-wrap items-center justify-between gap-3 border border-[var(--border)]"
                style={{ background: "var(--card)" }}
                data-testid={`hitl-row-${item.id}`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Code className="text-[12.5px] font-semibold">
                      {item.server_name} · {item.tool_name}
                    </Code>
                    {item.rule_ids.map((r) => (
                      <StatusPill key={r} tone="critical" label={r} />
                    ))}
                  </div>
                  <Text type="supporting" color="secondary" as="p" className="m-0 break-words">
                    {item.reason}
                  </Text>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Check className="w-3.5 h-3.5" />}
                    label={tr ? "İzin Ver" : "Allow"}
                    isLoading={busy}
                    onClick={() => void handle(item.id, "allow")}
                    data-testid={`hitl-allow-${item.id}`}
                  />
                  <Button
                    size="sm"
                    variant="destructive"
                    icon={<X className="w-3.5 h-3.5" />}
                    label={tr ? "Reddet" : "Deny"}
                    isLoading={busy}
                    onClick={() => void handle(item.id, "deny")}
                    data-testid={`hitl-deny-${item.id}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Banner>
    </div>
  );
}
