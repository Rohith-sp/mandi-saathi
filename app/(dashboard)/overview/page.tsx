import Link from "next/link"
import { getOperatorContext, getOverview, listLatestPrices } from "@/lib/data/dashboard"
import { getRequestClient } from "@/lib/supabase/server"
import { getDistrictForecasts, listRegions } from "@/lib/weather/alert"
import { WeatherCard } from "./weather-card"
import { StatCard } from "@/components/ui/stat-card"
import { fmt } from "@/lib/i18n"
import { Rich } from "@/lib/i18n/rich"
import { getT } from "@/lib/i18n/server"

const link = "inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 hover:text-primary-hover"

export default async function OverviewPage() {
  const { fpoId, readOnly } = await getOperatorContext()
  const { lang, t: all } = await getT()
  const t = all.overview
  if (!fpoId) return null
  const supabase = await getRequestClient()
  const [overview, prices, regions] = await Promise.all([
    getOverview({ fpoId }),
    listLatestPrices(),
    listRegions(supabase, fpoId),
  ])
  const forecasts = await getDistrictForecasts(supabase, regions.map((r) => r.district), new Date())
  const latestDate = prices.reduce<string | null>((max, p) => (max === null || p.price_date > max ? p.price_date : max), null)
  const fresh = prices.filter((p) => !p.is_stale).length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{t.title}</h1>
        <p className="text-sm text-muted-2">{fmt(t.saleWeek, { date: overview.saleWeek })}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t.openRequests} value={overview.openThisWeek} tone="deep" />
        <StatCard label={t.wantPool} value={overview.poolInterestThisWeek} tone="lime" />
        <StatCard label={t.awaiting} value={overview.poolsAwaitingConfirm} tone="soft" />
        <StatCard label={t.confirmed} value={overview.poolsConfirmed} tone="sky" />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-bento border border-line bg-surface p-6">
          <h2 className="m-0 font-heading text-lg font-semibold text-ink">{t.todo}</h2>
          <ul className="m-0 mt-3 list-none space-y-1 p-0 text-sm text-muted">
            <li>
              {overview.poolsAwaitingConfirm > 0
                ? fmt(t.poolsNeed, { n: overview.poolsAwaitingConfirm })
                : t.noPools}
              <Link href="/pools" className={link}>{all.nav.pools}</Link>
            </li>
            <li>
              {fmt(t.openThisWeek, { n: overview.openThisWeek })}{" "}
              <Link href="/requests" className={link}>{all.nav.requests}</Link>
            </li>
          </ul>
        </section>
        <section className="rounded-bento border border-line bg-surface p-6">
          <h2 className="m-0 font-heading text-lg font-semibold text-ink">{t.pricesTitle}</h2>
          <p className="m-0 mt-3 text-sm text-muted">
            <Rich text={fmt(t.latest, { date: latestDate ?? t.none })} boldClassName="font-medium text-ink" />{" "}
            {fmt(t.fresh, { fresh, total: prices.length })}
          </p>
          <Link href="/prices" className={link}>{all.nav.prices}</Link>
        </section>
      </div>

      <WeatherCard regions={regions} forecasts={forecasts} lang={lang} readOnly={readOnly} t={all.weather} />
    </div>
  )
}
