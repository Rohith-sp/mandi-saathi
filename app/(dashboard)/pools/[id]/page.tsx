import { getOperatorContext, getPoolWithMembers } from "@/lib/data/dashboard"
import { ConfirmPoolForm } from "./confirm-form"
import { splitPoolTruckCost } from "@/lib/calc/pool-split"
import { fmt } from "@/lib/i18n"
import { getT } from "@/lib/i18n/server"

export default async function PoolDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const { t: all } = await getT()
  const t = all.poolDetail
  const { fpoId, readOnly } = await getOperatorContext()
  const poolData = fpoId
    ? await getPoolWithMembers({
        poolId: id,
        fpoId,
      })
    : null

  if (!poolData) {
    return (
      <div className="py-10 text-center">
        <h1 className="text-xl font-bold text-ink">{t.notFound}</h1>
      </div>
    )
  }

  const { pool, members, membersError } = poolData

  const statusTone =
    pool.status === "confirmed"
      ? "bg-lime text-ink"
      : pool.status === "proposed" || pool.status === "confirming"
        ? "bg-sky text-ink"
        : "bg-soft text-muted"
  const mandiPoint = pool.target_mandi_point
  // Farmers who said no are not on the truck, so they pay nothing.
  const riding = members.filter((m) => m.response !== "no" && m.quantity_qtl > 0)
  const located = riding.filter((m) => m.village_point)
  const split =
    pool.type === "truck" && mandiPoint && located.length > 0 && located.length === riding.length
      ? splitPoolTruckCost(
          located.map((m) => ({
            id: m.id,
            quantityQtl: m.quantity_qtl,
            lat: m.village_point!.lat,
            lng: m.village_point!.lng,
          })),
          mandiPoint
        )
      : null
  const memberById = new Map(members.map((m) => [m.id, m]))
  const detailRow = "flex justify-between gap-3"
  const statusLabel = all.status[pool.status as keyof typeof all.status] ?? pool.status
  const typeLabel = t.types[pool.type as keyof typeof t.types] ?? pool.type

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
            {fmt(all.pools.poolNo, { id: pool.id.slice(0, 8) })}
            {pool.target_mandi_name ? <span className="text-muted-2"> → {pool.target_mandi_name}</span> : null}
            {pool.type === "warehouse" && pool.target_warehouse_name ? (
              <span className="text-muted-2"> → {pool.target_warehouse_name}</span>
            ) : null}
          </h1>
          <p className="text-sm text-muted-2">
            {pool.type === "truck" ? t.truckPool : t.warehousePool}
          </p>
        </div>
        <span className={`w-fit rounded-full px-4 py-1.5 text-sm font-medium ${statusTone}`}>{statusLabel}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-bento bg-soft p-5">
          <h2 className="font-heading text-base font-semibold text-ink mb-3">{t.details}</h2>
          <dl className="space-y-2 text-sm">
            <div className={detailRow}>
              <dt className="text-muted-2">{t.type}</dt>
              <dd className="font-medium">{typeLabel}</dd>
            </div>
            <div className={detailRow}>
              <dt className="text-muted-2">{t.totalQty}</dt>
              <dd className="font-medium">{pool.total_qtl} {all.common.qtl}</dd>
            </div>
            <div className={detailRow}>
              <dt className="text-muted-2">{t.status}</dt>
              <dd className="font-medium">{statusLabel}</dd>
            </div>
            {pool.type === "warehouse" ? (
              <div className={detailRow}>
                <dt className="text-muted-2">{t.warehouse}</dt>
                <dd className="font-medium">{pool.target_warehouse_name || "—"}</dd>
              </div>
            ) : (
              <div className={detailRow}>
                <dt className="text-muted-2">{t.targetMandi}</dt>
                <dd className="font-medium">{pool.target_mandi_name || "—"}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="rounded-bento bg-soft p-5">
          <h2 className="font-heading text-base font-semibold text-ink mb-3">{t.pickup}</h2>
          <dl className="space-y-2 text-sm">
            <div className={detailRow}>
              <dt className="text-muted-2">{t.date}</dt>
              <dd className="font-medium">{pool.pickup_date || "—"}</dd>
            </div>
            <div className={detailRow}>
              <dt className="text-muted-2">{t.place}</dt>
              <dd className="font-medium">{pool.pickup_place || "—"}</dd>
            </div>
            <div className={detailRow}>
              <dt className="text-muted-2">{t.vehicle}</dt>
              <dd className="font-medium">{pool.vehicle_note || "—"}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="rounded-bento border border-line bg-white p-5">
        <h2 className="font-heading text-base font-semibold text-ink mb-2">{t.members}</h2>
        {membersError ? (
          <p role="alert" className="text-sm text-red-700 bg-red-50 p-2 rounded-xl mb-2">
            {t.membersError}
          </p>
        ) : (
          <p className="text-sm text-muted-2 mb-2">{fmt(t.memberCount, { n: members.length })}</p>
        )}
        <div className="space-y-1">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-3 py-2 text-sm border-b border-line last:border-0"
            >
              <span className="text-ink">
                {m.farmer_phone_masked} ({m.quantity_qtl} {all.common.qtl})
              </span>
              <span
                className={`text-xs font-medium ${
                  m.response === "yes"
                    ? "text-deep"
                    : m.response === "no"
                      ? "text-red-700"
                      : "text-muted-2"
                }`}
              >
                {m.response === "pending"
                  ? t.responses.pending
                  : m.response === "yes"
                    ? t.responses.yes
                    : m.response === "no"
                      ? t.responses.no
                      : t.responses.none}
              </span>
            </div>
          ))}
        </div>
      </div>

      {split && split.shares.length > 0 && (
        <div className="rounded-bento border border-line bg-white p-5">
          <h2 className="font-heading text-base font-semibold text-ink mb-2">{t.split.title}</h2>
          <p className="text-sm text-muted-2 mb-3">{t.split.note}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-2 border-b border-line">
                  <th className="py-2 pr-3 font-medium">{t.split.farmer}</th>
                  <th className="py-2 pr-3 font-medium text-right">{t.split.qtl}</th>
                  <th className="py-2 pr-3 font-medium text-right">{t.split.share}</th>
                  <th className="py-2 pr-3 font-medium text-right">{t.split.pickup}</th>
                  <th className="py-2 font-medium text-right">{t.split.total}</th>
                </tr>
              </thead>
              <tbody>
                {split.shares.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0">
                    <td className="py-2 pr-3 text-ink">{memberById.get(s.id)?.farmer_phone_masked}</td>
                    <td className="py-2 pr-3 text-right">{s.quantityQtl}</td>
                    <td className="py-2 pr-3 text-right">₹{s.mainShareRs}</td>
                    <td className="py-2 pr-3 text-right">
                      ₹{s.pickupRs} <span className="text-xs text-muted-2">({s.pickupKm} km)</span>
                    </td>
                    <td className="py-2 text-right font-medium">
                      ₹{s.totalRs} <span className="text-xs text-muted-2">(₹{s.perQtlRs}/{all.common.qtl})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pool.status === "proposed" && !readOnly && (
        <div className="rounded-bento bg-sky p-5">
          <h2 className="font-heading text-base font-semibold text-ink mb-4">{t.confirmTitle}</h2>
          <ConfirmPoolForm poolId={pool.id} t={all.confirm} />
        </div>
      )}
    </div>
  )
}
