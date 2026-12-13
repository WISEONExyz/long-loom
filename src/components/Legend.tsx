import type { LegendRow } from "@/lib/legend";

/** How to read the cloth: every visual feature next to the number that made it. */
export function Legend({ rows }: { rows: LegendRow[] }) {
  return (
    <section aria-labelledby="legend-title" className="flex flex-col gap-3">
      <h2 id="legend-title" className="font-serif text-xl">How to read this cloth</h2>
      <dl className="divide-y divide-line rounded-lg border border-line">
        {rows.map((r) => (
          <div key={r.feature} className="grid gap-1 px-4 py-3 sm:grid-cols-[8rem_1fr] sm:gap-4">
            <dt className="font-semibold">{r.feature}</dt>
            <dd className="flex flex-col gap-1">
              <span>
                {r.looks} <span className="text-gold" aria-hidden="true">←</span>
                <span className="sr-only"> because: </span> {r.because}
              </span>
              <span className="text-sm text-dim">{r.rule}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
