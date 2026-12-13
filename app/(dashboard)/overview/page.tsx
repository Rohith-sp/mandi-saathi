import Link from "next/link"
import { getOperatorFpoId, getOverview, listLatestPrices } from "@/lib/data/dashboard"
import { StatCard } from "@/components/ui/stat-card"

const link = "inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 hover:text-primary-hover"

export default async function OverviewPage() {
  const fpoId = await getOperatorFpoId()
  if (!fpoId) return null
  const [overview, prices] = await Promise.all([getOverview({ fpoId }), listLatestPrices()])
  const latestDate = prices.reduce<string | null>((max, p) => (max === null || p.price_date > max ? p.price_date : max), null)
  const fresh = prices.filter((p) => !p.is_stale).length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Overview</h1>
        <p className="text-sm text-muted-2">Sale week starting {overview.saleWeek}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Open requests this week" value={overview.openThisWeek} tone="deep" />
        <StatCard label="Want to pool this week" value={overview.poolInterestThisWeek} tone="lime" />
        <StatCard label="Pools awaiting confirmation" value={overview.poolsAwaitingConfirm} tone="soft" />
        <StatCard label="Pools confirmed" value={overview.poolsConfirmed} tone="sky" />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-bento border border-line bg-surface p-6">
          <h2 className="m-0 font-heading text-lg font-semibold text-ink">To do</h2>
          <ul className="m-0 mt-3 list-none space-y-1 p-0 text-sm text-muted">
            <li>
              {overview.poolsAwaitingConfirm > 0
                ? `${overview.poolsAwaitingConfirm} pool(s) need a pickup point and time. `
                : "No pools are waiting for you. "}
              <Link href="/pools" className={link}>Pools</Link>
            </li>
            <li>
              {overview.openThisWeek} farmer request(s) are open this week.{" "}
              <Link href="/requests" className={link}>Requests</Link>
            </li>
          </ul>
        </section>
        <section className="rounded-bento border border-line bg-surface p-6">
          <h2 className="m-0 font-heading text-lg font-semibold text-ink">Prices</h2>
          <p className="m-0 mt-3 text-sm text-muted">
            Latest mandi price: <span className="font-medium text-ink">{latestDate ?? "none"}</span>.{" "}
            {fresh} of {prices.length} mandi and crop pairs are fresh enough (7 days or less) to use on calls.
          </p>
          <Link href="/prices" className={link}>Prices</Link>
        </section>
      </div>
    </div>
  )
}
