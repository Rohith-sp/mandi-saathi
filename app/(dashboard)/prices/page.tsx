import { listRetailComparison } from "@/lib/data/retail"
import { listLatestPrices, listPriceSwings, type PriceSwing } from "@/lib/data/dashboard"
import { Badge } from "@/components/ui/badge"
import { StatCard } from "@/components/ui/stat-card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { listCurrentForecasts, type ForecastBand } from "./forecast"
import { fmt, type Dict } from "@/lib/i18n"
import { getT } from "@/lib/i18n/server"

type T = Dict["prices"]

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`

/** Plain CSS band: P10-P90 range on a shared scale, P50 tick. No chart lib. */
function BandBar({ price, band, t }: { price: number; band: ForecastBand; t: T }) {
  const lo = price * (1 + band.r10)
  const mid = price * (1 + band.r50)
  const hi = price * (1 + band.r90)
  const min = Math.min(lo, price)
  const span = Math.max(hi, price) - min || 1
  const pct = (v: number) => `${(((v - min) / span) * 100).toFixed(1)}%`
  return (
    <div className="min-w-44">
      <div
        role="img"
        aria-label={fmt(t.bandAria, { lo: inr(lo), hi: inr(hi), mid: inr(mid) })}
        className="relative h-3 rounded-full bg-section"
      >
        <div
          className="absolute inset-y-0 rounded-full bg-primary-tint border border-primary"
          style={{ left: pct(lo), width: `calc(${pct(hi)} - ${pct(lo)})` }}
        />
        <div className="absolute -top-0.5 h-4 w-0.5 bg-primary" style={{ left: pct(mid) }} />
        <div className="absolute -top-0.5 h-4 w-0.5 bg-ink" style={{ left: pct(price) }} title={t.latestPrice} />
      </div>
      <p className="mt-1 text-xs text-muted-2">
        {inr(lo)} / {inr(mid)} / {inr(hi)}
      </p>
    </div>
  )
}

/** 12-month low / median / high, with how many times the low the high was. */
function SwingCell({ swing, t }: { swing: PriceSwing; t: T }) {
  const ratio = swing.lowRsPerQtl > 0 ? swing.highRsPerQtl / swing.lowRsPerQtl : null
  return (
    <div className="min-w-36">
      <p className="text-sm text-ink">
        {inr(swing.lowRsPerQtl)} / {inr(swing.medianRsPerQtl)} / {inr(swing.highRsPerQtl)}
      </p>
      <p className="text-xs text-muted-2">
        {ratio !== null ? fmt(t.swingRatio, { x: ratio.toFixed(1) }) : ""}
        {fmt(t.swingDays, { n: swing.priceDays })}
      </p>
    </div>
  )
}

export default async function PricesPage() {
  const [prices, forecasts, swings, retail] = await Promise.all([
    listLatestPrices(),
    listCurrentForecasts(),
    listPriceSwings(),
    listRetailComparison(),
  ])
  const { lang, t: all } = await getT()
  const t = all.prices
  const isKn = lang === "kn"
  const staleCount = prices.filter((p) => p.is_stale).length
  const withForecast = prices.filter((p) => forecasts.has(`${p.mandi_id}|${p.crop_id}`)).length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">{t.title}</h1>
        <p className="text-sm text-muted-2">{t.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={t.statRows} value={prices.length} />
        <StatCard label={t.statStale} value={staleCount} />
        <StatCard label={t.statForecast} value={withForecast} />
      </div>

      <div className="overflow-x-auto rounded-bento border border-line bg-white p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.thMandi}</TableHead>
              <TableHead>{t.thDistrict}</TableHead>
              <TableHead className="text-center">{t.thCrop}</TableHead>
              <TableHead className="text-right">{t.thPrice}</TableHead>
              <TableHead className="text-center">{t.thDate}</TableHead>
              <TableHead className="text-center">{t.thAge}</TableHead>
              <TableHead>{t.thRange}</TableHead>
              <TableHead>{t.thForecast}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {prices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-2">
                  {t.empty}
                </TableCell>
              </TableRow>
            ) : (
              prices.map((p) => {
                const band = forecasts.get(`${p.mandi_id}|${p.crop_id}`)
                const swing = swings.get(`${p.mandi_id}|${p.crop_id}`)
                return (
                  <TableRow key={`${p.mandi_id}|${p.crop_id}`}>
                    <TableCell className="font-medium text-ink">{p.mandi_name}</TableCell>
                    <TableCell className="text-sm text-muted-2">{p.district}</TableCell>
                    <TableCell className="text-center text-sm">
                      <span lang="kn" className="font-kn">{p.crop_name_kn}</span>{isKn ? null : ` (${p.crop_name_en})`}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {p.modal_price.toLocaleString("en-IN")}
                    </TableCell>
                    <TableCell className="text-center text-sm text-muted-2">{p.price_date}</TableCell>
                    <TableCell className="text-center text-sm">
                      <Badge tone={p.is_stale ? "danger" : p.price_age_days > 2 ? "pooled" : "open"}>
                        {fmt(p.is_stale ? t.ageStale : t.ageFresh, { n: p.price_age_days })}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {swing ? <SwingCell swing={swing} t={t} /> : <span className="text-sm text-muted-2">{t.noHistory}</span>}
                    </TableCell>
                    <TableCell className="text-sm">
                      {band ? <BandBar price={p.modal_price} band={band} t={t} /> : <span className="text-muted-2">{t.noForecast}</span>}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <section className="rounded-bento bg-soft p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">{t.retailTitle}</h2>
        {retail.length === 0 ? (
          <p className="mt-2 text-sm text-muted-2">
            {t.retailEmpty}{" "}
            <code>npm run retail:add -- --store &quot;Store&quot; --crop tomato --price 42 --date YYYY-MM-DD --url https://...</code>
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.thStore}</TableHead>
                  <TableHead>{t.thCrop}</TableHead>
                  <TableHead className="text-right">{t.thRetail}</TableHead>
                  <TableHead className="text-right">{t.thMandiKg}</TableHead>
                  <TableHead className="text-right">{t.thShare}</TableHead>
                  <TableHead>{t.thSource}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {retail.map((r) => (
                  <TableRow key={`${r.store}|${r.cropId}`}>
                    <TableCell className="font-medium text-ink">{r.store}</TableCell>
                    <TableCell className="text-sm">{all.crops[r.cropId as keyof typeof all.crops] ?? r.cropNameEn}</TableCell>
                    <TableCell className="text-right text-sm">
                      {r.retailRsPerKg.toLocaleString("en-IN")}
                      <span className="block text-xs text-muted-2">{r.retailDate}</span>
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {r.mandiModalRsPerQtl === null ? (
                        <span className="text-muted-2">{t.noFreshPrice}</span>
                      ) : (
                        <>
                          {(r.mandiModalRsPerQtl / 100).toFixed(1)}
                          <span className="block text-xs text-muted-2">{fmt(t.medianOf, { n: r.mandiCount })}</span>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {r.farmerSharePct === null ? "n/a" : `${r.farmerSharePct.toFixed(0)}%`}
                    </TableCell>
                    <TableCell className="text-sm">
                      <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                        {t.link}
                      </a>
                      {r.note ? <span className="block text-xs text-muted-2">{r.note}</span> : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-2">
          {t.retailNote}
        </p>
      </section>

      <p className="text-xs text-muted-2">
        {t.footnote}
      </p>
    </div>
  )
}
