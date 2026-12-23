import Link from "next/link"
import { getOperatorFpoId, listRequests } from "@/lib/data/dashboard"
import { listCropOptions } from "@/lib/data/crops"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { StatCard } from "@/components/ui/stat-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { REQUESTS_PAGE_SIZE } from "../config"
import { parseRequestFilters, requestsHref } from "./filters"
import { fmt } from "@/lib/i18n"
import { getT } from "@/lib/i18n/server"

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const filters = parseRequestFilters(await searchParams)
  const { lang, t: all } = await getT()
  const t = all.requests
  const yn = all.yesNo
  const isKn = lang === "kn"
  const locale = isKn ? "kn-IN" : "en-IN"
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
  const crops = fpoId ? await listCropOptions() : []
  const filtered = !!(filters.crop || filters.week || filters.status || filters.page > 1)
  const openOnPage = requests.filter((r) => r.status === "open").length
  const pooledOnPage = requests.filter((r) => r.status === "pooled").length

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">{t.title}</h1>
          <p className="text-sm text-muted-2">{t.subtitle}</p>
        </div>
        <form method="GET" className="grid w-full gap-3 sm:grid-cols-2 lg:w-auto lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end">
          <div className="space-y-1">
          <label htmlFor="filter-crop" className="block text-sm font-medium">{t.cropLabel}</label>
          <select
            id="filter-crop"
            name="crop"
            defaultValue={filters.crop ?? ""}
            className="min-h-11 w-full rounded-xl border border-input-line bg-white px-3 text-sm text-ink"
          >
            <option value="">{t.allCrops}</option>
            {crops.map((crop) => <option key={crop.id} value={crop.id}>{isKn ? crop.name_kn : `${crop.name_en} · ${crop.name_kn}`}</option>)}
          </select>
          </div>
          <div className="space-y-1">
          <label htmlFor="filter-week" className="block text-sm font-medium">{t.weekLabel}</label>
          <Input
            id="filter-week"
            name="week"
            type="date"
            defaultValue={filters.week ?? ""}
            className="w-full sm:w-44"
          />
          </div>
          <div className="space-y-1">
          <label htmlFor="filter-status" className="block text-sm font-medium">{t.statusLabel}</label>
          <select
            id="filter-status"
            name="status"
            defaultValue={filters.status ?? ""}
            className="min-h-11 w-full rounded-xl border border-input-line bg-white px-3 text-sm text-ink"
          >
            <option value="">{t.allStatuses}</option>
            <option value="open">{t.statuses.open}</option>
            <option value="pooled">{t.statuses.pooled}</option>
            <option value="closed">{t.statuses.closed}</option>
          </select>
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit">{t.apply}</Button>
            {filtered && <Link href="/requests" className="inline-flex min-h-11 items-center text-sm text-deep underline underline-offset-4">{t.clearFilters}</Link>}
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={t.statOnPage} value={requests.length} />
        <StatCard label={t.statOpen} value={openOnPage} />
        <StatCard label={t.statPooled} value={pooledOnPage} />
      </div>

      <div className="overflow-x-auto rounded-bento border border-line bg-white p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">{t.thFarmer}</TableHead>
              <TableHead>{t.thVillage}</TableHead>
              <TableHead className="text-center">{t.thCrop}</TableHead>
              <TableHead className="text-right">{t.thQty}</TableHead>
              <TableHead className="text-right">{t.thDebt}</TableHead>
              <TableHead className="text-center">{t.thStatus}</TableHead>
              <TableHead className="text-center">{t.thQuality}</TableHead>
              <TableHead className="text-right">{t.thDays}</TableHead>
              <TableHead className="text-center">{t.thPool}</TableHead>
              <TableHead className="text-center">{t.thLoan}</TableHead>
              <TableHead className="text-right">{t.thDate}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-8 text-muted-2">
                  {filtered ? t.noMatches : t.empty}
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
                    <span lang="kn" className="font-kn">{r.crop_name_kn}</span>{isKn ? null : ` (${r.crop_name_en})`}
                  </TableCell>
                  <TableCell className="text-right text-sm font-medium">
                    {r.quantity_qtl}
                  </TableCell>
                  <TableCell className="text-right text-sm">
                    {r.debt_rupees > 0 ? `₹${r.debt_rupees.toLocaleString("en-IN")}` : "—"}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    <Badge tone={r.status === "open" ? "open" : r.status === "pooled" ? "pooled" : "neutral"}>
                      {t.statuses[r.status as keyof typeof t.statuses] ?? r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    {r.quality ? (t.quality[r.quality as keyof typeof t.quality] ?? r.quality) : <span className="text-muted-2">—</span>}
                  </TableCell>
                  <TableCell className="text-right text-sm">
                    {r.days_since_harvest ?? <span className="text-muted-2">—</span>}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    {r.pool_interest === true ? (
                      <span className="text-deep font-medium">{yn.yes}</span>
                    ) : r.pool_interest === false ? (
                      <span className="text-muted-2">{yn.no}</span>
                    ) : (
                      <span className="text-muted-2">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    {r.loan_interest === "yes" ? (
                      <span className="text-deep font-medium">{yn.yes}</span>
                    ) : r.loan_interest === "no" ? (
                      <span className="text-muted-2">{yn.no}</span>
                    ) : (
                      <span className="text-muted-2">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-sm text-muted-2">
                    {new Date(r.created_at).toLocaleDateString(locale)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {(result.page > 1 || result.hasMore) && (
        <nav aria-label={t.pagination} className="flex items-center justify-between text-sm">
          {result.page > 1 ? (
            <Link href={requestsHref(filters, result.page - 1)} className="inline-flex min-h-11 items-center font-medium text-deep underline">
              {t.previous}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-2">{fmt(t.page, { n: result.page })}</span>
          {result.hasMore ? (
            <Link href={requestsHref(filters, result.page + 1)} className="inline-flex min-h-11 items-center font-medium text-deep underline">
              {t.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  )
}
