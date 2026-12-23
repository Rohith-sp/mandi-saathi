# API Contracts

All routes are Next.js App Router route handlers under `app/api/`. JSON in, JSON out. Times are ISO 8601 in Asia/Kolkata unless noted.

Auth schemes:
- **Bolna secret:** header `x-api-secret: $BOLNA_TOOL_SECRET`. Used by every route Bolna calls.
- **Cron secret:** header `authorization: Bearer $CRON_SECRET`. Used by scheduled jobs.
- **Operator session:** Supabase Auth cookie. Used by dashboard routes; RLS applies.

Cookie-authenticated website mutations (pool confirmation, loan edits/collection,
weather alerts, and logout) reject a mismatching or opaque `Origin`, or
`Sec-Fetch-Site: cross-site`, with `403 {"error":"invalid_origin"}` before
authorization/data work. Headerless non-browser requests still require normal
session/FPO authorization. This guard does not apply to secret-authenticated
machine webhooks.

Wrong or missing secret → `401 {"error":"unauthorized"}`. Validation errors → `400 {"error":"<code>","detail":...}`. Validate every body with zod.

---

## GET /api/advise (warm-up)

Returns 204, no body, no auth, no DB work. It only boots the function so a farmer's first advice is not a cold start (about 2.4 s cold vs 0.4 s warm, measured 13 Dec 2026). Pinged every 5 minutes by `.github/workflows/keep-warm.yml`, and by `/api/missed-call` before the callback.

## POST /api/advise
Called by the Bolna tool `get_selling_options` during the call.

Auth: Bolna secret.

Request:
```json
{
  "crop": "ragi",
  "quantity_quintals": 15,
  "village": "Mulbagal",
  "taluk": "Mulbagal",
  "district": "",
  "debt_rupees": 20000,
  "quality": "good",
  "days_since_harvest": 3,
  "caller_phone": "+9198XXXXXXXX",
  "call_id": "bolna-execution-id"
}
```
`quality` (`good`, `medium`, `low`), `days_since_harvest` (integer 0 to 365) and `debt_rupees` (≥ 0; 0 means no debt) are required. A missing, empty (`""`, `"None"`) or unrecognised value returns 200 `{ "status": "needs_clarification", "field": "<name>" }`, checked in that order after the crop and before the village lookup, so the agent asks again. Quality picks the price (good = max, medium = modal, low = min; CALC_SPEC section 8). Days since harvest removes options that outlast the crop's shelf life (CALC_SPEC section 9). Supported crops: ragi, tomato, mango (`crops.active`); tur is refused as `unsupported_crop`.

`caller_phone` and `call_id` come from Bolna call context (verify the variable names in Bolna docs). Optional `taluk` and `district` narrow the village lookup; `""`, `"None"` and `"null"` count as absent.

Village lookup (`village_candidates`, migration 0007, + `resolveVillage`):
- One exact name match (case-insensitive) → that village. Rows with the same name in the same district within 5 km are one town (polygons plus its HQ point); the HQ point wins.
- Several exact matches in different places → `needs_clarification` / `village`.
- No exact match → a near-miss spelling is accepted only with a `taluk` or `district`, when it clearly beats the runner-up (trigram or Kannada consonant-skeleton match, e.g. Mulbagilu → Mulbagal). Without a hint it is never accepted.

Response 200 (status `ok`):
```json
{
  "status": "ok",
  "request_id": "uuid",
  "crop": "ragi",
  "quantity_quintals": 15,
  "options": [
    {
      "id": "sell_far_pooled",
      "label": "Shared truck to Chintamani",
      "mandi": "Chintamani",
      "distance_km": 55,
      "net_rupees": 33015,
      "say_amount": 33000,
      "confidence": "high",
      "price_date": "2026-12-01",
      "price_age_days": 1,
      "pool_basis": "observed",
      "spoken": true
    },
    {
      "id": "store_loan",
      "label": "Store in FPO warehouse, take loan, sell in about a month",
      "net_range": { "p10": 26866, "p50": 29499, "p90": 31254 },
      "say_amount": 29500,
      "confidence": "low",
      "loan_rupees": 22500,
      "loan_eligible_alone": false,
      "requires_pool": true,
      "spoken": false
    }
  ],
  "pool_available": true,
  "quality": "good",
  "days_since_harvest": 3,
  "freshness_note": null,
  "storage_note": {
    "warehouse": "KSWC Bangarpet",
    "distance_km": 10,
    "loan_rupees": 22500,
    "interest_rupees": 131,
    "storage_charge_rupees": 378,
    "storage_charge_confirmed": false,
    "pool_qty_for_loan": 67,
    "loan_eligible_alone": false,
    "loan_covers_debt": true,
    "say": "..."
  },
  "debt_note": { "gap_per_qtl": 274, "best_option_id": "sell_far_pooled" },
  "rain_note": null,
  "sms_queued": true
}
```

Other statuses (still HTTP 200 so the agent can speak them):
```json
{ "status": "unsupported_crop", "supported_crops": ["ragi","tomato","mango"] }
{ "status": "needs_clarification", "field": "village" }
{ "status": "needs_clarification", "field": "quality" }
{ "status": "no_price" }
{ "status": "off_season", "crop": "mango" }
{ "status": "temporary_error" }
```

`temporary_error`: a database error while resolving the village or loading prices, forecasts, pool or warehouse data. Returned as 200 instead of a 500 so the call does not break; the agent apologises and asks for a missed call later.

`off_season`: the crop has season months (mango, April to August) and there is no fresh price outside them. In season with no price it stays `no_price`. The agent says the crop is not in season and ends the price talk.

`storage_note` is present whenever the crop is storable and a WDRA warehouse is in reach, with or without a forecast; otherwise `null`. It never changes the ranking and carries no advice. `freshness_note` is `{ days_since_harvest, shelf_life_days, removed_option_ids }` when a shelf-life crop had options removed, else `null`. `rain_note` is `{ district, heavy_rain_dates, total_mm, say }` when the district has a day of 64.5 mm or more in the next 7 days of stored forecast, else `null`; it never changes the ranking (CALC_SPEC section 11).

Side effects: upsert `farmers` by phone, insert `sale_requests` (inputs, `quality`, `days_since_harvest`, full response JSON including `storage_note`), send one Kannada advice SMS after building the response (failure logged, never thrown). There is no English advice SMS. SMS kinds in `sms_log`: `advice`, `loan`, `pool_confirm`, all Kannada only.

`store_loan` is available for storable crops with a forecast and a reachable WDRA-marked warehouse. Its `warehouse` and `distance_km` identify the facility and the estimated one-way road distance.

Latency budget: p95 < 1.5 s. No calls to data.gov.in or Open-Meteo here.

---

## POST /api/bolna/call-complete
Bolna post-call webhook. Carries the extraction results.

Auth: Bolna secret in the `x-api-secret` header (set in the agent's webhook Headers JSON). A `?token=` query param is not accepted.

Native execution webhook (legacy `execution_id` and `telephony_data.duration` also accepted):
```json
{
  "id": 12345,
  "status": "completed",
  "conversation_duration": 142,
  "extracted_data": { "pool_interest": "yes" },
  "telephony_data": { "to_number": "...", "from_number": "...", "duration": 142 }
}
```
Behaviour: acknowledge intermediate statuses without updating records. At a terminal status, find `sale_requests` by `call_id` equal to the execution ID, set `pool_interest` (`yes`→true, `no`→false, `not_asked`→null), set `loan_interest` (`yes`, `no`, `not_asked`), and store the duration if provided. On `loan_interest = yes`, when the request's saved response has a `storage_note` and the farmer has a phone, send one Kannada loan SMS (kind `loan`: crop, quantity, warehouse, loan, interest, storage charge (marked "not confirmed" with the amount as an estimate unless `storage_charge_confirmed` is true; rows saved without the flag count as unconfirmed), and the pooling line when `loan_eligible_alone` is false). Sent once per request; a failed send is logged and the webhook still returns 200. Unknown execution ID returns 200.

Response: `200 {"ok":true}`.

---

## POST /api/cron/pools
Runs the pooling job. Called by GitHub Actions every 3 hours (Vercel Hobby crons are daily only).

Auth: Cron secret.

Behaviour (see ARCHITECTURE §Pooling and CALC_SPEC 4.5 for the warehouse pool rule): group open requests, insert `pools` with status `proposed` and `pool_members` with response `pending`. Idempotent: a request already in a non-cancelled pool is skipped.

Response: `200 {"created": 2, "skipped": 5}`.

---

## POST /api/pools/[id]/confirm
Operator confirms a proposed pool from the dashboard.

Auth: Operator session; pool must belong to operator's FPO (checked by RLS and explicitly).

Request:
```json
{ "pickup_date": "2026-12-05", "pickup_place": "Mulbagal bus stand", "vehicle_note": "Tata 407, KA-07-XXXX" }
```
Behaviour: set pool `status = confirming`, save details, for each member call Bolna outbound API with the pool-confirmation agent and `user_data` (pool id, member id, crop, qty, date, place). Rate-limit to 1 call/second.

Response: `200 {"calls_started": 6}`.

---

## POST /api/bolna/pool-response
Tool called by the pool-confirmation agent when the member answers.

Auth: Bolna secret.

Request:
```json
{ "pool_member_id": "uuid", "answer": "yes" }
```
Behaviour: update `pool_members.response`; if yes, send confirmation SMS; when no members are pending, set pool `status = confirmed` (≥1 yes) or `cancelled`.

Response: `200 {"ok":true}`.

---

## POST /api/missed-call

Missed-call callback trigger. A farmer rings a number and hangs up; the telephony provider (Exotel, Knowlarity, Twilio) or the gateway-phone relay calls this route, and Bolna calls the farmer back with the advice agent (`BOLNA_ADVICE_AGENT_ID`).

Auth: `MISSED_CALL_SECRET` in `x-api-secret` or `?token=` (providers rarely set headers). `GET` is also accepted because some providers only send GET.

Caller number: JSON, form or query field, first match of `phone`, `CallFrom`, `From`, `from`, `caller`, `caller_id`, `caller_number`, `customer_number`, `number`, `mobile`. Normalised to `+91XXXXXXXXXX`.

Responses: `200 {ok:true}` at once (the call is placed after the response), `400 invalid_caller`, `401 unauthorized`. A callback that is skipped or fails still returns 200, so the provider never retries into a loop.

Limits (`MISSED_CALL_LIMITS` in `lib/missed-call.ts`, enforced atomically by `claim_missed_call()` in migration 0009): one callback per number per 10 minutes, 3 per number per day, 100 in total per day. Outcomes are in `missed_calls` (`placed` / `failed`).

## Plan B routes (planned, not built)
Browser voice fallback via Lyzr; design in `docs/PLAN_B.md`. Contracts are fixed when built.

| Route | Auth | Does |
|---|---|---|
| `POST /api/voice/otp/start` | per-phone + per-IP rate limit | Send a 6-digit code to `{ phone }` via the SMS gateway; store only its HMAC |
| `POST /api/voice/otp/check` | code, max 5 tries | On match set HttpOnly signed cookie `{ phone, exp }` (15 min) |
| `POST /api/voice/session` | verified-phone cookie | Lyzr `sessions/start` with `caller_phone`, `call_id`; returns `{ url, token, roomName }` |

`/api/advise` is unchanged; Lyzr calls it as a custom tool with its own secret (`LYZR_TOOL_SECRET`).

---

## GET /api/health
No auth. Returns `{ "ok": true, "latest_price_date": "2026-12-01" }` so you can see at a glance whether ingestion is running.

---

## Scheduled scripts (not HTTP)

| Script | Schedule (GitHub Actions) | Does |
|---|---|---|
| `scripts/ingest-prices.ts` | daily 18:30 IST | Pull data.gov.in for target state/district/crops, clean, upsert `prices` |
| `scripts/compute-forecasts.ts` | weekly Sunday | Recompute `forecasts` from `prices` history |
| `scripts/backfill-prices.ts` | manual | Load AGMARKNET CSV exports into `prices` |
| `curl /api/cron/pools` | every 3 h | Pooling job |

### data.gov.in source
Dataset "Current Daily Price of Various Commodities from Various Markets (Mandi)". Resource id (verify on the dataset page): `9ef84268-d588-465a-a308-a864a43d0070`.
```
GET https://api.data.gov.in/resource/<id>?api-key=$DATA_GOV_API_KEY&format=json&limit=1000
    &filters[state]=Karnataka&filters[district]=Kolar&filters[commodity]=Ragi (Finger Millet)
```
Fields: state, district, market, commodity, variety, grade, arrival_date (dd/mm/yyyy), min_price, max_price, modal_price. This endpoint gives only the current day.

History: the "Variety-wise Daily Market Prices Data of Commodity" resource (`35985678-0d79-46b4-9ed6-6f13308a1d24`, same key) has every day back to ~2010 and is updated daily; fields are capitalised (`Arrival_Date`, `Market`, ...). `npm run places -- history` turns it into `data/backfill/*.csv` for `npm run backfill`. Ask for small pages (`limit` ≤ 100): 500+ can hang for minutes.

Daily ingestion also checks the history feed for each IST date within the advice staleness window. History fills missing mandi/crop/date keys, and the daily feed takes precedence on duplicates. History accepts a unique normalized market name within the same district when an exact match is missing. A partial fetch or write failure is reported after writing the successful batches.

Cleaning rules: map commodity names to crop ids (`crop_aliases` table); parse dates as IST; drop rows where modal is outside [min, max] or any price ≤ 0; one row per (mandi, crop, date) keeping the highest arrivals or the first seen.
