import { getOperatorFpoId, listMapRequests } from "@/lib/data/dashboard"
import { MAP_REQUESTS_LIMIT } from "../config"

// Table only: Leaflet is not installed and no new deps are added for the
// prototype. TODO: add a map once a mapping library is approved.
export default async function MapPage() {
  const fpoId = await getOperatorFpoId()
  const requests = fpoId ? await listMapRequests({ fpoId, limit: MAP_REQUESTS_LIMIT }) : []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Requests by village</h1>
        <p className="text-sm text-gray-600">
          Open sale requests by village (most recent first)
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-slate-50">
              <th className="text-left px-4 py-2 text-gray-500 font-medium">Village</th>
              <th className="text-left px-4 py-2 text-gray-500 font-medium">Crop</th>
              <th className="text-right px-4 py-2 text-gray-500 font-medium">Qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {requests.length === 0 ? (
              <tr>
                <td colSpan={3} className="text-center py-8 text-gray-500">
                  No requests to display.
                </td>
              </tr>
            ) : (
              requests.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 text-slate-900">{r.village_name}</td>
                  <td className="px-4 py-3 text-slate-900">
                    {r.crop_name_kn} ({r.crop_name_en})
                  </td>
                  <td className="px-4 py-3 text-right text-slate-900 font-medium">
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
