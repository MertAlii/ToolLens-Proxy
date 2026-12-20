import { Card, Text } from "@astryxdesign/core";

export interface KpiItem {
  label: string;
  value: string | number;
  sub?: string;
}

export function KpiStrip({ items }: { items: KpiItem[] }) {
  const cols = Math.max(1, Math.min(4, items.length));
  return (
    <Card padding={0} className="tl-kpi-strip overflow-hidden">
      <div
        className="grid"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item, idx) => (
          <div
            key={item.label}
            className="tl-kpi-cell px-4 py-3.5 min-w-0 flex flex-col gap-1"
            data-idx={idx}
          >
            <Text type="supporting" color="secondary" className="truncate">
              {item.label}
            </Text>
            <span
              className="tl-readout-num"
              style={{ fontSize: "var(--text-readout)", lineHeight: 1.1, color: "var(--ink-strong)" }}
            >
              {item.value}
            </span>
            {item.sub && (
              <Text type="supporting" color="secondary" className="truncate">
                {item.sub}
              </Text>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
