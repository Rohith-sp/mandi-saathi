import { ANALYTICS_SOURCE, getAnalytics, getPriceGap, type ArrivalsPoint, type SeasonCell, type SpreadPoint } from "@/lib/data/analytics"

import { CROPS } from "@/lib/calc/config"
import { fmt, type Dict } from "@/lib/i18n"
import { getT } from "@/lib/i18n/server"

type T = Dict["analytics"]
type Label = (cropId: string) => string
// Only crops the engine supports today (tur is retired); others stay out of the charts.
const isActive = (cropId: string) => CROPS[cropId]?.active === true
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`

function Source({ from, to, extra, t }: { from: string | null; to: string | null; extra?: string; t: T }) {
  return (
    <p className="mt-3 text-xs text-muted-2">
      {fmt(t.source, { source: ANALYTICS_SOURCE })} {from && to ? fmt(t.dataRange, { from, to }) : t.noRange}
      {extra ? ` ${extra}` : ""}
    </p>
  )
}

/** Index 100 = the crop's own average. Green above, blue below; strength grows with distance. */
function cellColor(index: number): string {
  const delta = Math.max(-40, Math.min(40, index - 100)) / 40
  return delta >= 0 ? `rgba(20,83,45,${(0.12 + 0.88 * delta).toFixed(2)})` : `rgba(143,168,242,${(0.15 + 0.85 * -delta).toFixed(2)})`
}

function Heatmap({ cells, t, label }: { cells: SeasonCell[]; t: T; label: Label }) {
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
                  {fmt(t.lowHigh, { lo: cheap.isoWeek, loIdx: cheap.priceIndex, hi: dear.isoWeek, hiIdx: dear.priceIndex })}
                </span>
              ) : null}
            </p>
            <div className="flex gap-px" role="img" aria-label={fmt(t.heatAria, { crop: label(crop) })}>
              {Array.from({ length: 53 }, (_, i) => i + 1).map((w) => {
                const c = byWeek.get(w)
                return (
                  <div
                    key={w}
                    title={c ? fmt(t.cellTitle, { w, idx: c.priceIndex, avg: inr(c.avgModalRsPerQtl), years: c.years }) : fmt(t.cellEmpty, { w })}
                    className="h-7 min-w-[5px] flex-1 rounded-[2px] bg-soft"
                    style={c ? { backgroundColor: cellColor(c.priceIndex) } : undefined}
                  />
                )
              })}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted-2">
              {[1, 14, 27, 40, 53].map((n) => (
                <span key={n}>{fmt(t.week, { n })}</span>
              ))}
            </div>
          </div>
        )
      })}
      <p className="text-xs text-muted-2">
        {t.heatNote}
      </p>
    </div>
  )
}

function SpreadChart({ points, crop, t, label }: { points: SpreadPoint[]; crop: string; t: T; label: Label }) {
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
          {fmt(t.spreadLatest, { pct: last.avgSpreadPct, rs: inr(last.avgSpreadRsPerQtl), peak: max })}
        </span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-24 w-full" role="img" aria-label={fmt(t.spreadAria, { crop: label(crop), from: points[0].month.slice(0, 7), to: last.month.slice(0, 7) })}>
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
function ArrivalsScatter({ crop, points, t, label }: { crop: string; points: ArrivalsPoint[]; t: T; label: Label }) {
  const W = 320
  const H = 120
  const xMax = Math.max(...points.map((p) => p.arrivalsTonnes), 1)
  const yMax = Math.max(...points.map((p) => p.avgModalRsPerQtl), 1)
  return (
    <div>
      <p className="text-sm font-medium text-ink">
        {label(crop)} <span className="font-normal text-ink/70">{fmt(t.arrLegend, { n: points.length })}</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-32 w-full" role="img" aria-label={fmt(t.arrAria, { crop: label(crop) })}>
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
  const [raw, gap, { t: all }] = await Promise.all([getAnalytics(), getPriceGap(), getT()])
  const t = all.analytics
  const label: Label = (id) => all.crops[id as keyof typeof all.crops] ?? id
  const a = {
    ...raw,
    seasonality: raw.seasonality.filter((c) => isActive(c.cropId)),
    spread: raw.spread.filter((p) => isActive(p.cropId)),
    volatility: raw.volatility.filter((v) => isActive(v.cropId)),
    arrivals: raw.arrivals.filter((p) => isActive(p.cropId)),
  }
  const spreadCrops = [...new Set(a.spread.map((s) => s.cropId))].sort()
  const maxCv = Math.max(...a.volatility.map((v) => v.cvPct), 1)
  const arrivalCrops = [...new Set(a.arrivals.map((p) => p.cropId))].sort()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">{t.title}</h1>
        <p className="text-sm text-muted-2">{t.subtitle}</p>
      </div>

      <section className="rounded-bento bg-soft p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">{t.seasonTitle}</h2>
        {a.seasonality.length === 0 ? (
          <p className="mt-3 text-sm text-muted-2">{t.noHistory}</p>
        ) : (
          <div className="mt-4">
            <Heatmap cells={a.seasonality} t={t} label={label} />
          </div>
        )}
        <Source from={a.firstDate} to={a.lastDate} t={t} />
      </section>

      <section className="rounded-bento bg-sky p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">{t.spreadTitle}</h2>
        <p className="text-sm text-ink/70">{t.spreadSub}</p>
        {spreadCrops.length === 0 ? (
          <p className="mt-3 text-sm text-muted-2">{t.spreadEmpty}</p>
        ) : (
          <div className="mt-4 space-y-5">
            {spreadCrops.map((c) => (
              <SpreadChart key={c} crop={c} points={a.spread.filter((s) => s.cropId === c)} t={t} label={label} />
            ))}
          </div>
        )}
        <Source from={a.spread[0]?.month ?? null} to={a.spread.at(-1)?.month ?? null} extra={t.spreadExtra} t={t} />
      </section>

      <section className="rounded-bento border border-line bg-white p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">{t.volTitle}</h2>
        <p className="text-sm text-muted-2">{t.volSub}</p>
        {a.volatility.length === 0 ? (
          <p className="mt-3 text-sm text-muted-2">{t.volEmpty}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {a.volatility.map((v) => (
              <li key={`${v.mandiName}|${v.cropId}`}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate text-ink">
                    {v.mandiName} · {label(v.cropId)}
                  </span>
                  <span className="shrink-0 text-muted-2">
                    {fmt(t.volRow, { cv: v.cvPct, mean: inr(v.meanRsPerQtl), days: v.priceDays })}
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-soft">
                  <div className="h-2 rounded-full bg-deep" style={{ width: `${Math.max(2, (v.cvPct / maxCv) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
        <Source from={a.volatilityRange?.from ?? null} to={a.volatilityRange?.to ?? null} t={t} />
      </section>

      <section className="rounded-bento bg-lime p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">{t.arrTitle}</h2>
        {a.arrivals.length === 0 ? (
          <p className="mt-3 text-sm text-ink/80">
            {t.arrEmpty}
          </p>
        ) : (
          <div className="mt-3 space-y-4">
            {arrivalCrops.map((c) => (
              <ArrivalsScatter key={c} crop={c} points={a.arrivals.filter((p) => p.cropId === c)} t={t} label={label} />
            ))}
          </div>
        )}
        <Source from={a.arrivals[0]?.month ?? null} to={a.arrivals.at(-1)?.month ?? null} t={t} />
      </section>

      <section className="rounded-bento border border-line bg-white p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">{t.gapTitle}</h2>
        <p className="text-sm text-muted-2">
          {fmt(t.gapSub, { crop: label(gap.cropId), qtl: gap.qtl, district: gap.district, since: gap.since })}
        </p>
        {gap.rows.length === 0 ? (
          <p className="mt-3 text-sm text-muted-2">{t.gapEmpty}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wider text-muted-2">
                  <th className="py-2 pr-3">{t.gapMandi}</th>
                  <th className="py-2 pr-3 text-right">{t.gapDays}</th>
                  <th className="py-2 pr-3 text-right">{t.gapMore}</th>
                  <th className="py-2 pr-3 text-right">{fmt(t.gapOver, { thr: gap.thresholdRsPerQtl })}</th>
                  <th className="py-2 pr-3 text-right">{fmt(t.gapMedian, { qtl: gap.qtl })}</th>
                  <th className="py-2">{t.gapBest}</th>
                </tr>
              </thead>
              <tbody>
                {gap.rows.map((r) => (
                  <tr key={r.mandiId} className="border-t border-line">
                    <td className="py-2 pr-3 text-ink">{r.mandiName}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.days}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.farBetterPct}%</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.gainOver.pct}%</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{inr(r.medianGainRs)}</td>
                    <td className="py-2 text-ink">{r.mostOftenBest ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-2">{t.gapNote}</p>
        <Source from={gap.since} to={raw.lastDate} t={t} />
      </section>
    </div>
  )
}
