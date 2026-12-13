import Link from "next/link"
import { getOperatorFpoId, listPools } from "@/lib/data/dashboard"
import { Badge } from "@/components/ui/badge"
import { StatCard } from "@/components/ui/stat-card"
import { CALC_CONFIG } from "@/lib/calc/config"
import { fmt } from "@/lib/i18n"
import { getT } from "@/lib/i18n/server"

export default async function PoolsPage() {
  const fpoId = await getOperatorFpoId()
  const { t: all } = await getT()
  const t = all.pools
  const statusLabel = (s: string) => (all.status as Record<string, string>)[s] ?? s
  const pools = fpoId ? await listPools({ fpoId }) : []
  const proposed = pools.filter((p) => p.status === "proposed").length
  const confirmed = pools.filter((p) => p.status === "confirmed").length

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">{t.title}</h1>
          <p className="text-sm text-muted-2">
            {t.subtitle}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={t.statPools} value={pools.length} />
        <StatCard label={t.statProposed} value={proposed} />
        <StatCard label={t.statConfirmed} value={confirmed} />
      </div>

      {pools.length === 0 ? (
        <div className="rounded-bento bg-soft p-8 text-center text-sm text-muted-2">
          {t.empty}
        </div>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2">
          {pools.map((p) => {
            const fillPct = Math.min(100, Math.round((p.total_qtl / CALC_CONFIG.TRUCK_CAPACITY_QTL) * 100))
            return (
              <li key={p.id} className="rounded-bento border border-line bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/pools/${p.id}`} className="inline-flex min-h-11 items-center font-heading text-lg font-semibold text-deep underline hover:text-ink">
                    {fmt(t.poolNo, { id: p.id.slice(0, 8) })}
                  </Link>
                  <Badge
                    tone={
                      p.status === "confirmed"
                        ? "open"
                        : p.status === "proposed" || p.status === "confirming"
                          ? "pooled"
                          : "neutral"
                    }
                  >
                    {statusLabel(p.status)}
                  </Badge>
                </div>
                <p className="m-0 text-sm text-muted-2">
                  {p.type === "truck" ? t.truck : t.warehouse} · {fmt(t.members, { n: p.member_count })} · {fmt(t.target, { name: p.target_mandi_name || "—" })}
                </p>
                <div
                  role="img"
                  aria-label={fmt(t.fillAria, { total: p.total_qtl, capacity: CALC_CONFIG.TRUCK_CAPACITY_QTL })}
                  className="mt-4 h-2 rounded-full bg-lime-soft"
                >
                  <div className="h-2 rounded-full bg-deep" style={{ width: `${fillPct}%` }} />
                </div>
                <p className="m-0 mt-2 text-sm font-medium text-ink">
                  {fmt(t.fillText, { total: p.total_qtl })} <span className="font-normal text-muted-2">{fmt(t.fillOf, { capacity: CALC_CONFIG.TRUCK_CAPACITY_QTL })}</span>
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
