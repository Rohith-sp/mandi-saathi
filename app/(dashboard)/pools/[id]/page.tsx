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

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">
            Pool #{pool.id.slice(0, 8)}
          </h1>
          <p className="text-sm text-muted-2">
            {pool.type === "truck" ? "Shared truck pool" : "Warehouse pool"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
        <div className="rounded-card border border-line bg-white p-5">
          <h2 className="font-heading text-sm font-semibold text-ink mb-2">Pool details</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-2">Type</dt>
              <dd className="font-medium">{pool.type}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-2">Total quantity</dt>
              <dd className="font-medium">{pool.total_qtl} qtl</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-2">Status</dt>
              <dd className="font-medium">{pool.status}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-2">Target mandi</dt>
              <dd className="font-medium">{pool.target_mandi_name || "—"}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-card border border-line bg-white p-5">
          <h2 className="font-heading text-sm font-semibold text-ink mb-2">Pickup</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-2">Date</dt>
              <dd className="font-medium">{pool.pickup_date || "—"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-2">Place</dt>
              <dd className="font-medium">{pool.pickup_place || "—"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-2">Vehicle</dt>
              <dd className="font-medium">{pool.vehicle_note || "—"}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-card border border-line bg-white p-5">
          <h2 className="font-heading text-sm font-semibold text-ink mb-2">Members</h2>
          {membersError ? (
            <p role="alert" className="text-sm text-red-700 bg-red-50 p-2 rounded mb-2">
              Could not load members. Refresh to try again.
            </p>
          ) : (
            <p className="text-sm text-muted-2 mb-2">{members.length} member(s)</p>
          )}
          <div className="space-y-1">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between py-1 text-sm border-b border-line last:border-0"
              >
                <span className="text-ink">
                  {m.farmer_phone_masked} ({m.quantity_qtl} qtl)
                </span>
                <span
                  className={`text-xs font-medium ${
                    m.response === "yes"
                      ? "text-primary"
                      : m.response === "no"
                        ? "text-red-600"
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
      </div>

      {pool.status === "proposed" && !readOnly && (
        <div className="rounded-card border border-line bg-white p-5">
          <h2 className="font-heading text-sm font-semibold text-ink mb-4">Confirm Pool</h2>
          <ConfirmPoolForm poolId={pool.id} />
        </div>
      )}
    </div>
  )
}
