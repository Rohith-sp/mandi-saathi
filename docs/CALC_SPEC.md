# Calculation Spec — Net Take-Home Engine

This is the source of truth for every number the farmer hears. Code in `lib/calc/` must implement exactly this, and the golden tests in section 8 must pass.

## 1. Units and rounding

- Quantity: quintals (1 qtl = 100 kg). Bags are converted by the voice agent before the tool call.
- Prices: ₹ per quintal (data.gov.in modal/min/max are already ₹/qtl).
- Money: compute in floating point, round the final net of each option with `Math.round` to whole rupees. Never round intermediate values.
- Spoken amounts: the API also returns `say_amount`, the net rounded to the nearest ₹100.
- Dates: Asia/Kolkata. `price_age_days` = whole days between the price's `arrival_date` and today.

## 2. Config constants

All live in `lib/calc/config.ts`. Values marked ASSUMPTION are placeholders until confirmed by field calls; change them only in this file.

| Key | Default | Note |
|---|---|---|
| `COMMISSION_PCT` | 0.02 | ASSUMPTION. Per-mandi override via `mandis.commission_pct` |
| `LOCAL_TRIP_COST` | 500 | ASSUMPTION. ₹ per local tractor/tempo trip |
| `LOCAL_TRIP_CAPACITY_QTL` | 20 | ASSUMPTION |
| `TRUCK_BASE_COST` | 1000 | ASSUMPTION. ₹ fixed per truck trip |
| `TRUCK_COST_PER_KM` | 30 | ASSUMPTION. ₹ per one-way km, return trip included |
| `TRUCK_CAPACITY_QTL` | 50 | ASSUMPTION |
| `POOL_MIN_FILL` | 0.6 | Pool proposed at ≥ 60% of truck capacity |
| `POOL_RADIUS_KM` | 15 | |
| `FAR_MANDI_MAX_KM` | 80 | Mandis beyond this are ignored |
| `WAREHOUSE_COST_PER_QTL_MONTH` | 25.18 | Default when `warehouses.charge_per_qtl_month` is null. Lowest published CWC Bengaluru-region ragi rate (category 1090, ₹12.59 per bag up to 50 kg per month, 2 bags per quintal), CWC tariff circular effective 1 Apr 2026, before the 30% farmer rebate. Migration 0018 sets the two CWC warehouses from the same circular; KSWC Bangarpet has no public tariff and uses this default. |
| `LOAN_RATE_PA` | 0.07 | ASSUMPTION. 7% is the interest-subvention rate for KCC holders (loans up to Rs 3 lakh, up to 6 months); other loans are MCLR-linked (see 4.4 sources) |
| `LOAN_LTV` | 0.75 | 25% margin on e-NWR loans (WDRA FAQ) |
| `LOAN_MIN` | 100000 | ASSUMPTION. Rs 1 lakh minimum is bank-dependent; no published source found (see 4.4 sources) |
| `STORE_MONTHS` | 1 | Horizon for the store option (4 weeks) |
| `PRICE_STALE_DAYS` | 7 | Mandis with older prices are excluded |
| `HEAVY_RAIN_MM_PER_DAY` | 64.5 | IMD "heavy rain" threshold, mm in 24 h (section 11) |
| `RAIN_OUTLOOK_DAYS` | 7 | Days from today (IST) checked for heavy rain (section 11) |
| `PRICE_OLD_DAYS` | 2 | Older than this → spoken caveat |
| `STORE_DELAY_DAYS_PER_MONTH` | 30 | Days a store month adds to the freshness check (section 9) |

Crop table (`crops` in DB, mirrored in config for tests):

| crop | active | storable | transit_loss_pct (far mandi) | storage_loss_pct_per_month | shelf life |
|---|---|---|---|---|---|
| ragi | yes | true | 0 | 0.005 | none |
| tur | **no** (row kept, `crops.active=false`, migration 0012) | true | 0 | 0.005 | none |
| tomato | yes | false | 0.0325 | n/a | 11 days |
| mango | yes | false | 0.025 | n/a | 8 days |

Sources: tomato shelf life 11 days, ICAR-IIHR ambient-storage trials (epubs.icar.org.in, Indian J. Agric. Sci.). Mango transit loss 2.5%, NABCONS 2022 post-harvest loss study (reached through a secondary summary; the official annexure was not retrieved, re-check). Mango shelf life 8 days: IS 9304:1979 §3.1.1, days until edible ripe at 30 ± 2 °C and 60–85% RH; the shortest range among Kolar varieties (Neelum, Raspuri 8–12; Badami 12–16; Totapuri 16–20). The call does not ask the variety, so the lowest bound is used. Migration 0012 also corrects the DB tomato `transit_loss_pct` from 0.03 to 0.0325 to match this table.

Mango season: `MANGO_SEASON_MONTHS = [4,5,6,7,8]` (April to August). Basis: Srikanth et al. 2015, mango arrivals at Srinivasapura APMC: low from April, peak 15 May to 15 June, high May to July, low tail in August. A historical pattern for Srinivaspur; no calendar was found for Kolar city APMC. The daily feed has no mango rows. Outside these months with no fresh price, `/api/advise` returns `off_season`; inside them, `no_price`.

## 3. Inputs

```
q        quantity_quintals (> 0, ≤ 500)
home     farmer location (point) from village lookup
crop     one of crops table
debt     debt_rupees (≥ 0, required; 0 = no debt)
```

Data the engine reads:
- `localMandi` = nearest mandi to `home` with a non-stale price for `crop`.
- `farMandi` = among other non-stale mandis within `FAR_MANDI_MAX_KM`, the one with the highest **pooled** net for this farmer. Distance `d` = road distance if stored, else straight-line × 1.3.
- `poolQty` = this request's `q` + sum of `q` of other open requests (same crop, same sale week, `pool_interest` not false, within `POOL_RADIUS_KM` of `home`), capped at `TRUCK_CAPACITY_QTL`. If `poolQty < TRUCK_CAPACITY_QTL * POOL_MIN_FILL`, use `TRUCK_CAPACITY_QTL * POOL_MIN_FILL` as the assumed pool size and set `pool_basis = "assumed"`, else `"observed"`.
- Forecast `r10, r50, r90` = fractional price change over 4 weeks for (`localMandi`, `crop`, ISO week of today) from `forecasts`.
- Warehouse = nearest WDRA-marked facility within `WAREHOUSE_MAX_KM` (80 km estimated by straight-line distance × `ROAD_FACTOR`). Use its configured storage charge when present.

## 4. Options

Let `trips(x) = ceil(x / LOCAL_TRIP_CAPACITY_QTL)` and `truck(d) = TRUCK_BASE_COST + TRUCK_COST_PER_KM * d`.

### 4.1 sell_local
```
gross = q * P_local * (1 - 0)            // no transit loss locally
net   = gross - COMMISSION_PCT*gross - LOCAL_TRIP_COST*trips(q)
```

### 4.2 sell_far_alone
```
gross = q * P_far * (1 - transit_loss_pct)
net   = gross - COMMISSION_PCT*gross - truck(d) * ceil(q / TRUCK_CAPACITY_QTL)   // one truck per 50 qtl
```
Shown only to make the pooling gain visible. Omit it from the spoken list if it is worse than sell_local (still returned in JSON with `spoken: false`).

### 4.3 sell_far_pooled
```
gross = q * P_far * (1 - transit_loss_pct)
share = truck(d) * q / poolQty
net   = gross - COMMISSION_PCT*gross - share
```

### 4.3.1 Pool truck-cost split (dashboard only, `lib/calc/pool-split.ts`)
Not spoken on calls; `sell_far_pooled` above is unchanged.
```
order     = members by road km to the mandi, farthest first (ties by id)
road km   = haversine * ROAD_FACTOR
route     = pickup1 -> pickup2 -> ... -> pickupN -> mandi
pickupKm  = road km from previous pickup to this member (first pickup: 0)
mainKm    = road km from the last pickup to the mandi
trucks    = max(1, ceil(poolQtl / TRUCK_CAPACITY_QTL))   // pools are capped at one truck; this only guards
mainCost  = truck(mainKm) * trucks
mainShare = mainCost * q / poolQtl
pickupRs  = TRUCK_COST_PER_KM * pickupKm
total_i   = round(mainShare) + round(pickupRs)
```
Sum of all members' totals equals round(mainCost + TRUCK_COST_PER_KM * sum(pickupKm)), the whole route cost. The rounding remainder is added to the largest member's main share. A member pays only the leg that reaches them.

### 4.4 store_loan (storable crops only)
Requires both a forecast and a warehouse within reach.
```
V        = q * P_local                       // today's value
loan     = LOAN_LTV * V
interest = loan * LOAN_RATE_PA * STORE_MONTHS / 12
transport = 2 * (LOCAL_TRIP_COST + TRUCK_COST_PER_KM * warehouse_road_km) * trips(q)
for r in (r10, r50, r90):
  g   = V * (1 + r) * (1 - storage_loss_pct_per_month * STORE_MONTHS)
  g  -= COMMISSION_PCT * g
  net = g - storage_charge_per_qtl_month*q*STORE_MONTHS - interest - transport
```
Transport is an estimate for separate delivery and collection trips, using the village-to-warehouse route as the proxy for both. Case A uses a warehouse at the village (zero distance) and the default storage charge.
The loan amount is paid out today; the net above is the total the farmer ends up with after repaying principal and interest.

Flags:
- `loan_eligible_alone = loan >= LOAN_MIN`
- `pool_qty_for_loan = ceil(LOAN_MIN / LOAN_LTV / P_local)` (quintals a pooled deposit needs)

If not eligible alone, the option is still returned with `requires_pool: true`.

Sources for the loan constants: WDRA e-Kisan Upaj Nidhi FAQ (https://wdra.gov.in/faqs-e-kisan-upaj-nidhi): SBI agri pledge loan minimum Rs 1 lakh (Q8), 25% margin on e-NWR loans (so LTV 0.75, Q4), up to Rs 3 lakh at 7% subject to interest subvention. `LOAN_MIN`, `LOAN_RATE_PA` and `LOAN_LTV` are unchanged. `LOAN_RATE_PA` and `LOAN_MIN` are ASSUMPTIONS: 7% is the interest-subvention rate for KCC holders on loans up to Rs 3 lakh for up to 6 months, otherwise the rate is MCLR-linked; the Rs 1 lakh minimum depends on the bank and has no published source. Sources checked: https://wdra.gov.in/faqs-e-kisan-upaj-nidhi and https://sbi.co.in/web/agri-rural/agriculture-banking/miscellaneous-activities/produce-marketing-loan. The storage charge default is the CWC proxy in section 2, not any warehouse's own fee. A warehouse without `warehouses.charge_per_qtl_month` (today KSWC Bangarpet) gets `storage_charge_confirmed: false`, and the loan SMS says its fee is not confirmed and shows the amount only as an estimate. The `store_loan` net for such a warehouse also uses the proxy. Set `charge_per_qtl_month` when the real tariff is known.

### 4.5 storage_note (information, not a ranked option)
For a storable crop with a warehouse in reach, `/api/advise` returns `storage_note` whether or not a forecast exists. It never changes the ranking. Fields: warehouse name, `distance_km` (rounded), `loan_rupees = LOAN_LTV * q * P`, `interest_rupees` for `STORE_MONTHS`, `storage_charge_rupees = charge * q * STORE_MONTHS`, `storage_charge_confirmed` (false when the warehouse has no published fee and the charge uses the `WAREHOUSE_COST_PER_QTL_MONTH` proxy), `pool_qty_for_loan`, `loan_eligible_alone`, `loan_covers_debt` (only when debt > 0) and an English `say` line. `P` is the quality-picked local price (section 8). Tomato and mango never get one.

Warehouse pool rule (`lib/pooling/group.ts`): for a storable crop, when the capped truck total is below `TRUCK_CAPACITY_QTL` and a reachable WDRA warehouse exists, if all unassigned requests within `POOL_RADIUS_KM` (uncapped) at the local price times `LOAN_LTV` reach `LOAN_MIN`, they form one warehouse pool. Otherwise the truck rule applies. Ragi at Rs 2000/qtl needs 67 qtl (4 x 17 = 68 qtl forms a pool; 3 x 21 = 63 qtl does not).

## 5. Ranking and output

1. Compute all applicable options.
2. Sort by `net` (P50 for store_loan) descending.
3. Spoken list: top 3 where `spoken: true`. `sell_local` is always included (it is the trader baseline) even if ranked 4th.
4. `pool_available = true` if sell_far_pooled or a pooled store_loan is in the spoken list.

## 6. Confidence

| Option | high | medium | low |
|---|---|---|---|
| sell_local, sell_far_* | price age ≤ 2 days | 3–5 days | 6–7 days |
| store_loan | band `(net90 - net10)/net50 ≤ 0.10` (net50 ≤ 0 → always low) and price age ≤ 2 | band ≤ 0.20 | otherwise, or forecast built from < 3 years of data, or the warehouse has no published storage fee (`storage_charge_confirmed: false`, proxy rate used) |

`sell_far_pooled` with `pool_basis = "assumed"` is capped at medium.

## 7. Debt note

If `debt > 0`:
```
gap_per_qtl = round((best_net - sell_local_net) / q)
```
Return `debt_note = { gap_per_qtl, best_option_id }`. If gap ≤ 0, return null. For store_loan also return `loan_covers_debt = loan >= debt` (only meaningful when pooled).

## 8. Quality grade

Required input `quality` (good, medium, low). It picks the price used for every option of the request: good = `max_price`, medium = `modal_price`, low = `min_price` of the mandi row. A mandi row without min/max uses modal. (`lib/calc` still treats an absent grade as modal; the route never passes one.) Same price source for local, far and store_loan. Golden (Case A below, ragi 15 qtl, local min 1800 / modal 2000 / max 2200): sell_local net is 31,840 (good), 28,900 (medium), 25,960 (low). Tests in `tests/m4.test.ts`.

## 9. Freshness

Required input `days_since_harvest` (integer 0 to 365). Crops with a `shelfLifeDays` (tomato 11, mango 8) drop an option when `days_since_harvest + delay > shelf_life`:

| option | delay (days) |
|---|---|
| sell_local | 0, never removed |
| sell_far_alone | 0 |
| sell_far_pooled | days to the Sunday that ends the sale week (worst case: Monday 6, Sunday 0) |
| store_loan | `STORE_MONTHS * STORE_DELAY_DAYS_PER_MONTH` |

No filter when the crop has no shelf life. If pooled is removed, the far mandi is chosen on the alone net. The response carries `freshness_note` listing removed option ids. Golden: tomato, 9 days since harvest, request on Monday 2026-11-23: pooled (6 days) removed, 15 > 11. A 2-day lot keeps all options.

## 10. Golden test cases

Use the default config. These numbers were computed from the formulas above and must match exactly.

### Case A — ragi, 15 qtl
Inputs: `P_local` = 2000 (Kolar), `P_far` = 2300 (Chintamani), `d` = 55 km, `poolQty` = 50, forecast r = (−0.03, +0.06, +0.12), prices 1 day old.

| Option | net | say_amount | confidence |
|---|---|---|---|
| sell_local | 28,900 | 28,900 | high |
| sell_far_alone | 31,160 | 31,200 | high |
| sell_far_pooled | 33,015 | 33,000 | high |
| store_loan P10 / P50 / P90 | 26,866 / 29,499 / 31,254 | 29,500 | low (band 0.148 alone gives medium; Case A uses the default fee, which is unconfirmed, so §6 caps it at low. With a published fee of the same 25.18 it is medium.) |

Also: `loan` = 22,500, `loan_eligible_alone` = false, `pool_qty_for_loan` = 67.
Ranking: pooled 33,015 → alone 31,160 → store P50 29,499 → local 28,900. Spoken: pooled, alone, local (local forced in; store dropped as 4th). With `debt = 20000`: `gap_per_qtl` = round((33015 − 28900)/15) = 274.

### Case B — tomato, 20 qtl
Inputs: `P_local` = 1200, `P_far` = 1500, `d` = 40 km, `poolQty` = 50, transit loss 3.25%.

| Option | net |
|---|---|
| sell_local | 23,020 |
| sell_far_alone | 26,245 |
| sell_far_pooled | 27,565 |
| store_loan | not returned (not storable) |

Changed 12 Dec 2026: tomato transit loss 3% → 3.25%, the market-stage post-harvest loss for tomato in the NABCONS 2022 study (MoFPI), as reported by secondary sources (8.37% farm + 3.25% market = 11.62%). Far gross falls by 20 × 1500 × 0.0025 = ₹75 and the 2% commission on it by ₹1.50, so both far options drop by ₹73.50: alone 26,318 → 26,245, pooled 27,638 → 27,565 (rounded half up).

### Case C — edge cases (must return errors or empty, never throw)
- `q = 0` → 400 `invalid_quantity`
- unknown crop → 200 with `status: "unsupported_crop"` and `supported_crops`
- no non-stale local price → 200 with `status: "no_price"`
- village not found → 200 with `status: "needs_clarification"`, `field: "village"`

## 11. Rain warning

Input: the `weather_daily` rows for the farmer's district from today (Asia/Kolkata) for `RAIN_OUTLOOK_DAYS` days, filled by `npm run weather` from Open-Meteo. Never fetched during a call (invariant 8).

A day is a heavy-rain day when `rain_mm >= HEAVY_RAIN_MM_PER_DAY` (64.5 mm, IMD class "heavy"). If at least one day qualifies, the response carries `rain_note = { district, heavy_rain_dates, total_mm, say }`, else `null`. `total_mm` is the sum over the window, rounded to 1 decimal.

The note never changes options, amounts, ranking or confidence, and carries no advice. It is not saved in the SMS. A weather read failure gives `rain_note: null`; the request still succeeds. Pure function: `rainNote()` in `lib/calc/rain.ts`. Tests in `tests/rain.test.ts` and `tests/advise.test.ts`.
