import { ANALYTICS_SOURCE, getAnalytics, type ArrivalsPoint, type SeasonCell, type SpreadPoint } from "@/lib/data/analytics"

const CROP_LABEL: Record<string, string> = { tomato: "Tomato", ragi: "Ragi", tur: "Tur", mango: "Mango" }
const label = (id: string) => CROP_LABEL[id] ?? id
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`

function Source({ from, to, extra }: { from: string | null; to: string | null; extra?: string }) {
  return (
    <p className="mt-3 text-xs text-muted-2">
      Source: {ANALYTICS_SOURCE}, via data.gov.in. {from && to ? `Data from ${from} to ${to}.` : "No data in range."}
      {extra ? ` ${extra}` : ""}
    </p>
  )
}

/** Index 100 = the crop's own average. Green above, blue below; strength grows with distance. */
function cellColor(index: number): string {
  const delta = Math.max(-40, Math.min(40, index - 100)) / 40
  return delta >= 0 ? `rgba(20,83,45,${(0.12 + 0.88 * delta).toFixed(2)})` : `rgba(143,168,242,${(0.15 + 0.85 * -delta).toFixed(2)})`
}

function Heatmap({ cells }: { cells: SeasonCell[] }) {
  const crops = [...new Set(cells.map((c) => c.cropId))].sort()
  return (
    <div className="space-y-4">
      {crops.map((crop) => {
        const byWeek = new Map(cells.filter((c) => c.cropId === crop).map((c) => [c.isoWeek, c]))
        const known = [...byWeek.values()].filter((c) => c.years >= 2)
        const cheap = [...known].sort((a, b) => a.priceIndex - b.priceIndex)[0]
        const dear = [...known].sort((a, b) => b.priceIndex - a.priceIndex)[0]
        return (
          <div key={crop}>
            <p className="mb-1 text-sm font-medium text-ink">
              {label(crop)}
              {cheap && dear ? (
                <span className="ml-2 font-normal text-muted-2">
                  lowest around week {cheap.isoWeek} (index {cheap.priceIndex}), highest around week {dear.isoWeek} (index {dear.priceIndex})
                </span>
              ) : null}
            </p>
            <div className="flex gap-px" role="img" aria-label={`${label(crop)} price index by ISO week, 1 to 53`}>
              {Array.from({ length: 53 }, (_, i) => i + 1).map((w) => {
                const c = byWeek.get(w)
                return (
                  <div
                    key={w}
                    title={c ? `Week ${w}: index ${c.priceIndex}, avg ${inr(c.avgModalRsPerQtl)}/qtl, ${c.years} yr` : `Week ${w}: no data`}
                    className="h-7 min-w-[5px] flex-1 rounded-[2px] bg-soft"
                    style={c ? { backgroundColor: cellColor(c.priceIndex) } : undefined}
                  />
                )
              })}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted-2">
              <span>wk 1</span>
              <span>wk 14</span>
              <span>wk 27</span>
              <span>wk 40</span>
              <span>wk 53</span>
            </div>
          </div>
        )
      })}
      <p className="text-xs text-muted-2">
        Each cell is one ISO week, averaged over every mandi and year we hold. Index 100 is that crop&apos;s own average:
        green is above it, blue below. Hover or tap a cell for the rupee value.
      </p>
    </div>
  )
}

function SpreadChart({ points, crop }: { points: SpreadPoint[]; crop: string }) {
  if (points.length < 3) return null
  const W = 320
  const H = 90
  const max = Math.max(...points.map((p) => p.avgSpreadPct), 1)
  const t0 = Date.parse(points[0].month)
  const t1 = Date.parse(points[points.length - 1].month)
  const x = (m: string) => ((Date.parse(m) - t0) / Math.max(t1 - t0, 1)) * (W - 4) + 2
  const y = (v: number) => H - 4 - (v / max) * (H - 10)
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.month).toFixed(1)},${y(p.avgSpreadPct).toFixed(1)}`).join(" ")
  const last = points[points.length - 1]
  return (
    <div>
      <p className="text-sm font-medium text-ink">
        {label(crop)}
        <span className="ml-2 font-normal text-muted-2">
          latest month {last.avgSpreadPct}% of price ({inr(last.avgSpreadRsPerQtl)}/qtl), peak {max}%
        </span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-24 w-full" role="img" aria-label={`${label(crop)} monthly spread between mandis, ${points[0].month.slice(0, 7)} to ${last.month.slice(0, 7)}`}>
        <line x1="0" x2={W} y1={H - 4} y2={H - 4} stroke="#d4d9cf" />
        <path d={d} fill="none" stroke="#14532D" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <div className="flex justify-between text-[10px] text-muted-2">
        <span>{points[0].month.slice(0, 7)}</span>
        <span>{last.month.slice(0, 7)}</span>
      </div>
    </div>
  )
}

/** One dot per month: arrivals (x, tonnes) against average modal price (y). */
function ArrivalsScatter({ crop, points }: { crop: string; points: ArrivalsPoint[] }) {
  const W = 320
  const H = 120
  const xMax = Math.max(...points.map((p) => p.arrivalsTonnes), 1)
  const yMax = Math.max(...points.map((p) => p.avgModalRsPerQtl), 1)
  return (
    <div>
      <p className="text-sm font-medium text-ink">
        {label(crop)} <span className="font-normal text-ink/70">{points.length} months. Right = more arrivals, up = higher price.</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-32 w-full" role="img" aria-label={`${label(crop)} monthly arrivals against price`}>
        <rect x="0" y="0" width={W} height={H} fill="none" stroke="#14532D" strokeOpacity="0.25" />
        {points.map((p) => (
          <circle key={p.month} cx={4 + (p.arrivalsTonnes / xMax) * (W - 8)} cy={H - 4 - (p.avgModalRsPerQtl / yMax) * (H - 8)} r="3" fill="#14532D" fillOpacity="0.7">
            <title>{`${p.month.slice(0, 7)}: ${p.arrivalsTonnes} t, ${inr(p.avgModalRsPerQtl)}/qtl`}</title>
          </circle>
        ))}
      </svg>
    </div>
  )
}

export default async function AnalyticsPage() {
  const a = await getAnalytics()
  const spreadCrops = [...new Set(a.spread.map((s) => s.cropId))].sort()
  const maxCv = Math.max(...a.volatility.map((v) => v.cvPct), 1)
  const arrivalCrops = [...new Set(a.arrivals.map((p) => p.cropId))].sort()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">Price analytics</h1>
        <p className="text-sm text-muted-2">
          Seasonality, spread between mandis and volatility, computed in the database from the mandi price history.
        </p>
      </div>

      <section className="rounded-bento bg-soft p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">Seasonality by week</h2>
        {a.seasonality.length === 0 ? (
          <p className="mt-3 text-sm text-muted-2">No price history yet.</p>
        ) : (
          <div className="mt-4">
            <Heatmap cells={a.seasonality} />
          </div>
        )}
        <Source from={a.firstDate} to={a.lastDate} />
      </section>

      <section className="rounded-bento bg-sky p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">Spread between mandis</h2>
        <p className="text-sm text-ink/70">Gap between the highest and lowest modal price on the same day, averaged per month.</p>
        {spreadCrops.length === 0 ? (
          <p className="mt-3 text-sm text-muted-2">Not enough days with two or more mandis reporting.</p>
        ) : (
          <div className="mt-4 space-y-5">
            {spreadCrops.map((c) => (
              <SpreadChart key={c} crop={c} points={a.spread.filter((s) => s.cropId === c)} />
            ))}
          </div>
        )}
        <Source from={a.spread[0]?.month ?? null} to={a.spread.at(-1)?.month ?? null} extra="Days with at least two mandis only." />
      </section>

      <section className="rounded-bento border border-line bg-white p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">Volatility, last 12 months</h2>
        <p className="text-sm text-muted-2">Standard deviation of the daily modal price as a share of its mean (coefficient of variation).</p>
        {a.volatility.length === 0 ? (
          <p className="mt-3 text-sm text-muted-2">No mandi has two price days in the last 12 months.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {a.volatility.map((v) => (
              <li key={`${v.mandiName}|${v.cropId}`}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate text-ink">
                    {v.mandiName} · {label(v.cropId)}
                  </span>
                  <span className="shrink-0 text-muted-2">
                    {v.cvPct}% · mean {inr(v.meanRsPerQtl)} · {v.priceDays} d
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-soft">
                  <div className="h-2 rounded-full bg-deep" style={{ width: `${Math.max(2, (v.cvPct / maxCv) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <Source from={a.volatilityRange?.from ?? null} to={a.volatilityRange?.to ?? null} />
      </section>

      <section className="rounded-bento bg-lime p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">Arrivals against price</h2>
        {a.arrivals.length === 0 ? (
          <p className="mt-3 text-sm text-ink/80">
            No arrivals data loaded. The data.gov.in daily and history feeds carry prices only, with no arrivals field, so
            this chart stays empty until an AGMARKNET export that includes arrivals is loaded (npm run backfill reads an
            optional <code>arrivals</code> column).
          </p>
        ) : (
          <div className="mt-3 space-y-4">
            {arrivalCrops.map((c) => (
              <ArrivalsScatter key={c} crop={c} points={a.arrivals.filter((p) => p.cropId === c)} />
            ))}
          </div>
        )}
        <Source from={a.arrivals[0]?.month ?? null} to={a.arrivals.at(-1)?.month ?? null} />
      </section>
    </div>
  )
}
