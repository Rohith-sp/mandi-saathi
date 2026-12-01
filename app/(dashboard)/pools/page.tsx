import Link from "next/link"
import { getOperatorFpoId, listPools } from "@/lib/data/dashboard"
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

export default async function PoolsPage() {
  const fpoId = await getOperatorFpoId()
  const pools = fpoId ? await listPools({ fpoId }) : []
  const proposed = pools.filter((p) => p.status === "proposed").length
  const confirmed = pools.filter((p) => p.status === "confirmed").length

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">Pools</h1>
          <p className="text-sm text-muted-2">
            Proposed and confirmed shared truck / warehouse pools
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Pools" value={pools.length} />
        <StatCard label="Proposed" value={proposed} />
        <StatCard label="Confirmed" value={confirmed} />
      </div>

      <div className="overflow-x-auto rounded-card border border-line bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pool</TableHead>
              <TableHead className="text-center">Type</TableHead>
              <TableHead className="text-right">Qty (qtl)</TableHead>
              <TableHead className="text-center">Members</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="text-right">Target</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pools.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-2">
                  No pools found. Proposed pools appear here once nearby requests match.
                </TableCell>
              </TableRow>
            ) : (
              pools.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium text-ink">
                    <Link href={`/pools/${p.id}`} className="inline-flex min-h-11 items-center text-primary underline hover:text-primary-hover">
                      Pool #{p.id.slice(0, 8)}
                    </Link>
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    <Badge tone="neutral">{p.type === "truck" ? "Truck" : "Warehouse"}</Badge>
                  </TableCell>
                  <TableCell className="text-right text-sm font-medium">
                    {p.total_qtl}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    {p.member_count}
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    <Badge
                      tone={
                        p.status === "confirmed"
                          ? "open"
                          : p.status === "proposed" || p.status === "confirming"
                            ? "pooled"
                            : "neutral"
                      }
                    >
                      {p.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-sm text-muted-2">
                    {p.target_mandi_name || "—"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
