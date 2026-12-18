import "server-only"

import { getRequestClient } from "@/lib/supabase/server"
import { maskPhone } from "./mask"
import { loansTable, type LoanDetails, type LoanStatus } from "@/lib/loans/shared"

export interface DashboardLoan extends LoanDetails {
  id: string
  status: LoanStatus
  crop_name_en: string
  crop_name_kn: string
  quantity_qtl: number
  village_name: string
  farmer_phone_masked: string
  estimated_loan_rs: number | null
  warehouse_name: string | null
  called: boolean
  notes: string | null
  created_at: string
}

type One<T> = T | T[] | null | undefined
const one = <T,>(x: One<T>): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null))

/** Loan leads of an FPO, newest first (RLS applies: operator session). */
export async function listLoans({ fpoId, limit = 200 }: { fpoId: string; limit?: number }): Promise<DashboardLoan[]> {
  const supabase = await getRequestClient()
  const { data, error } = await loansTable(supabase)
    .select(
      `id, status, has_kcc, bank_name, land_tenure, store_months, overdue_loan, estimated_loan_rs,
       warehouse_name, details_call_id, notes, created_at,
       sale_requests (quantity_qtl, crops (name_en, name_kn), farmers (phone, villages (name)))`,
    )
    .eq("fpo_id", fpoId)
    .order("created_at", { ascending: false })
    .limit(limit)
  if (error) throw error

  return ((data ?? []) as Record<string, unknown>[]).map((row) => {
    const sr = one(row.sale_requests as One<Record<string, unknown>>)
    const crop = one(sr?.crops as One<{ name_en?: string; name_kn?: string }>)
    const farmer = one(sr?.farmers as One<{ phone?: string | null; villages?: One<{ name?: string }> }>)
    return {
      id: String(row.id),
      status: row.status as LoanStatus,
      crop_name_en: crop?.name_en ?? "",
      crop_name_kn: crop?.name_kn ?? "",
      quantity_qtl: Number(sr?.quantity_qtl ?? 0),
      village_name: one(farmer?.villages)?.name ?? "",
      farmer_phone_masked: maskPhone(farmer?.phone),
      has_kcc: (row.has_kcc as boolean | null) ?? null,
      bank_name: (row.bank_name as string | null) ?? null,
      land_tenure: (row.land_tenure as DashboardLoan["land_tenure"]) ?? null,
      store_months: (row.store_months as number | null) ?? null,
      overdue_loan: (row.overdue_loan as boolean | null) ?? null,
      estimated_loan_rs: (row.estimated_loan_rs as number | null) ?? null,
      warehouse_name: (row.warehouse_name as string | null) ?? null,
      called: Boolean(row.details_call_id),
      notes: (row.notes as string | null) ?? null,
      created_at: String(row.created_at),
    }
  })
}
