import { getOperatorFpoId, listMapRequests } from "@/lib/data/dashboard"
import { StatCard } from "@/components/ui/stat-card"
import { MAP_REQUESTS_LIMIT } from "../config"

// Table only: Leaflet is not installed and no new deps are added for the
// prototype. TODO: add a map once a mapping library is approved.
export default async function MapPage() {
  const fpoId = await getOperatorFpoId()
  const requests = fpoId ? await listMapRequests({ fpoId, limit: MAP_REQUESTS_LIMIT }) : []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink">Requests by village</h1>
        <p className="text-sm text-muted-2">
          Open sale requests by village (most recent first)
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Open requests shown" value={requests.length} />
      </div>

      <div className="overflow-x-auto rounded-card border border-line bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-section">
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
