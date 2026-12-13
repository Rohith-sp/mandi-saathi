import { CALC_CONFIG, CROPS } from "../calc/config"
import { sellLocal, sellFarAlone, sellFarPooled, storeLoan } from "../calc/options"
import type {
  SellLocalOutput,
  SellFarAloneOutput,
  SellFarPooledOutput,
  StoreLoanOutput,
} from "../calc/options"
import { rankOptions, debtNote, type RankedOutput, type DebtNote } from "../calc/rank"
import { kolkataISOWeek, kolkataSaleWeek, daysToSaleWeekEnd } from "../calc/time"
import { priceForQuality, freshnessFilter, type Quality, type Freshness } from "../calc/quality"
import { storageNote, type StorageNote } from "../calc/storage"
import type { MandiPriceRow, ForecastRow, OpenRequest } from "../data/advise"
import type { RainNote } from "../calc/rain"

/**
 * Pure advice assembly. All data is passed in (no I/O). Route handler
 * authorizes + loads data, calls this, then persists + responds.
 * CALC_SPEC §4–5. `today` is passed in (no Date.now()).
 */

export interface AdviceInputs {
  crop: string
  qtl: number
  debt: number
  localMandi: MandiPriceRow
  farCandidates: MandiPriceRow[]
  forecast: ForecastRow | null
  warehouse?: { name: string; distanceKm: number; chargePerQtPerMonth?: number }
  openRequests: OpenRequest[]
  /** Farmer-stated grade; undefined = not asked (modal price). */
  quality?: Quality
  /** Days since harvest; undefined = not asked (no freshness filter). */
  daysSinceHarvest?: number
  today: Date
}

export interface AdviceResult {
  ranked: RankedOutput
  debtNote: DebtNote | null
  localMandi: MandiPriceRow
  farMandi: MandiPriceRow | undefined
  poolQty: number
  poolBasis: "observed" | "assumed"
  saleWeek: string
  isoWeek: number
  /** Present when the crop is storable and a WDRA warehouse is in reach. */
  storageNote: StorageNote | null
  /** Present when a freshness filter ran for this crop and lot age. */
  freshness: Freshness | null
}

export function buildAdvice(inputs: AdviceInputs): AdviceResult {
  const { crop, qtl, debt, localMandi, farCandidates, forecast, warehouse, openRequests, quality, daysSinceHarvest, today } = inputs
  const cropInfo = CROPS[crop]
  const commissionLocal = localMandi.commission_pct ?? CALC_CONFIG.COMMISSION_PCT

  // sale week = Monday of target week in Asia/Kolkata. Same `today` the route
  // used for loading, so both agree.
  const saleWeek = kolkataSaleWeek(today)
  const isoWeek = kolkataISOWeek(today)

  // poolQty: this request's qtl + sum of other open requests, capped at truck capacity
  const otherPoolQty = openRequests.reduce((sum, r) => sum + r.quantity_qtl, 0)
  const poolQtyRaw = qtl + otherPoolQty
  const poolQty = Math.min(poolQtyRaw, CALC_CONFIG.TRUCK_CAPACITY_QTL)
  const poolMinFill = CALC_CONFIG.TRUCK_CAPACITY_QTL * CALC_CONFIG.POOL_MIN_FILL
  const poolBasis: "observed" | "assumed" = poolQtyRaw >= poolMinFill ? "observed" : "assumed"
  const assumedPoolQty = poolQtyRaw < poolMinFill ? poolMinFill : poolQty

  const localPrice = priceForQuality(
    { modalPrice: localMandi.modal_price, minPrice: localMandi.min_price, maxPrice: localMandi.max_price },
    quality
  )
  const freshness = freshnessFilter({
    crop,
    daysSinceHarvest,
    daysToSaleWeekEnd: daysToSaleWeekEnd(today),
    ids: cropInfo.storable
      ? ["sell_far_alone", "sell_far_pooled", "store_loan"]
      : ["sell_far_alone", "sell_far_pooled"],
  })
  const removed = new Set<string>(freshness?.removed ?? [])

  // sell_local
  const local: SellLocalOutput = {
    ...sellLocal({
      qtl,
      mandi: localMandi.mandi_name,
      priceRsPerQtl: localPrice,
      priceAgeDays: localMandi.price_age_days,
      commissionPct: commissionLocal,
    }),
    distanceKm: localMandi.distance_km, // real distance to the nearest fresh mandi
    priceDate: localMandi.price_date,
  }

  // sell_far_alone + sell_far_pooled: pick far mandi with highest pooled net
  let farMandi: MandiPriceRow | undefined
  let farAlone: SellFarAloneOutput | undefined
  let farPooled: SellFarPooledOutput | undefined
  let bestFarScore = -Infinity

  for (const far of farCandidates) {
    if (removed.has("sell_far_alone") && removed.has("sell_far_pooled")) break
    const farPrice = priceForQuality(
      { modalPrice: far.modal_price, minPrice: far.min_price, maxPrice: far.max_price },
      quality
    )
    const commissionFar = far.commission_pct ?? CALC_CONFIG.COMMISSION_PCT
    const alone: SellFarAloneOutput = {
      ...sellFarAlone({
        qtl,
        mandi: far.mandi_name,
        priceRsPerQtl: farPrice,
        priceAgeDays: far.price_age_days,
        distanceKm: far.distance_km,
        transitLossPct: cropInfo.transitLossPct,
        commissionPct: commissionFar,
      }),
      priceDate: far.price_date,
    }
    const pooled: SellFarPooledOutput = {
      ...sellFarPooled({
        qtl,
        mandi: far.mandi_name,
        priceRsPerQtl: farPrice,
        priceAgeDays: far.price_age_days,
        distanceKm: far.distance_km,
        transitLossPct: cropInfo.transitLossPct,
        poolQty: assumedPoolQty,
        poolBasis,
        commissionPct: commissionFar,
      }),
      priceDate: far.price_date,
    }

    // Best far mandi by the pooled net, or by the alone net when the lot is
    // too old to wait for a pool.
    const poolOk = !removed.has("sell_far_pooled")
    const aloneOk = !removed.has("sell_far_alone")
    const score = poolOk ? pooled.netRs : alone.netRs
    if (!farMandi || score > bestFarScore) {
      bestFarScore = score
      farMandi = far
      farAlone = aloneOk ? alone : undefined
      farPooled = poolOk ? pooled : undefined
    }
  }

  // store_loan requires a forecast and a verified warehouse within reach.
  let storeLoanOpt: StoreLoanOutput | undefined
  if (cropInfo.storable && forecast && warehouse && !removed.has("store_loan")) {
    storeLoanOpt = storeLoan({
      qtl,
      priceRsPerQtl: localPrice,
      priceAgeDays: localMandi.price_age_days,
      r10: forecast.r10,
      r50: forecast.r50,
      r90: forecast.r90,
      yearsOfData: forecast.years_of_data,
      commissionPct: commissionLocal,
      storageLossPctPerMonth: cropInfo.storageLossPctPerMonth,
      warehouseName: warehouse.name,
      warehouseDistanceKm: warehouse.distanceKm,
      warehouseChargeRsPerQtlMonth: warehouse.chargePerQtPerMonth,
    })
  }

  const ranked = rankOptions({
    local,
    farAlone,
    farPooled,
    storeLoan: storeLoanOpt,
  })

  const note =
    debt > 0
      ? debtNote({
          debt,
          qtl,
          bestNetRs: ranked.spoken[0]?.netRs ?? local.netRs,
          bestOptionId: ranked.spoken[0]?.id ?? "sell_local",
          sellLocalNetRs: local.netRs,
          loanRs: storeLoanOpt?.loanRs,
        })
      : null

  const storage =
    cropInfo.storable && warehouse
      ? storageNote({ qtl, priceRsPerQtl: localPrice, debt, warehouse: {
          name: warehouse.name,
          distanceKm: warehouse.distanceKm,
          chargePerQtPerMonth: warehouse.chargePerQtPerMonth,
        } })
      : null

  return {
    ranked,
    debtNote: note,
    localMandi,
    farMandi,
    poolQty,
    poolBasis,
    saleWeek,
    isoWeek,
    storageNote: storage,
    freshness,
  }
}

// ---------------------------------------------------------------------------
// Output mapping (no `as any`)
// ---------------------------------------------------------------------------

export interface ApiOption {
  id: string
  label: string
  mandi: string | undefined
  distance_km: number | undefined
  net_rupees: number
  say_amount: number
  confidence: string
  price_date: string
  price_age_days: number
  pool_basis: string | undefined
  spoken: boolean
  net_range?: { p10: number; p50: number; p90: number }
  loan_rupees?: number
  warehouse?: string
  loan_eligible_alone?: boolean
  requires_pool?: boolean
}

export function toApiOption(o: SellLocalOutput | SellFarAloneOutput | SellFarPooledOutput | StoreLoanOutput, localMandi: MandiPriceRow): ApiOption {
  const base: ApiOption = {
    id: o.id,
    label: o.label,
    mandi: o.id === "store_loan" ? undefined : (o as SellFarAloneOutput).mandi,
    distance_km: o.id === "store_loan" ? undefined : (o as SellFarAloneOutput).distanceKm,
    net_rupees: o.netRs,
    say_amount: o.sayAmountRs,
    confidence: o.confidence,
    price_date:
      o.id === "store_loan"
        ? localMandi.price_date
        : ((o as SellFarAloneOutput).priceDate || localMandi.price_date),
    price_age_days: (o as SellFarAloneOutput).priceAgeDays ?? localMandi.price_age_days,
    pool_basis: o.id === "sell_far_pooled" ? (o as SellFarPooledOutput).poolBasis : undefined,
    spoken: o.spoken,
  }

  if (o.id === "store_loan") {
    const s = o as StoreLoanOutput
    base.warehouse = s.warehouseName
    base.distance_km = s.warehouseDistanceKm
    base.net_range = s.netRange
    base.loan_rupees = s.loanRs
    base.loan_eligible_alone = s.loanEligibleAlone
    base.requires_pool = s.requiresPool
  }

  return base
}

/**
 * The `status: "ok"` body of /api/advise (API.md). Shared by the route and
 * scripts/seed-demo.ts so stored demo responses match live ones exactly.
 */
export function toApiResponse({
  requestId,
  crop,
  qtl,
  localMandi,
  advice,
  quality,
  daysSinceHarvest,
  rain,
  smsQueued,
}: {
  requestId: string
  crop: string
  qtl: number
  localMandi: MandiPriceRow
  advice: AdviceResult
  quality: Quality | null
  daysSinceHarvest: number | null
  rain: RainNote | null
  smsQueued: boolean
}) {
  const options: ApiOption[] = advice.ranked.all.map((o) => toApiOption(o, localMandi))
  const d = advice.debtNote
  const st = advice.storageNote
  return {
    status: "ok" as const,
    request_id: requestId,
    crop,
    quantity_quintals: qtl,
    options,
    pool_available: advice.ranked.poolAvailable,
    quality,
    days_since_harvest: daysSinceHarvest,
    freshness_note:
      advice.freshness && advice.freshness.removed.length > 0
        ? {
            days_since_harvest: advice.freshness.daysSinceHarvest,
            shelf_life_days: advice.freshness.shelfLifeDays,
            removed_option_ids: advice.freshness.removed,
          }
        : null,
    debt_note: d
      ? {
          gap_per_qtl: d.gapPerQtls,
          best_option_id: d.bestOptionId,
          ...(d.bestOptionId === "store_loan" && d.loanCoversDebt !== undefined
            ? { loan_covers_debt: d.loanCoversDebt }
            : {}),
        }
      : null,
    storage_note: st
      ? {
          warehouse: st.warehouse,
          distance_km: st.distanceKm,
          loan_rupees: st.loanRs,
          interest_rupees: st.interestRs,
          storage_charge_rupees: st.storageChargeRs,
          storage_charge_confirmed: st.storageChargeConfirmed,
          pool_qty_for_loan: st.poolQtyForLoan,
          loan_eligible_alone: st.loanEligibleAlone,
          ...(st.loanCoversDebt !== undefined ? { loan_covers_debt: st.loanCoversDebt } : {}),
          say: st.say,
        }
      : null,
    rain_note: rain
      ? { district: rain.district, heavy_rain_dates: rain.heavyRainDates, total_mm: rain.totalMm, say: rain.say }
      : null,
    sms_queued: smsQueued,
  }
}
