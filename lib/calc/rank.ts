// Ranking and output assembly per CALC_SPEC.md §5.
// Pure: same inputs always produce the same output. Inputs are not mutated.

import {
  roundRs,
  type SellLocalOutput,
  type SellFarAloneOutput,
  type SellFarPooledOutput,
  type StoreLoanOutput,
} from "./options"
import type { OptionId } from "./options"

export interface DebtNote {
  gapPerQtls: number // whole rupees per quintal
  bestOptionId: OptionId
  loanCoversDebt?: boolean
}

export type AnyOption = SellLocalOutput | SellFarAloneOutput | SellFarPooledOutput | StoreLoanOutput

export interface RankedOutput {
  /**
   * All computed options, sorted by net (P50 for store_loan) descending.
   * `spoken` is the final flag: true only for options in the spoken list.
   */
  all: AnyOption[]
  /** Spoken options, best first, at most 3. sell_local always included. */
  spoken: AnyOption[]
  /** True if a pooled option is in the spoken list. */
  poolAvailable: boolean
  /** Debt note when debt > 0 and the best option beats selling locally. */
  debtNote: DebtNote | null
}

const MAX_SPOKEN = 3

/**
 * Rank options and assemble the spoken list.
 *
 * 1. Sort by net (P50 for store_loan) descending.
 * 2. Spoken list: top 3 where spoken: true.
 * 3. sell_local is always included (trader baseline) even if ranked 4th.
 * 4. sell_far_alone is spoken=false if worse than sell_local.
 * 5. Every option outside the spoken list gets spoken=false in `all`.
 */
export function rankOptions(inputs: {
  local: SellLocalOutput
  farAlone?: SellFarAloneOutput
  farPooled?: SellFarPooledOutput
  storeLoan?: StoreLoanOutput
}): RankedOutput {
  const { local, farAlone, farPooled, storeLoan } = inputs

  const computed: AnyOption[] = [local]
  if (farAlone) computed.push(farAlone)
  if (farPooled) computed.push(farPooled)
  if (storeLoan) computed.push(storeLoan)

  // sell_far_alone: not eligible to be spoken if worse than sell_local
  const eligible = (o: AnyOption): boolean =>
    o.spoken && !(o.id === "sell_far_alone" && o.netRs < local.netRs)

  const sorted = [...computed].sort((a, b) => b.netRs - a.netRs)

  const spokenIds = new Set<OptionId>(
    sorted
      .filter(eligible)
      .slice(0, MAX_SPOKEN)
      .map((o) => o.id)
  )
  // sell_local is always included, even if ranked 4th: drop the lowest pick
  if (!spokenIds.has("sell_local")) {
    if (spokenIds.size === MAX_SPOKEN) {
      const picked = sorted.filter((o) => spokenIds.has(o.id))
      const lowest = picked[picked.length - 1]
      if (lowest) spokenIds.delete(lowest.id)
    }
    spokenIds.add("sell_local")
  }

  // Copies with the final flag (sell_local is always spoken); inputs untouched.
  const all: AnyOption[] = sorted.map((o) =>
    o.id === "sell_local" ? { ...o, spoken: true } : { ...o, spoken: spokenIds.has(o.id) }
  )
  const spoken = all.filter((o) => o.spoken)

  // CALC_SPEC §5: pool_available = sell_far_pooled OR pooled store_loan.
  // A store_loan that doesn't require pooling (requiresPool=false) isn't pooled.
  const poolAvailable = spoken.some(
    (o) =>
      o.id === "sell_far_pooled" ||
      (o.id === "store_loan" && (o as StoreLoanOutput).requiresPool)
  )

  return { all, spoken, poolAvailable, debtNote: null }
}

/**
 * Build the debt note when debt > 0.
 *
 * gap_per_qtl = round((best_net - sell_local_net) / q)
 * If gap <= 0, return null.
 * For store_loan also return loan_covers_debt = loan >= debt (only meaningful when pooled).
 */
export function debtNote(inputs: {
  debt: number
  qtl: number
  bestNetRs: number
  bestOptionId: OptionId
  sellLocalNetRs: number
  loanRs?: number
}): DebtNote | null {
  const { debt, qtl, bestNetRs, bestOptionId, sellLocalNetRs, loanRs } = inputs
  if (!debt || debt <= 0) return null

  const gapPerQtls = roundRs((bestNetRs - sellLocalNetRs) / qtl)
  if (gapPerQtls <= 0) return null

  const note: DebtNote = { gapPerQtls, bestOptionId }
  if (loanRs !== undefined) {
    note.loanCoversDebt = loanRs >= debt
  }
  return note
}
