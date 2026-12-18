// Mandi Saathi — pure calculation config
// All cost constants live here and only here. Values marked ASSUMPTION are
// placeholders until confirmed by field calls (see CALC_SPEC.md §2).
// Per-mandi / per-warehouse overrides come from the DB and are passed in as
// parameters; this file holds the defaults only.

export const CALC_CONFIG = {
  // Commission: fraction of gross taken by the mandi commission agent.
  // ASSUMPTION. Per-mandi override via mandis.commission_pct.
  COMMISSION_PCT: 0.02,

  // Local tractor/tempo trip: fixed cost per trip.
  // ASSUMPTION.
  LOCAL_TRIP_COST: 500,
  LOCAL_TRIP_CAPACITY_QTL: 20,

  // Truck: fixed base + per-km (one-way km, return trip included in rate).
  // ASSUMPTION.
  TRUCK_BASE_COST: 1000,
  TRUCK_COST_PER_KM: 30,
  TRUCK_CAPACITY_QTL: 50,

  // Pooling thresholds.
  POOL_MIN_FILL: 0.6, // pool proposed at >= 60% of truck capacity
  POOL_RADIUS_KM: 15,
  FAR_MANDI_MAX_KM: 80, // mandis beyond this are ignored
  // Straight-line km × this when no road distance is stored (CALC_SPEC §3).
  // Must match the 1.3 used in mandi_prices_near (migrations 0002/0005).
  ROAD_FACTOR: 1.3,

  // Warehouse storage.
  // Default when warehouses.charge_per_qtl_month is null (KSWC Bangarpet: no
  // public KSWC tariff found). Proxy: lowest published CWC Bengaluru-region rate
  // for ragi, category 1090 (Yeshwanthpur), 1,259 paise per bag up to 50 kg per
  // month = Rs 25.18 per quintal (2 bags). CWC storage tariff circular, effective
  // 1 Apr 2026, Annexures I-II. Before the 30% CWC farmer rebate (clause 13) and
  // the 25% KSWC subsidy announced in 2021, neither confirmed for this case.
  WAREHOUSE_COST_PER_QTL_MONTH: 25.18,
  WAREHOUSE_MAX_KM: 80, // estimated road distance, same service area as mandi advice

  // Pledge loan (KCC).
  // ASSUMPTION: 7% is the interest-subvention rate for KCC holders on loans up to
  // Rs 3 lakh for up to 6 months; other loans are MCLR-linked and cost more.
  LOAN_RATE_PA: 0.07,
  LOAN_LTV: 0.75,
  // ASSUMPTION: the Rs 1 lakh minimum is bank-dependent and has no published
  // source; SBI's produce-marketing-loan page lists none.
  LOAN_MIN: 100000,

  // Store option horizon (4 weeks).
  STORE_MONTHS: 1,

  // Price staleness.
  PRICE_STALE_DAYS: 7, // mandis with older prices are excluded

  // Rain warning on the call (CALC_SPEC section 11). IMD "heavy rain" starts at
  // 64.5 mm in 24 h (IMD rainfall classes). Outlook window from today, IST.
  HEAVY_RAIN_MM_PER_DAY: 64.5,
  RAIN_OUTLOOK_DAYS: 7,
  PRICE_OLD_DAYS: 2, // older than this -> spoken caveat

  // Confidence thresholds (CALC_SPEC §6).
  PRICE_MEDIUM_MAX_DAYS: 5, // sale options: age 3-5 days -> medium
  STORE_BAND_HIGH_MAX: 0.1, // store_loan band <= this (and fresh price) -> high
  STORE_BAND_MEDIUM_MAX: 0.2, // store_loan band <= this -> medium
  FORECAST_MIN_YEARS: 3, // forecast from fewer years -> low

  // Quality grade price pick (CALC_SPEC section 8): good = max, medium = modal,
  // low = min of the day's mandi price row. Default (not asked) = medium.
  // Days a sale option takes before money, for the freshness filter (section 9).
  // store_loan holds the lot for STORE_MONTHS, so its delay is derived below.
  STORE_DELAY_DAYS_PER_MONTH: 30,

  // Input validation bound (CALC_SPEC §3: q <= 500).
  MAX_QUANTITY_QTLS: 500,
} as const

export type CalcConfig = typeof CALC_CONFIG

// Crop properties mirroring the `crops` table in the DB (migrations 0001, 0012).
// Do not invent crops or numbers; each non-obvious value cites its source.
export interface CropInfo {
  /** Offered on the call. Tur is off (kept: prices and requests point to it). */
  active: boolean
  storable: boolean
  transitLossPct: number // fractional transit loss for far mandi
  storageLossPctPerMonth: number // fractional storage loss per month
  /**
   * Days a lot stays sellable at ambient temperature after harvest.
   * Undefined = no freshness filter for this crop (CALC_SPEC section 9).
   */
  shelfLifeDays?: number
  /**
   * Calendar months (1-12, Asia/Kolkata) when the crop is on the market.
   * With no fresh price outside these months, /api/advise says `off_season`.
   * Undefined = year-round.
   */
  seasonMonths?: readonly number[]
}

// Mango on-market months (April-August). Source: Srikanth et al. 2015, arrival
// pattern of mango at Srinivasapura APMC (researchjournal.co.in, printed p. 77):
// low arrivals from April, peak 15 May-15 June, high May-July, low tail in
// August. Historical pattern for Srinivaspur only; no Kolar city calendar found.
const MANGO_SEASON_MONTHS = [4, 5, 6, 7, 8] as const

export const CROPS: Record<string, CropInfo> = {
  ragi: { active: true, storable: true, transitLossPct: 0, storageLossPctPerMonth: 0.005 },
  tur: { active: false, storable: true, transitLossPct: 0, storageLossPctPerMonth: 0.005 },
  // transitLossPct: market-stage post-harvest loss for tomato, 3.25%, from the
  // NABCONS 2022 study for MoFPI (as reported; official table not retrieved).
  // See docs/data-notes.md "Cost constant validation".
  // shelfLifeDays: 11 days at 28-30 C in CFB boxes or plastic crates, ICAR-IIHR
  // trial on hybrid NS-2535 (Indian J. Agric. Sci., epubs.icar.org.in
  // /index.php/IJAgS/article/download/74930/31510/189814). One trial, one hybrid.
  tomato: {
    active: true,
    storable: false,
    transitLossPct: 0.0325,
    storageLossPctPerMonth: 0,
    shelfLifeDays: 11,
  },
  // transitLossPct: market-stage post-harvest loss for mango, 2.50%, NABCONS
  // 2022 study for MoFPI, as reported by global-agriculture.com (farm 6.03% +
  // market 2.50% = 8.53%); official annexure not retrieved, same status as tomato.
  // shelfLifeDays: 8, the shortest keeping period among Kolar varieties in
  // IS 9304:1979 (Guide for Storage of Mangoes, 3.1.1): days until edible ripe at
  // 30 +/- 2 C, 60-85% RH, ventilated. Neelum and Raspuri 8-12, Badami 12-16,
  // Totapuri 16-20. The call does not ask the variety, so the lowest bound is used.
  mango: {
    active: true,
    storable: false,
    transitLossPct: 0.025,
    storageLossPctPerMonth: 0,
    shelfLifeDays: 8,
    seasonMonths: MANGO_SEASON_MONTHS,
  },
}

/** Crops the call accepts. Anything else is `unsupported_crop`. */
export const SUPPORTED_CROPS = Object.keys(CROPS).filter((id) => CROPS[id].active)

// ---------------------------------------------------------------------------
// Forecast job constants (scripts/compute-forecasts.ts, scripts/backtest.ts).
// See docs/ARCHITECTURE.md §3.2.
// ---------------------------------------------------------------------------
export const FORECAST_CONFIG = {
  HORIZON_DAYS: 28, // price change measured 28 days after the origin day
  HORIZON_WEEKS: 4, // stored in forecasts.horizon_weeks
  MIN_SAMPLES: 20, // fewer actual change samples -> skip (mandi, crop, week)
  NEAREST_WINDOW_DAYS: 3, // target price = nearest available within ±3 days
} as const

// Batch size for bulk upserts in ingestion/forecast scripts.
export const UPSERT_CHUNK_SIZE = 500
