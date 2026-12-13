import type { LegendRow } from "@/lib/legend";

/** How to read the cloth: every visual feature next to the number that made it. */
export function Legend({ rows }: { rows: LegendRow[] }) {
  return (
    <section aria-labelledby="legend-title">
      <h2 id="legend-title" className="h3">How to read the cloth</h2>
      <dl className="grid" style={{ margin: "14px 0 0", gap: 14 }}>
        {rows.map((r) => (
          <div key={r.feature} className="c4">
            <dt style={{ fontWeight: 700 }}>{r.feature}: {r.looks}</dt>
            <dd style={{ margin: "2px 0 0" }}>
              <span className="sr-only">because </span>{r.because}
              <span className="hint" style={{ display: "block", marginTop: 2 }}>{r.rule}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
