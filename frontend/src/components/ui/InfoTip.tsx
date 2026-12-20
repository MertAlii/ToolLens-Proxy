import { InfoTip as AstryxInfoTip } from "@astryxdesign/core";

export interface InfoTipProps {
  title?: string;
  bullets?: string[];
  text?: string;
  label?: string;
}

export function InfoTip({ title, bullets, text, label }: InfoTipProps) {
  const resolvedBullets =
    bullets && bullets.length > 0
      ? bullets
      : text && text.includes("\n")
        ? text
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
  const plainText = !resolvedBullets ? text : undefined;
  const aria = label || title || resolvedBullets?.[0] || plainText || "Info";

  const content =
    !title && !resolvedBullets ? (
      plainText || aria
    ) : (
      <div className="space-y-1 max-w-[280px]">
        {title && <div className="font-semibold text-[12.5px]">{title}</div>}
        {resolvedBullets && (
          <ul className="m-0 pl-4 space-y-0.5 list-disc opacity-90">
            {resolvedBullets.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        )}
        {plainText && <div className="opacity-90">{plainText}</div>}
      </div>
    );

  return <AstryxInfoTip content={content} label={aria} size="sm" />;
}
