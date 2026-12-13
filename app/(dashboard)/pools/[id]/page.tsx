import { getOperatorContext, getPoolWithMembers } from "@/lib/data/dashboard"
import { ConfirmPoolForm } from "./confirm-form"

export default async function PoolDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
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
        <h1 className="text-xl font-bold text-ink">Pool not found</h1>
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
  const detailRow = "flex justify-between gap-3"

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
            Pool #{pool.id.slice(0, 8)}
            {pool.target_mandi_name ? <span className="text-muted-2"> → {pool.target_mandi_name}</span> : null}
            {pool.type === "warehouse" && pool.target_warehouse_name ? (
              <span className="text-muted-2"> → {pool.target_warehouse_name}</span>
            ) : null}
          </h1>
          <p className="text-sm text-muted-2">
            {pool.type === "truck" ? "Shared truck pool" : "Warehouse pool"}
          </p>
        </div>
        <span className={`w-fit rounded-full px-4 py-1.5 text-sm font-medium ${statusTone}`}>{pool.status}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-bento bg-soft p-5">
          <h2 className="font-heading text-base font-semibold text-ink mb-3">Pool details</h2>
          <dl className="space-y-2 text-sm">
            <div className={detailRow}>
              <dt className="text-muted-2">Type</dt>
              <dd className="font-medium">{pool.type}</dd>
            </div>
            <div className={detailRow}>
              <dt className="text-muted-2">Total quantity</dt>
              <dd className="font-medium">{pool.total_qtl} qtl</dd>
            </div>
            <div className={detailRow}>
              <dt className="text-muted-2">Status</dt>
              <dd className="font-medium">{pool.status}</dd>
            </div>
            {pool.type === "warehouse" ? (
              <div className={detailRow}>
                <dt className="text-muted-2">Warehouse (WDRA)</dt>
                <dd className="font-medium">{pool.target_warehouse_name || "—"}</dd>
              </div>
            ) : (
              <div className={detailRow}>
                <dt className="text-muted-2">Target mandi</dt>
                <dd className="font-medium">{pool.target_mandi_name || "—"}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="rounded-bento bg-soft p-5">
          <h2 className="font-heading text-base font-semibold text-ink mb-3">Pickup</h2>
          <dl className="space-y-2 text-sm">
            <div className={detailRow}>
              <dt className="text-muted-2">Date</dt>
              <dd className="font-medium">{pool.pickup_date || "—"}</dd>
            </div>
            <div className={detailRow}>
              <dt className="text-muted-2">Place</dt>
              <dd className="font-medium">{pool.pickup_place || "—"}</dd>
            </div>
            <div className={detailRow}>
              <dt className="text-muted-2">Vehicle</dt>
              <dd className="font-medium">{pool.vehicle_note || "—"}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="rounded-bento border border-line bg-white p-5">
        <h2 className="font-heading text-base font-semibold text-ink mb-2">Members</h2>
        {membersError ? (
          <p role="alert" className="text-sm text-red-700 bg-red-50 p-2 rounded-xl mb-2">
            Could not load members. Refresh to try again.
          </p>
        ) : (
          <p className="text-sm text-muted-2 mb-2">{members.length} member(s)</p>
        )}
        <div className="space-y-1">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-3 py-2 text-sm border-b border-line last:border-0"
            >
              <span className="text-ink">
                {m.farmer_phone_masked} ({m.quantity_qtl} qtl)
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
                  ? "Pending"
                  : m.response === "yes"
                    ? "Yes"
                    : m.response === "no"
                      ? "No"
                      : "No answer"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {pool.status === "proposed" && !readOnly && (
        <div className="rounded-bento bg-sky p-5">
          <h2 className="font-heading text-base font-semibold text-ink mb-4">Confirm Pool</h2>
          <ConfirmPoolForm poolId={pool.id} />
        </div>
      )}
    </div>
  )
}
