// storage_note: what storing the lot at a nearby WDRA warehouse and taking a
// pledge loan would look like. CALC_SPEC section 10. Informational only; it
// never changes the ranking. Pure: no I/O.

import { CALC_CONFIG } from "./config"

const roundRs = (x: number): number => Math.round(x)
const sayAmount = (x: number): number => Math.round(x / 100) * 100

export interface StorageNote {
  warehouse: string
  distanceKm: number
  loanRs: number
  interestRs: number // for STORE_MONTHS
  storageChargeRs: number // for STORE_MONTHS
  /** false: this warehouse publishes no fee; storageChargeRs uses the CWC proxy rate. */
  storageChargeConfirmed: boolean
  poolQtyForLoan: number
  loanEligibleAlone: boolean
  loanCoversDebt?: boolean // only when debt > 0
  /** One short sentence for the agent to speak (English; the agent translates). */
  say: string
}

/** Loan terms shared with the store_loan option. */
export function loanTerms(qtl: number, priceRsPerQtl: number) {
  const value = qtl * priceRsPerQtl
  const loan = CALC_CONFIG.LOAN_LTV * value
  const interest = (loan * CALC_CONFIG.LOAN_RATE_PA * CALC_CONFIG.STORE_MONTHS) / 12
  return {
    loan,
    interest,
    loanEligibleAlone: loan >= CALC_CONFIG.LOAN_MIN,
    poolQtyForLoan: Math.ceil(CALC_CONFIG.LOAN_MIN / CALC_CONFIG.LOAN_LTV / priceRsPerQtl),
  }
}

export function storageNote(inputs: {
  qtl: number
  priceRsPerQtl: number
  debt: number
  warehouse: { name: string; distanceKm: number; chargePerQtPerMonth?: number }
}): StorageNote {
  const { qtl, priceRsPerQtl, debt, warehouse } = inputs
  const t = loanTerms(qtl, priceRsPerQtl)
  const charge = warehouse.chargePerQtPerMonth ?? CALC_CONFIG.WAREHOUSE_COST_PER_QTL_MONTH
  const note: StorageNote = {
    warehouse: warehouse.name,
    distanceKm: Math.round(warehouse.distanceKm),
    loanRs: roundRs(t.loan),
    interestRs: roundRs(t.interest),
    storageChargeRs: roundRs(charge * qtl * CALC_CONFIG.STORE_MONTHS),
    storageChargeConfirmed: warehouse.chargePerQtPerMonth !== undefined,
    poolQtyForLoan: t.poolQtyForLoan,
    loanEligibleAlone: t.loanEligibleAlone,
    say: t.loanEligibleAlone
      ? `A loan of about ₹${sayAmount(t.loan)} is possible against this crop stored at ${warehouse.name}.`
      : `A loan needs about ${t.poolQtyForLoan} quintals stored together; the farmers' group can help.`,
  }
  if (debt > 0) note.loanCoversDebt = t.loan >= debt
  return note
}
