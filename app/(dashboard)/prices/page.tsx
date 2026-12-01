import { listLatestPrices } from "@/lib/data/dashboard"
import { Badge } from "@/components/ui/badge"
import { StatCard } from "@/components/ui/stat-card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export default async function PricesPage() {
  const prices = await listLatestPrices()
  const staleCount = prices.filter((p) => p.is_stale).length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-ink">Mandi Prices</h1>
        <p className="text-sm text-muted-2">
          Latest modal prices per crop per mandi
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Price rows" value={prices.length} />
        <StatCard label="Stale (over 7 days)" value={staleCount} />
      </div>

      <div className="overflow-x-auto rounded-card border border-line bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mandi</TableHead>
              <TableHead>District</TableHead>
              <TableHead className="text-center">Crop</TableHead>
              <TableHead className="text-right">Price (₹/qtl)</TableHead>
              <TableHead className="text-center">Date</TableHead>
              <TableHead className="text-center">Age</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {prices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-2">
                  No price data available.
                </TableCell>
              </TableRow>
            ) : (
              prices.map((p) => (
                <TableRow key={`${p.mandi_name}|${p.crop_id}`}>
                  <TableCell className="font-medium text-ink">
                    {p.mandi_name}
                  </TableCell>
                  <TableCell className="text-sm text-muted-2">
                    {p.district}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    <span lang="kn" className="font-kn">{p.crop_name_kn}</span> ({p.crop_name_en})
                  </TableCell>
                  <TableCell className="text-right text-sm font-medium">
                    {p.modal_price.toLocaleString("en-IN")}
                  </TableCell>
                  <TableCell className="text-center text-sm text-muted-2">
                    {p.price_date}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    <Badge tone={p.is_stale ? "danger" : p.price_age_days > 2 ? "pooled" : "open"}>
                      {p.price_age_days} day(s){" "}
                      {p.is_stale ? "stale" : "fresh"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <p className="text-xs text-muted-2">
        Prices older than 7 days are excluded from advice calculations.
        Prices older than 2 days show a staleness caveat on voice calls.
      </p>
    </div>
  )
}
