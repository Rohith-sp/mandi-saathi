import { getOperatorFpoId, listMapRequests } from "@/lib/data/dashboard"
import { StatCard } from "@/components/ui/stat-card"
import { MAP_REQUESTS_LIMIT } from "../config"
import { listMandiPoints, listVillagePoints } from "./data"
import { MapView } from "./map-view"

export default async function MapPage() {
  const fpoId = await getOperatorFpoId()
  const requests = fpoId ? await listMapRequests({ fpoId, limit: MAP_REQUESTS_LIMIT }) : []
  const [villages, mandis] = fpoId
    ? await Promise.all([listVillagePoints(fpoId, MAP_REQUESTS_LIMIT), listMandiPoints()])
    : [[], []]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">Requests by village</h1>
        <p className="text-sm text-muted-2">
          Open sale requests by village (most recent first)
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Open requests shown" value={requests.length} />
      </div>

      {villages.length + mandis.length > 0 ? (
        <div className="space-y-2">
          <MapView villages={villages} mandis={mandis} />
          <p className="text-xs text-muted-2">Green: villages with open requests. Amber: mandis. No farmer details shown.</p>
        </div>
      ) : (
        <div className="rounded-bento bg-soft p-6 text-center text-sm text-muted-2">
          No map locations available yet. The list below still shows open requests.
        </div>
      )}

      <div className="overflow-x-auto rounded-bento border border-line bg-white p-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-soft">
              <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-2">Village</th>
              <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-2">Crop</th>
              <th className="text-right px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-2">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {requests.length === 0 ? (
              <tr>
                <td colSpan={3} className="text-center py-8 text-muted-2">
                  No requests to display.
                </td>
              </tr>
            ) : (
              requests.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 text-ink">{r.village_name}</td>
                  <td className="px-4 py-3 text-ink">
                    <span lang="kn" className="font-kn">{r.crop_name_kn}</span> ({r.crop_name_en})
                  </td>
                  <td className="px-4 py-3 text-right text-ink font-medium">
                    {r.quantity_qtl} qtl
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
