import { listRetailComparison } from "@/lib/data/retail"
import { listLatestPrices, listPriceSwings, type PriceSwing } from "@/lib/data/dashboard"
import { Badge } from "@/components/ui/badge"
import { StatCard } from "@/components/ui/stat-card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { listCurrentForecasts, type ForecastBand } from "./forecast"

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`

/** Plain CSS band: P10-P90 range on a shared scale, P50 tick. No chart lib. */
function BandBar({ price, band }: { price: number; band: ForecastBand }) {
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
        aria-label={`4-week forecast range ${inr(lo)} to ${inr(hi)}, middle ${inr(mid)}`}
        className="relative h-3 rounded-full bg-section"
      >
        <div
          className="absolute inset-y-0 rounded-full bg-primary-tint border border-primary"
          style={{ left: pct(lo), width: `calc(${pct(hi)} - ${pct(lo)})` }}
        />
        <div className="absolute -top-0.5 h-4 w-0.5 bg-primary" style={{ left: pct(mid) }} />
        <div className="absolute -top-0.5 h-4 w-0.5 bg-ink" style={{ left: pct(price) }} title="Latest price" />
      </div>
      <p className="mt-1 text-xs text-muted-2">
        {inr(lo)} / {inr(mid)} / {inr(hi)}
      </p>
    </div>
  )
}

/** 12-month low / median / high, with how many times the low the high was. */
function SwingCell({ swing }: { swing: PriceSwing }) {
  const ratio = swing.lowRsPerQtl > 0 ? swing.highRsPerQtl / swing.lowRsPerQtl : null
  return (
    <div className="min-w-36">
      <p className="text-sm text-ink">
        {inr(swing.lowRsPerQtl)} / {inr(swing.medianRsPerQtl)} / {inr(swing.highRsPerQtl)}
      </p>
      <p className="text-xs text-muted-2">
        {ratio !== null ? `high is ${ratio.toFixed(1)}× low · ` : ""}
        {swing.priceDays} days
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
  const staleCount = prices.filter((p) => p.is_stale).length
  const withForecast = prices.filter((p) => forecasts.has(`${p.mandi_id}|${p.crop_id}`)).length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">Mandi Prices</h1>
        <p className="text-sm text-muted-2">Latest modal price per crop per mandi, with 4-week forecast range</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Price rows" value={prices.length} />
        <StatCard label="Stale (over 7 days)" value={staleCount} />
        <StatCard label="With forecast" value={withForecast} />
      </div>

      <div className="overflow-x-auto rounded-bento border border-line bg-white p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mandi</TableHead>
              <TableHead>District</TableHead>
              <TableHead className="text-center">Crop</TableHead>
              <TableHead className="text-right">Price (₹/qtl)</TableHead>
              <TableHead className="text-center">Date</TableHead>
              <TableHead className="text-center">Age</TableHead>
              <TableHead>12-month low / median / high</TableHead>
              <TableHead>Forecast P10 / P50 / P90</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {prices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-2">
                  No price data available.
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
                      <span lang="kn" className="font-kn">{p.crop_name_kn}</span> ({p.crop_name_en})
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {p.modal_price.toLocaleString("en-IN")}
                    </TableCell>
                    <TableCell className="text-center text-sm text-muted-2">{p.price_date}</TableCell>
                    <TableCell className="text-center text-sm">
                      <Badge tone={p.is_stale ? "danger" : p.price_age_days > 2 ? "pooled" : "open"}>
                        {p.price_age_days} day(s) {p.is_stale ? "stale" : "fresh"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {swing ? <SwingCell swing={swing} /> : <span className="text-sm text-muted-2">No history</span>}
                    </TableCell>
                    <TableCell className="text-sm">
                      {band ? <BandBar price={p.modal_price} band={band} /> : <span className="text-muted-2">No forecast</span>}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <section className="rounded-bento bg-soft p-5 sm:p-6">
        <h2 className="font-heading text-xl font-semibold text-ink">Retail price against mandi price</h2>
        {retail.length === 0 ? (
          <p className="mt-2 text-sm text-muted-2">
            No retail prices entered yet. Add one from a price a store publishes online, with its source link:{" "}
            <code>npm run retail:add -- --store &quot;Store&quot; --crop tomato --price 42 --date YYYY-MM-DD --url https://...</code>
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Store</TableHead>
                  <TableHead>Crop</TableHead>
                  <TableHead className="text-right">Retail (₹/kg)</TableHead>
                  <TableHead className="text-right">Mandi modal (₹/kg)</TableHead>
                  <TableHead className="text-right">Mandi share of retail</TableHead>
                  <TableHead>Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {retail.map((r) => (
                  <TableRow key={`${r.store}|${r.cropId}`}>
                    <TableCell className="font-medium text-ink">{r.store}</TableCell>
                    <TableCell className="text-sm">{r.cropNameEn}</TableCell>
                    <TableCell className="text-right text-sm">
                      {r.retailRsPerKg.toLocaleString("en-IN")}
                      <span className="block text-xs text-muted-2">{r.retailDate}</span>
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {r.mandiModalRsPerQtl === null ? (
                        <span className="text-muted-2">no fresh price</span>
                      ) : (
                        <>
                          {(r.mandiModalRsPerQtl / 100).toFixed(1)}
                          <span className="block text-xs text-muted-2">median of {r.mandiCount} mandis</span>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {r.farmerSharePct === null ? "n/a" : `${r.farmerSharePct.toFixed(0)}%`}
                    </TableCell>
                    <TableCell className="text-sm">
                      <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                        link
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
          Retail prices are entered by hand from the store&apos;s published price, each with its date and link. The share
          divides the mandi modal price by the retail price; it is a rough guide, not what a farmer is paid at the farm gate.
        </p>
      </section>

      <p className="text-xs text-muted-2">
        12-month range: lowest, median and highest daily modal price over the last 365 days. Bar: shaded range is P10 to P90, green tick is P50, dark tick is the latest price. Forecasts are ranges, not
        promises. Prices older than 7 days are excluded from advice calculations; older than 2 days carry a caveat on calls.
      </p>
    </div>
  )
}
