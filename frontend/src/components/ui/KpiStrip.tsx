export interface KpiItem {
  label: string;
  value: string | number;
  sub?: string;
}

export function KpiStrip({ items }: { items: KpiItem[] }) {
  const cols = Math.max(1, Math.min(4, items.length));
  return (
    <section
      className="tl-panel tl-kpi-strip grid overflow-hidden"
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
          <span
            className="truncate"
            style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}
          >
            {item.label}
          </span>
          <span
            className="tl-readout-num"
            style={{ fontSize: "var(--text-readout)", lineHeight: 1.1, color: "var(--fg)" }}
          >
            {item.value}
          </span>
          {item.sub && (
            <span
              className="truncate"
              style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}
            >
              {item.sub}
            </span>
          )}
        </div>
      ))}
    </section>
  );
}
