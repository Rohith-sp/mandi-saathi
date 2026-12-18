# Data Notes

Track data quality issues, coverage gaps, and backtest results.

## Forecast backtest coverage

Target: 70–90% (actual price inside P10–P90). Below 70% means ranges are too narrow and confidence is overstated.

| Date | Pairs tested | Coverage % | Notes |
|---|---|---|---|
| 2026-12-12 | 1,174 (held-out 2026) | 93.4% | After fixing the history cache bug (below) and reloading Kolar history: tomato 35,836 rows (7 mandis), ragi 2,299 rows (7 mandis, from 2002), tur 443 rows. 1,097 of 1,174 inside P10–P90; 38 test samples had no band. Ragi forecasts now exist for Chintamani APMC only. |
| 2026-12-08 | 1,128 (held-out 2026) | 94.0% | Rerun after Kolar village seed; 1,060 of 1,128 inside P10–P90. 66 test samples had no band. Same tomato-only scope. |
| 2026-12-03 | 1,117 (held-out 2026) | 93.9% | Kolar area, data.gov.in history backfill (35,553 rows). Tomato only: 7 mandis, 19–25 years each; ragi/tur too thin for any forecast. 66 test samples had no band. Slightly above target: bands a bit wide (cautious). |

## Ragi history and the storage option (12 Dec 2026)

- **Cache bug fixed.** `npm run places -- history` cached each page under a name that collapsed punctuation. "Ragi (Finger Millet)" (2,294 Kolar rows since 2010) and "Ragi(Finger Millet)" (118 recent rows) shared one cache file, so the long series was never downloaded. The cache key now encodes each character, and a rerun loaded 2,299 ragi rows.
- **Forecasts.** Ragi forecast rows exist only for Chintamani APMC (36 of 52 ISO weeks). Other mandis report ragi too rarely. Week 50 (7–13 Dec 2026) has no row, so the storage option first becomes possible in week 51.
- **Result.** For a ragi farmer near Bangarpet, the nearest mandi with a fresh ragi price is Chintamani APMC (58 km), and KSWC Bangarpet is the warehouse. In a week-51 simulation the store-and-loan option was computed but ranked 4th: ₹39,863 for 15 qtl against ₹40,660 for selling locally (₹107,277 against ₹108,760 for 40 qtl). The forecast median for the next 4 weeks is flat, so storage and loan costs make storing slightly worse. Only the top 3 options are spoken, so callers do not hear it this season. This is the honest result; thresholds and constants were not changed to force it.

## Data gaps

- Mandi name matching against data.gov.in `market` strings (see T0.3).
- APMC yards are often missing from map data; a town-centroid fallback is expected for
  smaller markets and is labelled as such in the candidates file.
- Historical backfill source: the data.gov.in history resource via `npm run places -- history` (below); AGMARKNET CSV exports still work the same way.
- Price staleness: mandis with prices older than 7 days are excluded; older than 2 days shows spoken caveat.

## District-scoped reference data (`npm run places`)

Pick the district(s) once; everything else follows. Open data only, no paid geocoding,
never writes to the database.

```bash
npm run places -- download                       # boundaries + OSM yards -> data/geo/ (gitignored)
npm run places -- coverage                       # who reports ragi/tur/tomato today, per district
npm run places -- villages --districts Kolar     # data/seed/villages.json
npm run places -- mandis --districts Kolar       # supabase/seed/mandi-candidates.json (last 30 days of markets)
npm run places -- history --districts Kolar      # data/backfill/*.csv from the price history API
# apply migration 0007, then:
npm run seed -- --villages data/seed/villages.json --mandis supabase/seed/mandi-candidates.json
npm run ingest && npm run backfill && npm run forecasts && npm run backtest
```

`--districts` takes any spelling (Chikkaballapur, Kalburgi, Bengaluru South) and falls back to
`PLACES_DISTRICTS`, then `INGEST_DISTRICTS`. Mandis keep markets inside the district plus any
within the 80 km advice radius, because the "farther mandi" option is often next door
(Kolar → Chintamani).

Sources and licences:
- Villages, taluks, districts, HQ points: Census 2011 boundaries from
  [datta07/INDIAN-SHAPEFILES](https://github.com/datta07/INDIAN-SHAPEFILES) (MIT). 30 districts:
  Vijayanagara (2021) sits inside Ballari, Bengaluru South = Ramanagara. Village point = polygon
  centroid. `source_id` = Census code; blank codes use `soi:<OBJECTID>`, repeated codes get
  `:p<OBJECTID>`; forest blocks skipped.
- APMC yards: OpenStreetMap via Overpass (ODbL). A market is matched to the taluk/district HQ town of
  the same name in its district (precision `town`), snapped to an OSM yard within 6 km (`yard`).
- Markets and prices: data.gov.in. Two resources, same key:
  - current daily (`9ef84268-…`): today only, ~40–50 Karnataka markets per day;
  - history (`35985678-…`): every day since ~2010, updated daily (had 2 Dec 2026 on 3 Dec).
  Ask for ≤ 100 rows per page; 500+ can hang. It rate-limits (HTTP 429) after a few hundred
  requests; scripts cache each finished day/page, so a rerun resumes.

### What Kolar looks like (checked 2026-12-03)

- Villages: 2,638 places (census villages + HQ towns), unique ids.
- Mandis: 10, all matched: Kolar, Mulbagal, Bangarpet, Malur, Srinivasapur APMCs, plus
  Chintamani, Chickkaballapura, Hoskote, Doddaballapur, Bengaluru within 80 road km. Only 2 at
  yard precision; the rest are town centroids (fine for 40–80 km distance maths). Check the
  Bengaluru APMC pin by hand.
- Market names: recent rows in both resources use "<Town> APMC"; older history uses "<Town>".
  `history` rewrites old names to the current one so both land on one mandi.
- History rows still use pre-2007 districts (Chintamani, Chickkaballapura filed under "Kolar")
  and old spellings ("Mulabagilu" = Mulbagal APMC); `history` matches names against every mapped
  mandi. Result for Kolar (3 Dec): tomato 35,918 rows over 7 mandis (2002–2026, 2k–7.7k per
  mandi), tur 442 rows over 6, ragi 214 over 3 (2025–26 only). Tomato forecasts are well
  supported; ragi and tur will mostly show "no forecast".
- Today's live feed (3 Dec): 380 Karnataka rows; Kolar 3 markets reporting, tomato only. The
  live feed alone is too sparse for advice on most days. Ingestion now checks the history resource
  across the seven-day staleness window and inserts missing rows. A live ingest run still needs the data.gov.in key.
- Village lookup replayed on this list: Mulbagal, Kolar, Bangarapet, Tayalur resolve; Hosahalli
  (4 in Kolar) asks again, and resolves with taluk Malur; Mulbagilu + district → Mulbagal.

## Warehouse and pilot coverage

Linked Supabase snapshot on 9 Dec 2026, using the seven-day staleness rule. These counts are for markets whose stored district is Kolar or Kalaburagi, excluding neighbouring districts.

| District | Crop | Seeded markets with history | Fresh markets | Latest price | Forecast rows |
|---|---|---:|---:|---|---:|
| Kolar | Tomato | 5 | 4 | 8 Dec | 245 |
| Kolar | Ragi | 2 | 0 | 30 Nov | 0 |
| Kolar | Tur | 4 | 0 | 31 Oct | 0 |
| Kalaburagi | Tur | 0 | 0 | — | 0 |

**Update 12 Dec 2026.** One warehouse is seeded: **KSWC Bangarpet** (`wdra_registered = true`, 44,000 qtl).
- Source: the WDRA public warehouse list (website.wdra.gov.in), Karnataka, fetched 12 Dec. Registration 6723878, "APMC YARD, BANGARPET", Kolar, 4,400 MT, valid 29 May 2023 to 28 May 2028, Active.
- It is the only WDRA-registered warehouse in Kolar or Chikkaballapur. The pin reuses the Bangarpet APMC coordinates, because the warehouse is in that yard.
- KSWC Chintamani (1,000 MT, per a Feb 2024 KSWC notice) is not WDRA-registered, so it is not seeded.
- The full Karnataka list (79 rows, contact numbers dropped) is kept locally at `data/warehouses/wdra-karnataka-warehouses.csv`. It is gitignored because it names private operators.

Earlier note (9 Dec): there were no WDRA-marked warehouses in the linked database. The 6 Nov snapshot cited below predates the WDRA list check.

- Kolar has documented KSWC facilities in Bangarpet, Mulbagal and Malur. A 6 Nov 2026 registry snapshot showed no active WDRA registration in Kolar. [NABARD Kolar district plan](https://www.nabard.org/auth/writereaddata/tender/pub_0701261147302048.pdf) · [November registry snapshot analysis](https://mapsnitch.app/investigations/truck-traffic-districts-without-warehouses/)
- CWC Bengaluru-I is a nearby out-of-district lead. CWC lists its Yeshwanthpur facility at `13.023113, 77.546225`. The 2019 register lists code `2170014` through 22 March 2023. Current registration and crop eligibility are unverified. [CWC coordinates](https://cewacor.nic.in/Document/2024/July/Tender_Documents/Applicant_Recno1/EOIlforGradingsortingfacility_42befd9f-8969-4d22-b3ff-c9c79e515010.pdf#page=3) · [Registry archive](https://static.investindia.gov.in/s3fs-public/2019-11/Warehouse%20List%2020190919.pdf#page=17)
- **Kalaburagi is the fallback for a whole-tur pilot.** Public AGMARKNET mirrors show recent December whole-tur rows at Kalaburagi, Sedam and Chincholi. ReMS also lists tur trading at Gulbarga, Jewargi, Chittapur and Sedam. Per-mandi forecast sample coverage still needs checking against a source backfill. [ReMS](https://www.remsl.in/ka/index.php/gulbarga-division/gulbarga-market-details) · [Recent price observations](https://rozbhav.in/mandi/karnataka/kalaburagi/red-gram-arhar-tur-whole/)
- **CWC Sedam** is the first warehouse to confirm. The 2025 CWC tender marks a WDRA license at Chincholi Road, Sedam 585222 (`17.183880, 77.282140`). The historical register lists `1001809` and 3,000 MT at this address. The published CWC contact is `9405190780` or `cwsedam.cwc@cewacor.nic.in`. Confirm the certificate number, expiry, current capacity, whole-tur e-NWR eligibility and tariff with the facility before enabling it in the seed. [Tender](https://cewacor.nic.in/Document/2025/September/Tender_Documents/Applicant_Recno1/EOIfor3PL_05263f69-2473-4908-ae36-0615b69abf9d.pdf#page=5) · [Registry archive](https://static.investindia.gov.in/s3fs-public/2019-11/Warehouse%20List%2020190919.pdf#page=18) · [CWC directory](https://cewacor.nic.in/Docs/finalcalendercompiled_pagenumberuplode.pdf#page=30)

## Ingest host

data.gov.in refuses connections from GitHub Actions runners, so the scheduled `ingest.yml` was made manual-only on 12 Dec 2026. The daily ingest and forecasts run from a systemd user timer on a team laptop (`mandi-ingest.timer`, 18:30 IST, `Persistent=true`), which runs `npm run ingest` and then `npm run forecasts`. If the laptop was off, run both commands by hand before a demo. `/api/health` reports `latest_price_date`.

## Cost constant validation

Sourced (12 Dec 2026): tomato `transitLossPct` = 0.0325, the market-stage post-harvest loss for tomato in the NABCONS 2022 study for MoFPI (8.37% farm stage + 3.25% market stage). The official PIB/Parliament tables could not be fetched (HTTP 403); the split is from [Global Agriculture](https://www.global-agriculture.com/india-region/indias-highest-post-harvest-losses-guava-and-tomato-among-the-worst-hit/), and the 11.61% total matches [WRI India](https://india-prod.wri.org/research/tomato-trail-tracking-food-loss-and-food-waste-madhya-pradesh). Confirm against the official table when reachable.

Sourced (13 Dec 2026):
- Storage charge: CWC storage tariff circular effective 1 Apr 2026 ([PDF](https://cewacor.nic.in/Docs/REVISEDstorageTARIFFFY2627.pdf)), ragi, bag up to 50 kg per month: Yeshwanthpur BNG-I (category 1090) ₹12.59, R.V. Layout (category 1530) ₹17.61. Migration 0018 sets ₹25.18 and ₹35.22 per quintal on those warehouses. `WAREHOUSE_COST_PER_QTL_MONTH` = 25.18 is the default for KSWC Bangarpet, whose tariff is not public. The 30% CWC farmer rebate (clause 13) and the 25% KSWC subsidy (Karnataka Budget 2021-22, para 76) are not applied: neither is confirmed for a pooled FPO lot.
- Mango season April to August: Srikanth et al. 2015, mango arrivals at Srinivasapura APMC ([PDF](https://researchjournal.co.in/upload/assignments/8_75-80_999.pdf)). No calendar found for Kolar city APMC.
- Mango shelf life 8 days: IS 9304:1979 §3.1.1 ([PDF](https://law.resource.org/pub/in/bis/S06/is.9304.1979.pdf)), days until edible ripe at 30 ± 2 °C; lowest bound among Kolar varieties (Neelum, Raspuri 8–12).

Values in `lib/calc/config.ts` marked ASSUMPTION to be confirmed by field calls (T3.2):
- `COMMISSION_PCT` (0.02)
- `LOCAL_TRIP_COST` (₹500)
- `TRUCK_BASE_COST` (₹1000), `TRUCK_COST_PER_KM` (₹30)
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

## M4 data work: weather, retail, arrivals, nearby mandis (13 Dec 2026)

### Weather (T4.5, data side)
`npm run weather` pulls daily rain and temperature from Open-Meteo (no key, CC BY 4.0) into `weather_daily`, one point per district (mean of its mandi coordinates). The archive API fills up to today minus 3 days, the forecast API the rest (`is_forecast` true from today). The first run loaded 2010 onward for 4 districts (24,824 rows). It is incremental after that; run it next to `npm run ingest` on the laptop timer. `lib/data/weather.ts` exposes `getRainOutlook(district, fromDate, days)` (heavy-rain days at 64.5 mm/day, the IMD class, and total mm) for the calc side to consume. Nothing in `lib/calc` reads it yet.

### Rain split in the backtest: not shipped
`npm run backtest` now also splits each week's band by whether trailing 14-day rain was above that district's training-year median for the ISO week. Compared on identical held-out samples:

| Held-out year | Pairs | Unsplit inside band (mean width) | Rain-split inside band (mean width) |
|---|---|---|---|
| 2026 | 1,130 | 94.1% (167.8 pts) | 91.2% (165.8 pts) |
| 2025 | 652 | 88.5% (160.2 pts) | 82.5% (166.4 pts) |
| 2024 | 1,367 | 84.2% (167.4 pts) | 78.7% (160.5 pts) |

The split is worse in all three years (lower coverage, and wider bands in two of three), so forecast bands stay unsplit. Reason is likely thin samples per class and rain being a weak signal at weekly grain. Revisit only with more districts.

### Arrivals: the feeds do not carry them
Neither the current-day nor the history data.gov.in resource has an arrivals field (checked on live responses). The arrivals chart on `/analytics` therefore stays empty. `prices.arrivals_tonnes` (migration 0017) exists, and `backfill-prices.ts` stores an optional `arrivals` CSV column into it, so an AGMARKNET export that includes arrivals can be loaded without code changes.

### Retail prices (T4.6)
Hand-entered only: `npm run retail:add -- --store --crop --price <Rs/kg> --date --url [--note]`. A source URL is required. No rows were invented; the comparison on `/prices` shows an empty state until real rows are added. The mandi side uses the median of each mandi's latest fresh modal price. The share is a proxy, not the farm-gate price.

### Nearby mandis (T4.2)
`npm run nearby -- discover | select | history` finds APMCs that report tomato, ragi or mango in the history feed in Karnataka and Andhra Pradesh, geocodes them with Ola Maps (`npm run geocode -- --input data/geo/nearby-geocode-input.json --out data/geo/nearby-geocoded.json`), and keeps those within 80 road km (straight line x 1.3) of a Kolar village. Tamil Nadu only reports "Uzhavar Sandhai" farmers' markets, which are not APMC yards and are skipped. Markets that fail a confident geocode are listed as REVIEW and are not added. To ingest AP markets, `INGEST_DISTRICTS` takes `State/District` entries. Quote the value in `.env.local` because of the space: `INGEST_DISTRICTS="Kolar,Chikkaballapur,Bengaluru,Bengaluru Rural,Andhra Pradesh/Annamayya"` (Bengaluru districts added 18 Dec: Bengaluru APMC is the only nearby mandi that reports ragi most days). Madanapalle, Valmikipuram, Mulakalacheruvu, Kalikiri and Angallu are in Annamayya district since the 2022 reorganisation, not Chittoor.

Run of 13 Dec 2026: 86 markets reported our crops in the last 30 days; 6 were added (16 mandis in total). Every point is an Ola geocode, not verified on the ground:

| Market (feed spelling) | District | Point | Road km |
|---|---|---|---|
| Bagepalli APMC | Chikkaballapur | opposite the APMC yard | 69 |
| Madanapalli APMC | Annamayya | Madanapalle town (postcode point); no yard result | 17 |
| B.Kothakota H/Q Angallu | Annamayya | Angallu town; no yard result | 14 |
| Valmikipuram APMC | Annamayya | Valmikipuram Market Yard | 35 |
| Mulakalacheruvu APMC | Annamayya | Agriculture Market Yard | 31 |
| Kalikiri APMC | Annamayya | Tomato Market Yard entrance | 58 |

Not added, because Ola returned no point in the right town even after a second "market yard" query (TODO: pin by hand): Kuppam, Palamaner, Punganur, Guramkonda sub-yard (Ola returned the Valmikipuram yard), and Ramanagara, Channapatna, Kanakapura (district-level points only). "Binny Mill (FF&V) Bengaluru APMC" is the feed name for our existing "Bengaluru APMC" and was not added a second time. Gauribidanur APMC appears in the Chikkaballapur ingest as an unknown market and was not in the discovery window.

Madanapalli tomato traded at a modal ₹1,600–2,400 a quintal on 5–13 Dec 2026, against ₹870–1,000 at Srinivasapur and Kolar, so from Srinivaspur it now ranks first. This is a consistent price gap, not one outlier day.

Commission and market-fee constants (`COMMISSION_PCT`) are Karnataka assumptions and are applied to the AP yards as well. Known approximation.
