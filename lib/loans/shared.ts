import { z } from "zod"
import { flattenExtractions } from "../bolna/extract"

export const LOAN_STATUSES = [
  "interested",
  "details_collected",
  "documents_sent",
  "sent_to_bank",
  "approved",
  "rejected",
] as const
export type LoanStatus = (typeof LOAN_STATUSES)[number]
export const LAND_TENURES = ["own", "lease", "other"] as const

export interface LoanDetails {
  has_kcc: boolean | null
  bank_name: string | null
  land_tenure: (typeof LAND_TENURES)[number] | null
  store_months: number | null
  overdue_loan: boolean | null
}

const word = (v: unknown) =>
  typeof v === "string" ? v.toLowerCase().replace(/[^a-z_ ]/g, "").trim().replace(/\s+/g, "_") : ""

function yesNo(v: unknown): boolean | null {
  const w = word(v)
  return w === "yes" ? true : w === "no" ? false : null
}

const EXTRACTION_KEYS = ["has_kcc", "bank_name", "land_tenure", "store_months", "overdue_loan"] as const

/** Normalise the loan agent's extractions. Anything unrecognised becomes null. */
export function parseLoanDetails(extracted: unknown): LoanDetails {
  const flat = flattenExtractions(extracted, EXTRACTION_KEYS)
  const tenure = word(flat.land_tenure)
  const months = Number(flat.store_months)
  const bank = typeof flat.bank_name === "string" ? flat.bank_name.trim().slice(0, 100) : ""
  return {
    has_kcc: yesNo(flat.has_kcc),
    bank_name: bank || null,
    land_tenure: (LAND_TENURES as readonly string[]).includes(tenure) ? (tenure as LoanDetails["land_tenure"]) : null,
    store_months: Number.isInteger(months) && months >= 1 && months <= 24 ? months : null,
    overdue_loan: yesNo(flat.overdue_loan),
  }
}

export function hasAnyDetail(d: LoanDetails): boolean {
  return Object.values(d).some((v) => v !== null)
}

/** Operator edit body: any subset of status and the five details, plus notes. */
export const loanPatchSchema = z
  .object({
    status: z.enum(LOAN_STATUSES),
    has_kcc: z.boolean().nullable(),
    bank_name: z.string().trim().max(100).nullable(),
    land_tenure: z.enum(LAND_TENURES).nullable(),
    store_months: z.number().int().min(1).max(24).nullable(),
    overdue_loan: z.boolean().nullable(),
    notes: z.string().trim().max(500).nullable(),
  })
  .partial()
  .strict()
  .refine((b) => Object.keys(b).length > 0)

/** loan_leads is newer than lib/supabase/types.ts (migration 0020), so it is typed loosely here. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const loansTable = (db: unknown): any => (db as { from(t: string): unknown }).from("loan_leads")
