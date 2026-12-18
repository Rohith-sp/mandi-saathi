import { getOperatorContext } from "@/lib/data/dashboard"
import { listLoans } from "@/lib/data/loans"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatCard } from "@/components/ui/stat-card"
import { getT } from "@/lib/i18n/server"
import { LoanRow } from "./loan-row"

export default async function LoansPage() {
  const { fpoId, readOnly } = await getOperatorContext()
  const { lang, t: all } = await getT()
  const t = all.loans
  if (!fpoId) return null
  const loans = await listLoans({ fpoId })
  const collected = loans.filter((l) => l.status !== "interested").length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl sm:text-4xl font-semibold tracking-tight text-ink">{t.title}</h1>
        <p className="text-sm text-muted-2">{t.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={t.statLeads} value={loans.length} />
        <StatCard label={t.statCollected} value={collected} />
        <StatCard label={t.statAwaiting} value={loans.length - collected} />
      </div>

      <div className="overflow-x-auto rounded-bento border border-line bg-white p-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">{t.thFarmer}</TableHead>
              <TableHead>{t.thVillage}</TableHead>
              <TableHead className="text-center">{t.thCrop}</TableHead>
              <TableHead className="text-right">{t.thQty}</TableHead>
              <TableHead className="text-right">{t.thLoan}</TableHead>
              <TableHead>{t.thWarehouse}</TableHead>
              <TableHead>{t.thStatus}</TableHead>
              <TableHead>{t.thDetails}</TableHead>
              <TableHead>{t.thActions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loans.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="py-8 text-center text-muted-2">{t.empty}</TableCell>
              </TableRow>
            ) : (
              loans.map((loan) => <LoanRow key={loan.id} loan={loan} readOnly={readOnly} isKn={lang === "kn"} t={t} />)
            )}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-2">{t.estimateNote}</p>
    </div>
  )
}
