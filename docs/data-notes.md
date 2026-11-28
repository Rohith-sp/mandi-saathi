# Data Notes

Track data quality issues, coverage gaps, and backtest results.

## Forecast backtest coverage

Target: 70–90% (actual price inside P10–P90). Below 70% means ranges are too narrow and confidence is overstated.

| Date | Pairs tested | Coverage % | Notes |
|---|---|---|---|
| | | | Run `npm run backtest` against a real Supabase project with ≥ 2 years of data. |

## Data gaps

- Mandi name matching against data.gov.in `market` strings (see T0.3).
- APMC yards are often missing from map data; a town-centroid fallback is expected for
  smaller markets and is labelled as such in the candidates file.
- Historical backfill source: AGMARKNET exports (2–3 years, demo mandis, 3 crops).
- Price staleness: mandis with prices older than 7 days are excluded; older than 2 days shows spoken caveat.

## Cost constant validation

Values in `lib/calc/config.ts` marked ASSUMPTION to be confirmed by field calls (T3.2):
- `COMMISSION_PCT` (0.02)
- `LOCAL_TRIP_COST` (₹500)
- `TRUCK_BASE_COST` (₹1000), `TRUCK_COST_PER_KM` (₹30)
- `WAREHOUSE_COST_PER_QTL_MONTH` (₹10)
- `LOAN_RATE_PA` (0.07), `LOAN_LTV` (0.75)

## Real coordinates

Mandi names and coordinates must be real (no invented data). Source from OpenStreetMap / Google Maps. See `scripts/seed.ts` and `supabase/seed/`.

### Mandi geocoding (Ola Maps)

`npm run geocode` (`scripts/geocode-mandis.ts`) resolves data.gov.in `market` names to
coordinates via the Ola Maps Geocoding API (`OLA_MAPS_API_KEY`) and writes
`supabase/seed/mandi-candidates.json`. It never writes to the database, never invents a
point, and caches raw responses in `.geocode-cache.json` so re-runs are free.

- `status: ok` — name + district matched at `--min-score` (default 0.75)
- `status: review` — plausible but unconfirmed; check it by hand
- `status: unmatched` — nothing usable; needs a manual lookup
- `precision: town` / `district` — the point is a centroid. Good enough for the 40–80 km
distance maths and "is this mandi far" decisions, not for knowing which gate of the yard.

Accepted coordinates still get copied into `supabase/seed/reference.json` by hand. While
an entry is a centroid, say so — never present a town centre as the mandi yard.

Ola Maps geocoding is only ever called from this script, never from `/api/advise`
(invariant 8: live calls read only our DB).

**Attribution:** geocoding results come from Ola Maps, which builds on OpenStreetMap
(© OpenStreetMap contributors, ODbL — https://www.openstreetmap.org/copyright).
