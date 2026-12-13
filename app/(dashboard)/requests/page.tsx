import Link from "next/link"
import { getOperatorFpoId, listRequests } from "@/lib/data/dashboard"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { StatCard } from "@/components/ui/stat-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { REQUESTS_PAGE_SIZE } from "../config"
import { parseRequestFilters, requestsHref } from "./filters"

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const filters = parseRequestFilters(await searchParams)
  const fpoId = await getOperatorFpoId()
  const result = fpoId
    ? await listRequests({
        fpoId,
        crop: filters.crop,
        week: filters.week,
        status: filters.status,
        page: filters.page,
        pageSize: REQUESTS_PAGE_SIZE,
      })
    : { rows: [], page: 1, hasMore: false }
  const requests = result.rows
  const openOnPage = requests.filter((r) => r.status === "open").length
  const pooledOnPage = requests.filter((r) => r.status === "pooled").length

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">Sale Requests</h1>
          <p className="text-sm text-muted-2">
            Farmer sale requests from your FPO
          </p>
        </div>
        <form method="GET" className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <label htmlFor="filter-crop" className="sr-only">Crop</label>
          <Input
            id="filter-crop"
            name="crop"
            defaultValue={filters.crop ?? ""}
            placeholder="Crop id (e.g. ragi)..."
            className="w-full sm:w-44"
          />
          <label htmlFor="filter-week" className="sr-only">Sale week (Monday)</label>
          <Input
            id="filter-week"
            name="week"
            type="date"
            defaultValue={filters.week ?? ""}
            className="w-full sm:w-44"
          />
          <label htmlFor="filter-status" className="sr-only">Status</label>
          <select
            id="filter-status"
            name="status"
            defaultValue={filters.status ?? ""}
            className="min-h-11 rounded-xl border border-input-line bg-white px-3 text-sm text-ink"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="pooled">Pooled</option>
            <option value="closed">Closed</option>
          </select>
          <Button type="submit">Apply</Button>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Requests on this page" value={requests.length} />
        <StatCard label="Open on this page" value={openOnPage} />
        <StatCard label="Pooled on this page" value={pooledOnPage} />
      </div>

      <div className="overflow-x-auto rounded-bento border border-line bg-white p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Farmer</TableHead>
              <TableHead>Village</TableHead>
              <TableHead className="text-center">Crop</TableHead>
              <TableHead className="text-right">Qty (qtl)</TableHead>
              <TableHead className="text-right">Debt</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="text-center">Quality</TableHead>
              <TableHead className="text-right">Days since harvest</TableHead>
              <TableHead className="text-center">Pool</TableHead>
              <TableHead className="text-center">Loan info</TableHead>
              <TableHead className="text-right">Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-8 text-muted-2">
                  No sale requests found. Requests appear here after farmers call in.
                </TableCell>
              </TableRow>
            ) : (
              requests.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium text-ink">
                    {r.farmer_phone_masked}
                  </TableCell>
                  <TableCell>{r.village_name || "—"}</TableCell>
                  <TableCell className="text-center text-sm">
                    <span lang="kn" className="font-kn">{r.crop_name_kn}</span> ({r.crop_name_en})
                  </TableCell>
                  <TableCell className="text-right text-sm font-medium">
                    {r.quantity_qtl}
                  </TableCell>
                  <TableCell className="text-right text-sm">
                    {r.debt_rupees > 0 ? `₹${r.debt_rupees.toLocaleString("en-IN")}` : "—"}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    <Badge tone={r.status === "open" ? "open" : r.status === "pooled" ? "pooled" : "neutral"}>
                      {r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center text-sm capitalize">
                    {r.quality ?? <span className="text-muted-2">—</span>}
                  </TableCell>
                  <TableCell className="text-right text-sm">
                    {r.days_since_harvest ?? <span className="text-muted-2">—</span>}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    {r.pool_interest === true ? (
                      <span className="text-deep font-medium">Yes</span>
                    ) : r.pool_interest === false ? (
                      <span className="text-muted-2">No</span>
                    ) : (
                      <span className="text-muted-2">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    {r.loan_interest === "yes" ? (
                      <span className="text-deep font-medium">Yes</span>
                    ) : r.loan_interest === "no" ? (
                      <span className="text-muted-2">No</span>
                    ) : (
                      <span className="text-muted-2">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-sm text-muted-2">
                    {new Date(r.created_at).toLocaleDateString("en-IN")}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {(result.page > 1 || result.hasMore) && (
        <nav aria-label="Pagination" className="flex items-center justify-between text-sm">
          {result.page > 1 ? (
            <Link href={requestsHref(filters, result.page - 1)} className="inline-flex min-h-11 items-center font-medium text-deep underline">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-2">Page {result.page}</span>
          {result.hasMore ? (
            <Link href={requestsHref(filters, result.page + 1)} className="inline-flex min-h-11 items-center font-medium text-deep underline">
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  )
}
