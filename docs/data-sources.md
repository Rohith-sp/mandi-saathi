# Data sources

Every external dataset Mandi Saathi uses. Licence entries marked UNVERIFIED have not been checked against the publisher's terms; check before redistributing anything. "Latest date held" is not stored in this file: run the SQL under the table against the production database.

| Source | Publisher | Used for | Update frequency | How we fetch it | Licence | Latest date held |
|---|---|---|---|---|---|---|
| AGMARKNET daily mandi prices, via data.gov.in (resource id in `DATA_GOV_RESOURCE_ID`) | Directorate of Marketing and Inspection, Ministry of Agriculture and Farmers Welfare, published on data.gov.in | `prices` table: modal, min and max price per mandi, crop and day, which every option the farmer hears is built on | Daily, current day only | `npm run ingest` (`scripts/ingest-prices.ts`) from the laptop systemd timer `mandi-ingest.timer`, 18:30 IST. data.gov.in refuses GitHub runner IPs, so `ingest.yml` is manual only | UNVERIFIED. data.gov.in datasets are usually published under the Government Open Data Licence - India (GODL); confirm for this resource | see SQL (prices) |
| AGMARKNET price history, via data.gov.in (resource `35985678-0d79-46b4-9ed6-6f13308a1d24`) | Same | Years of history behind forecasts, backtest and the analytics page | Daily, back to about 2010 | `npm run places -- history` and `scripts/backfill-prices.ts` (cached per day and page; the API rate-limits with HTTP 429); the daily ingest also checks it for gaps | UNVERIFIED (as above) | see SQL (prices) |
| Open-Meteo weather (archive and forecast APIs) | Open-Meteo.com | `weather_daily`: rain and temperature per district, for the spoken rain warning and the FPO weather card | Daily; archive fills to today minus 3 days, forecast the rest | `npm run weather` (`scripts/ingest-weather.ts`), run by the same laptop timer. Never called during a farmer's call | CC BY 4.0, attribution to Open-Meteo required. No API key | see SQL (weather_daily) |
| WDRA registered-warehouse list (Karnataka) | Warehousing Development and Regulatory Authority, Government of India | `warehouses`: names, WDRA registration and locations of KSWC Bangarpet and the two CWC Yeshwanthpur warehouses in reach of Kolar (migrations 0014; KSWC Bangarpet from the reference seed) | Changes when WDRA registers or lapses a warehouse; not tracked | Manual: picked from the downloaded list and seeded by migration. Locations geocoded by hand | UNVERIFIED | none stored (static seed; list download date not recorded) |
| CWC storage tariff, effective 1 Apr 2026 (cewacor.nic.in, `REVISEDstorageTARIFFFY2627.pdf`) | Central Warehousing Corporation | `warehouses.charge_per_qtl_month` for the two CWC warehouses, and the proxy `WAREHOUSE_COST_PER_QTL_MONTH` (migration 0018, CALC_SPEC section 2) | Annual, by circular | Manual: rates read from Annexures I and II and written into migration 0018. KSWC Bangarpet has no public tariff, so it uses the proxy and is marked "fee not confirmed" | UNVERIFIED | none stored (tariff effective 1 Apr 2026) |
| Census 2011 boundaries and villages | Census of India, via a public boundary dataset (see `docs/data-notes.md`) | `villages`: 2,638 places with centroid coordinates, used to turn a spoken village into a point | Static (2011) | `npm run places -- download`, then `npm run seed` | UNVERIFIED | none stored (static) |
| OpenStreetMap APMC yards, via Overpass | OpenStreetMap contributors | Snapping mandi locations to a yard point (`mandis.location`) | Continuous upstream; we fetch once | `npm run places -- download` | ODbL 1.0, attribution and share-alike apply to the derived database | none stored (static) |
| Online store prices (BigBasket, DMart, Swiggy Instamart; via the rozmo.in tracker where store pages refuse automated reads) | Each retailer; tracker is a third party | `retail_prices`: the Prices page's retail-versus-mandi comparison. Not a selling option | Manual, whenever a row is added | `npm run retail:add` (`scripts/add-retail-price.ts`); each row carries its date, source and a note. No scraping | UNVERIFIED. Retailer and tracker terms not reviewed; rows are shown as dated reference prices only | see SQL (retail_prices) |

## SQL for the latest date held

Run in the Supabase SQL editor (read-only):

```sql
-- Prices: newest day per crop, and the age in days (Asia/Kolkata)
select crop_id, max(price_date) as latest_price_date,
       (now() at time zone 'Asia/Kolkata')::date - max(price_date) as age_days,
       count(*) as rows
from public.prices group by crop_id order by crop_id;

-- Weather: newest observed and newest forecast day per district
select district, max(date) filter (where not is_forecast) as latest_observed,
       max(date) as latest_forecast
from public.weather_daily group by district order by district;

-- Retail prices: newest row per crop and store
select crop_id, max(price_date) as latest_price_date, count(*) as rows
from public.retail_prices group by crop_id order by crop_id;

-- Warehouses held (no date column; static seed)
select name, wdra_registered, charge_per_qtl_month from public.warehouses order by name;
```

The same per-crop price freshness is served by `GET /api/health` (`crops.<crop>.latest_price_date` and `age_days`).
