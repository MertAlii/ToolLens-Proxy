import { useMemo, useState } from "react";
import { FileCode, Folder, FolderOpen, Github, Globe, Plus, Radar, Settings2, Terminal, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Divider,
  IconButton,
  InputGroup,
  InputGroupText,
  Popover,
  Text,
  TextInput,
} from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import { getTipCopy } from "../../lib/tipCopy";
import { pickLocalPath } from "../../lib/windowBridge";
import { InfoTip } from "../ui/InfoTip";
import { MacSquircleIcon, ToggleSwitch, type SquircleTone } from "../ui/Primitives";

export interface HeaderRow {
  key: string;
  value: string;
}

export function detectTargetKind(
  raw: string,
  tr: boolean,
): { kind: string; icon: typeof Globe; tone: SquircleTone; detected: boolean } {
  const s = raw.trim();
  if (!s) return { kind: "Auto", icon: Radar, tone: "slate", detected: false };
  if (/^https?:\/\/(www\.)?github\.com\//i.test(s)) return { kind: "GitHub", icon: Github, tone: "violet", detected: true };
  if (/^https?:\/\//i.test(s)) return { kind: "HTTP/SSE", icon: Globe, tone: "blue", detected: true };
  if (/^(npx|uvx|node|python|python3|docker|go|cargo|deno)\b/i.test(s)) return { kind: "stdio", icon: Terminal, tone: "emerald", detected: true };
  return { kind: tr ? "Klasör" : "Folder", icon: Folder, tone: "amber", detected: true };
}

export function CommandField({
  target,
  onTargetChange,
  onSubmit,
  onScanMyPc,
  scanning,
  honeypot,
  onHoneypotChange,
  research,
  onResearchChange,
  headerRows,
  onHeaderRowsChange,
}: {
  target: string;
  onTargetChange: (v: string) => void;
  onSubmit: () => void;
  onScanMyPc?: () => void;
  scanning: boolean;
  honeypot: boolean;
  onHoneypotChange: (v: boolean) => void;
  research: boolean;
  onResearchChange: (v: boolean) => void;
  headerRows: HeaderRow[];
  onHeaderRowsChange: (rows: HeaderRow[]) => void;
}) {
  const { docker, resolvedLang, t } = useApp();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const tr = resolvedLang === "tr";
  const detected = useMemo(() => detectTargetKind(target, tr), [target, tr]);

  const handlePick = async (mode: "folder" | "file") => {
    if (picking || scanning) return;
    setPicking(true);
    try {
      const chosen = await pickLocalPath(mode);
      if (chosen) onTargetChange(chosen);
    } finally {
      setPicking(false);
    }
  };

  const activeOptsCount =
    (honeypot ? 1 : 0) +
    (research ? 1 : 0) +
    headerRows.filter((r) => r.key.trim() && r.value.trim()).length;

  const optionsPopoverContent = (
    <div className="space-y-3.5" data-testid="scan-options-popover">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 min-w-0">
          <Text type="label" color="primary">
            {t("scan.honeypot")}
          </Text>
          {!docker?.available && (
            <Badge variant="neutral" label="Docker" />
          )}
          <InfoTip {...getTipCopy("honeypot", resolvedLang)} />
        </div>
        <ToggleSwitch checked={honeypot} onChange={onHoneypotChange} label={t("scan.honeypot")} />
      </div>

      <Divider />

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 min-w-0">
          <Text type="label" color="primary">
            {t("scan.research")}
          </Text>
          <InfoTip {...getTipCopy("research", resolvedLang)} />
        </div>
        <ToggleSwitch checked={research} onChange={onResearchChange} label={t("scan.research")} />
      </div>

      <Divider />

      <div className="space-y-2">
        <Text type="label" color="secondary" display="block">
          {t("scan.authHeaders")}
        </Text>
        <div className="space-y-2">
          {headerRows.map((row, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0">
                <TextInput
                  label={tr ? "Başlık adı" : "Header key"}
                  isLabelHidden
                  size="sm"
                  value={row.key}
                  onChange={(val) => {
                    const next = [...headerRows];
                    next[idx] = { ...next[idx], key: val };
                    onHeaderRowsChange(next);
                  }}
                  placeholder="Authorization"
                />
              </div>
              <div className="flex-1 min-w-0">
                <TextInput
                  type="password"
                  label={tr ? "Başlık değeri" : "Header value"}
                  isLabelHidden
                  size="sm"
                  value={row.value}
                  onChange={(val) => {
                    const next = [...headerRows];
                    next[idx] = { ...next[idx], value: val };
                    onHeaderRowsChange(next);
                  }}
                  placeholder="Bearer ..."
                />
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                label={tr ? "Başlığı kaldır" : "Remove header"}
                icon={<Trash2 className="w-3.5 h-3.5" />}
                onClick={() => {
                  const next = headerRows.filter((_, i) => i !== idx);
                  onHeaderRowsChange(next.length ? next : [{ key: "", value: "" }]);
                }}
              />
            </div>
          ))}
        </div>
        <Button
          variant="ghost"
          size="sm"
          label={tr ? "Başlık ekle" : "Add header"}
          icon={<Plus className="w-3.5 h-3.5" />}
          onClick={() => onHeaderRowsChange([...headerRows, { key: "", value: "" }])}
        />
      </div>
    </div>
  );

  return (
    <Card padding={0} className="overflow-visible">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="divide-y divide-[var(--border)]"
      >
        {/* Top Command Input Row */}
        <div className="p-3 sm:p-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex-1 min-w-0">
              <InputGroup
                label={tr ? "Tarama komutu" : "Scan command"}
                isLabelHidden
                size="lg"
                isDisabled={scanning}
              >
                <InputGroupText>
                  <span className="inline-flex items-center gap-1.5 pr-0.5">
                    <MacSquircleIcon icon={detected.icon} tone={detected.tone} size={20} />
                    <span
                      className="text-[12px] font-medium whitespace-nowrap"
                      style={{ color: detected.detected ? "var(--ink-strong)" : "var(--muted)" }}
                    >
                      {detected.kind}
                    </span>
                  </span>
                </InputGroupText>
                <TextInput
                  label={tr ? "Tarama hedefi" : "Scan target"}
                  isLabelHidden
                  size="lg"
                  hasClear
                  value={target}
                  onChange={onTargetChange}
                  onEnter={onSubmit}
                  placeholder={
                    tr
                      ? "GitHub URL, HTTP/SSE uç noktası, stdio komutu veya klasör…"
                      : "GitHub URL, HTTP/SSE endpoint, stdio command, or folder…"
                  }
                />
              </InputGroup>
            </div>

            <span className="shrink-0" data-testid="scan-submit-btn">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                width="100%"
                isLoading={scanning}
                isDisabled={scanning || !target.trim()}
                label={scanning ? t("scan.scanning") : t("scan.cta")}
                icon={!scanning ? <Radar className="w-4 h-4" /> : undefined}
              />
            </span>
          </div>
        </div>

        {/* Integrated Action Footer Bar */}
        <div
          className="px-3 sm:px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 rounded-b-[var(--r-lg)]"
          style={{ background: "var(--surface)" }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span data-testid="scan-pick-folder-btn">
              <Button
                variant="ghost"
                size="sm"
                isDisabled={picking || scanning}
                label={t("scan.pickFolder")}
                icon={<FolderOpen className="w-3.5 h-3.5" />}
                onClick={() => void handlePick("folder")}
              />
            </span>

            <span data-testid="scan-pick-file-btn">
              <Button
                variant="ghost"
                size="sm"
                isDisabled={picking || scanning}
                label={t("scan.pickFile")}
                icon={<FileCode className="w-3.5 h-3.5" />}
                onClick={() => void handlePick("file")}
              />
            </span>

            <Popover
              label={tr ? "Tarama seçenekleri" : "Scan options"}
              isOpen={optionsOpen}
              onOpenChange={setOptionsOpen}
              placement="below"
              alignment="start"
              width={400}
              padding={4}
              content={optionsPopoverContent}
            >
              <span data-testid="scan-options-btn">
                <Button
                  variant={optionsOpen ? "secondary" : "ghost"}
                  size="sm"
                  label={tr ? "Seçenekler" : "Options"}
                  icon={<Settings2 className="w-3.5 h-3.5" />}
                  endContent={
                    activeOptsCount > 0 ? (
                      <Badge variant="info" label={String(activeOptsCount)} />
                    ) : undefined
                  }
                />
              </span>
            </Popover>
          </div>

          {onScanMyPc && (
            <span data-testid="scan-my-pc-cta">
              <Button
                variant="secondary"
                size="sm"
                isDisabled={scanning}
                label={t("overview.scanMyPc")}
                icon={<Radar className="w-3.5 h-3.5" />}
                onClick={onScanMyPc}
              />
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}
