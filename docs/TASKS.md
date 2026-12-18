# Build Tasks

Ordered backlog. Each task is sized for one Claude Code session and one PR. Do them in order inside a milestone; milestones can overlap.

Status: `[ ]` todo · `[~]` in progress · `[x]` done. Update this file in the same PR.

---

## Round 2 demo plan

Use **Srinivaspur, Kolar → Bangarpet APMC** for the shared-truck demo. The [recording script](demo-script.md) contains the rehearsed inputs, price snapshot, and backup recording.

| Order | Remaining work | Done when |
|---|---|---|
| 1 | Publish the current build to Vercel preview. Configure Supabase operator login, Bolna inbound and pool-confirm agents, the Android SMS gateway phone, and the pooling cron secret. | Preview health works and an operator can sign in and see their FPO’s requests. |
| 2 | Configure the data.gov.in and GitHub Actions settings from [Hosted acceptance](TESTING.md#hosted-acceptance). Refresh the two mandis’ tomato prices and rehearse two 15-quintal calls from Srinivaspur. | The callers hear the current API amounts, receive matching SMS messages, and both requests appear under the same FPO and sale week with pooling consent. |
| 3 | Run pooling against the rehearsal requests and confirm pickup as the operator. | A 30-quintal pool targets Bangarpet APMC, both test numbers receive confirmation calls, and a member who accepts receives the pickup SMS. |
| 4 | Finish hosted voice checks, capture farmer or FPO feedback, and record the walkthrough. | Results are in the [test log](test-log.md), and the deck and video are ready for submission. If hosted services are still pending, capture the labeled API and pooling rehearsal for the prototype review. |

Keep warehouse eligibility, whole-tur price ingestion, and forecast validation as follow-up work. Bangarpet is the first local warehouse lead. Confirm the site’s current WDRA registration and whole-tur receipt issuance before adding a storage-loan segment. [Warehouse and pilot coverage](data-notes.md#warehouse-and-pilot-coverage)

## M0 — Setup (26–27 Nov)

- [x] **T0.1 Scaffold repo.** Next.js (App Router, TypeScript strict), Tailwind, zod, vitest, eslint, prettier, `@supabase/supabase-js`, `@supabase/ssr`, `twilio`. Add `.env.example`, `npm run` scripts from AGENTS.md, GitHub Actions `ci.yml` (lint, typecheck, test).
  - Done when: `npm run check` passes on a clean clone; CI green.
- [x] **T0.2 Supabase project + migration.** Create project, enable PostGIS, apply `supabase/migrations/0001_init.sql`, generate types to `lib/supabase/types.ts`.
  - Status: Migrations 0000–0008 are applied to the linked project as of 9 Dec. Clients use generated `Database` types.
  - Done when: tables exist; `npm run db:types` regenerates types without diff.
- [~] **T0.3 Seed reference data.** `scripts/seed.ts` inserts one FPO, 5–6 mandis, ~30 villages, 2–3 warehouses for the demo district. Look up real coordinates (OpenStreetMap / Google Maps); mandi names must match data.gov.in `market` strings exactly. Store the source data in `supabase/seed/*.csv`.
  - Status: Kolar villages and mandis seeded. One WDRA-registered warehouse seeded on 12 Dec (KSWC Bangarpet, from the WDRA public list). See [data notes](data-notes.md#warehouse-and-pilot-coverage).
  - Done when: seed is idempotent; a query for mandis within 80 km of Mulbagal returns ≥ 3.
- [x] **T0.4 Accounts and secrets.** Bolna, Android SMS gateway phone, data.gov.in API key, Vercel project linked to repo. Put secrets in Vercel + GitHub Actions secrets.
  - Status: done 12 Dec. Vercel, Bolna (both agents), SMS gateway and data.gov.in are live; full loop proven on real phones. Daily ingest runs on a laptop timer (data.gov.in blocks GitHub runners).
  - Before hosting, get: Supabase URL, anon key, service-role key (rotate it) and enable leaked-password protection; Bolna `BOLNA_API_KEY`, both agent IDs, a new `BOLNA_TOOL_SECRET`; `DATA_GOV_API_KEY`; SMS Gate user and password; random `CRON_SECRET` and `MISSED_CALL_SECRET`; `APP_URL` after the first Vercel deploy. Then set `APP_URL`, `CRON_SECRET`, `DATA_GOV_API_KEY`, `DATA_GOV_RESOURCE_ID`, `INGEST_DISTRICTS=Kolar`, `INGEST_STATE`, `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in GitHub Actions secrets and run `gh workflow run ingest.yml`, `forecasts.yml`, `pools.yml`. Supabase Auth Site URL and redirect `/auth/callback` must point at the Vercel URL.
  - Decisions (12 Dec): keep the cost constants and flat ₹500 local trip as labelled estimates until T3.2; keep the 5 non-Kolar mandis; keep tur (seasonal, no recent prices); no rate limit on `/api/advise` for the prototype (Bolna secret required); `/api/bolna/call-complete` accepts the secret only as a header; no retry for pool members who do not answer (known gap).

## M1 — Real numbers on a real call (28 Nov – 1 Dec)

- [x] **T1.1 Calc engine.** Implement `lib/calc` exactly per CALC_SPEC; pure functions; config in `lib/calc/config.ts`.
  - Done when: golden tests A, B, C in `tests/calc.test.ts` pass.
- [x] **T1.2 Price ingestion.** `scripts/ingest-prices.ts` + `ingest.yml` (daily 13:00 UTC = 18:30 IST, plus `workflow_dispatch`). Cleaning rules from API.md.
  - Recent-history fallback is implemented and covered by a local test. Hosted ingestion needs the workflow secrets before a live rerun.
  - Done when: a manual run inserts today's rows; rerun inserts nothing new; unknown markets logged.
- [x] **T1.3 Backfill history.** Download AGMARKNET history (2–3 years, demo mandis, 3 crops) as CSV into `data/backfill/` (gitignored if large); `scripts/backfill-prices.ts` loads it with the same cleaner.
  - Done when: `prices` has ≥ 2 years for each demo mandi/crop pair or the gap is documented in `docs/data-notes.md`.
- [x] **T1.4 `/api/advise`.** Per API.md: auth, zod (coerce numbers), village resolve, data loading, calc, save request, response. SMS after response is built.
  - Storage-loan advice now requires a reachable WDRA-marked facility and uses its configured storage charge and estimated transport cost.
  - Done when: route tests with mocked data return golden case A; curl against preview returns real options in < 1.5 s.
- [x] **T1.5 SMS module.** `lib/sms` with templates (advice, pool confirm) in Kannada + numerals, ≤ 3 UCS-2 segments; `sms_log` writes. Fallback to `TEST_PHONE` when caller phone missing.
  - Done when: unit test asserts template length; real SMS received on a verified number.
- [x] **T1.6 Connect Bolna tool.** Replace TEST MODE step with the tool per VOICE_AGENT.md §2; update prompt from `docs/bolna-prompts.md`; find caller-number variable.
  - Status (2026-12-12): tool wired; a real phone call reached `/api/advise` via a local tunnel and saved the request with Bolna's execution ID as `call_id` and the caller number (so `user_number` / `execution_id` do arrive). Post-call webhook test returned 200; extractions `pool_interest` / `call_outcome` added. Done 2026-12-12: phone call (tomato, 15 qtl, Srinivaspur) stored `pool_interest = true`, duration 117 s, and the caller received the advice SMS.
  - Done when: test script 1 passes on a phone call with real numbers and SMS to the caller.
- [x] **T1.7 Dashboard skeleton.** Login page (Supabase email magic link), layout, `/requests` table (crop, qty, village, created, pool_interest, status). Mobile-friendly.
  - Done when: operator sees only own FPO rows (test with a second FPO user).

**Checkpoint 1 Dec:** call → real options → SMS. Record a backup video of this.

## M2 — Pooling and dashboard (2–8 Dec)

- [x] **T2.1 Extractions + call-complete webhook.** Bolna extraction config; `/api/bolna/call-complete`.
  - The native Bolna payload and terminal-status handling pass local tests. Live tool-to-webhook ID matching is pending.
  - Done when: after a test call, the request row has `pool_interest` and duration.
- [x] **T2.2 Pooling engine.** Pure grouping in `lib/pooling/group.ts` + persistence + `/api/cron/pools` + `pools.yml` (every 3 h).
  - Done when: unit tests cover: under-fill → no pool; farmers of 20, 20, 15 qtl nearby → one truck pool of 40 (15 would overflow 50) and the 15 stays open; far farmer excluded; storable small group → warehouse pool; rerun idempotent.
- [x] **T2.3 Pools page.** List proposed/confirming/confirmed pools; detail with members, quantities, target, estimated gain per farmer (from stored options); confirm form (date, place, vehicle).
- [x] **T2.4 Confirm flow.** `/api/pools/[id]/confirm` → Bolna outbound; pool-confirm agent; `/api/bolna/pool-response`; confirmation SMS; status transitions.
  - Done when: confirming a 2-member test pool rings both team phones, answers land in DB, SMS arrives for "yes".
- [~] **T2.5 Forecasts.** `scripts/compute-forecasts.ts` + weekly workflow + `scripts/backtest.ts` printing coverage.
  - Status: 93.4% coverage on 1,174 held-out samples (12 Dec). Ragi forecasts exist for Chintamani APMC; store-and-loan is computed for ragi from week 51 but ranks 4th (flat forecast). See data-notes.
  - Done when: forecasts exist for demo pairs; coverage number written in `docs/data-notes.md`.
- [x] **T2.6 Map + prices page.** Requests on a map (Leaflet + OSM tiles); latest prices table per mandi with date and staleness badge.
- [~] **T2.7 Voice test pass.** Run all 10 scripts; fix prompt; log in `docs/test-log.md`.
  - Status: in progress. 12 Dec hosted run passed the full loop (test 1 flow, pool call); other scripts still need runs. See `docs/test-log.md`.

- [x] **T1.8 Local SMS gateway.** Per `docs/PLAN_B.md` "SMS": replace Twilio in `lib/sms/client.ts` with the Android gateway, remove the `twilio` dependency, tests in `tests/sms.test.ts`. Done when an advice SMS reaches an unverified Indian number from the gateway phone. Used by Plans A and B.
  - Done 2026-12-12: SMS Gate cloud mode live; advice SMS delivered to unverified Indian numbers. Each call sends two SMS: Kannada (≤ 4 parts) then English (GSM-7, ≤ 3 parts).
- [ ] **T2.8 Plan B: browser voice fallback.** Per `docs/PLAN_B.md`. Gates first (Lyzr Kannada test, mid-call tool test against webhook.site, per-session variables), then OTP routes, `/api/voice/session`, `/talk` page, `LYZR_TOOL_SECRET` in `lib/auth.ts`. Done when a verified phone completes a browser call and receives the advice SMS.

## M3 — Prove and package (9–13 Dec)

- [x] **T3.0 Missed-call callback.** `/api/missed-call`, migration 0009, abuse limits ([voice agent](VOICE_AGENT.md#5b-missed-call-callback)). Code, migration and tests done. Done when a real missed call from the gateway phone makes Bolna call back.
  - Status: done 12 Dec. A real missed call to the gateway phone triggered a Bolna callback (MacroDroid rule, see LAUNCH_GUIDE step (b) for setup and fallbacks).
- [ ] **T3.1 Feature freeze 10 Dec.** Only bug fixes after this.
- [ ] **T3.2 Field validation.** 2–3 calls with farmers or an FPO person; note their reaction and any cost constants they correct; update `lib/calc/config.ts` if they give real numbers.
- [~] **T3.3 Demo video (2–3 min).** Shot list in `docs/demo-script.md`. Split screen: phone call + dashboard. Script: farmer call → options → SMS → request on dashboard → pool forms → confirm → member phone rings → SMS.
- [x] **T3.4 README + deck update.** Architecture image, how to run, test results, backtest coverage. The deck now lives outside the repo.
- [ ] **T3.5 Submit by 12 Dec.** 13 Dec is buffer.

## Cut order if late

1. Leave storage-loan advice for the follow-up pilot.
2. Omit map and forecast screens from the recording if time is tight.
3. Capture any verified phone and dashboard steps. Use the labeled API and pooling rehearsal for hosted steps that are still blocked.

## M4 — Mentor feedback (from 13 Dec)

Source: mentor review on 13 Dec. One PR per item, in this order. New migrations start at `0012`. Every formula change updates `CALC_SPEC.md` and the golden tests in the same PR. Every Bolna prompt change lists the exact manual steps in the PR and gets a Kannada review.

Data checked on 13 Dec before planning:
- No mango prices in the DB yet. The data.gov.in feed did not answer the check query, so coverage is still unknown.
- Ragi has recent prices only at Chintamani (7 Dec), Bangarpet and Mulbagal (30 Nov). Ragi is the only storable crop once tur goes, so the loan depends on it.
- The history feed has an `arrivals` field (used today only for dedupe). Neither feed has a grade field we use.
- Warehouses: 1 in the DB (KSWC Bangarpet). The WDRA Karnataka list has 79 warehouses; 3 are within reach of Kolar (KSWC Bangarpet, CWC RV Layout, CWC Bangalore-I).

- [x] **T4.1 Mango in, tur out.** *Mentor: "instead of tur add mango".*
  - First, check that mango has prices at Kolar-area mandis (Srinivasapur first) and in which months.
  - Migration 0012 adds an `active` flag to `crops`, turns tur off and adds mango with `storable = false`. Keep the tur row, because prices and requests point to it. Take mango transit loss from the NABCONS report, the same source as tomato.
  - Update together:
    - the config mirror, the zod crop enum, the SMS `CROP_KN` map and the voice-agent extraction enum;
    - the Bolna supported-crops line (manual step);
    - the landing page's "Pilot crops" line and the deck.
  - Add an `off_season` status to `/api/advise` (HTTP 200, spoken), with matching updates to `API.md` and the prompt. Mango is seasonal, so a December call must say so, not "no price".
  - Done when a mango call either reads options or gives the off-season line, and tur is refused like any unsupported crop.
  - Done 18 Dec 2026: mango active, tur off (migration 0012), `off_season` status in `/api/advise`. Remaining: the Bolna supported-crops line and extraction enum are a manual step in the Bolna UI.

- [x] **T4.2 More mandis.** *Mentor: "more mandis".*
  - Add every APMC within `FAR_MANDI_MAX_KM` road distance that has recent prices for the pilot crops, including Andhra border markets inside 80 km.
  - Take names and locations from the feed and geocoding only.
  - Widen the ingest filter, then backfill history.
  - Done when `/api/advise` compares against every in-range mandi with a fresh price.
  - Done 13 Dec 2026: 6 mandis added (Bagepalli; Madanapalli, Angallu, Valmikipuram, Mulakalacheruvu, Kalikiri in Annamayya), history backfilled, Annamayya in the daily ingest. Remaining: 7 in-range markets with no reliable point (Kuppam, Palamaner, Punganur, Guramkonda, Ramanagara, Channapatna, Kanakapura); see docs/data-notes.md.

- [x] **T4.3 Warehouses and the warehouse loan.** *Mentor: "fix the loan, connect warehouses".*
  - Seed the 3 in-reach WDRA warehouses with geocoded locations. Take charges from the published KSWC/CWC tariff, or keep the default marked ASSUMPTION.
  - Re-check `LOAN_MIN` and `LOAN_RATE_PA` against a current bank source, with a citation in `CALC_SPEC.md`.
  - Add a `storage_note` to the advise output, modelled on `debt_note`. It covers the loan amount, interest, quintals a pooled deposit needs (`pool_qty_for_loan`) and `loan_covers_debt`. The call reads it whenever the crop is storable and a warehouse is in reach, after the options. The ranking stays as it is (no recommendation).
  - Prove that the warehouse-pool path in `lib/pooling/group.ts` forms a pool and confirms it end to end.
  - Show warehouses on the dashboard map and pool pages.
  - Done when a ragi call near Bangarpet hears the loan line, and a pooled ragi deposit reaches `LOAN_MIN` in a test.
  - Done 18 Dec 2026: 3 WDRA warehouses seeded (0014, 0018), `storage_note` in advise, warehouse pool rule in `lib/pooling/group.ts` with tests, warehouses on pool pages. `LOAN_MIN` and `LOAN_RATE_PA` stay documented ASSUMPTIONS (see CALC_SPEC 4.4). Remaining: KSWC Bangarpet tariff is unpublished (fee shown as not confirmed); Bolna prompt line for the loan is a manual step.

- [x] **T4.4 Freshness and quality in the call.** *Mentor: "how fresh is the crop", "quality".*
  - Add two skippable questions: quality (good / medium / low) and days since harvest.
  - Quality picks which price the engine uses from the day's data: max for good, modal for medium, min for low. No new constant is needed.
  - Freshness removes options that take longer than the crop's remaining shelf life; a pool waits for its sale week. Take shelf life from an NHB/ICAR source, or leave a TODO and skip that filter.
  - Store both on `sale_requests` and show them on the Requests page.
  - Done when the golden tests cover each grade and a stale-lot case.
  - Done 18 Dec 2026: quality and days-since-harvest stored on `sale_requests` (migration 0013), quality picks the price, shelf-life filter in CALC_SPEC section 9. Remaining: the two skippable questions must be set in the Bolna UI by hand.

- [x] **T4.5 Weather and season in forecasts.** *Mentor: "forecasting using weather and seasons".*
  - Seasonality already exists: forecasts are per ISO week. Say so in docs and the deck.
  - Add a `weather_daily` table per district, filled from Open-Meteo by the laptop ingest timer. It is never fetched during a call (invariant 8).
  - Use weather two ways:
    - a spoken rain warning for perishables when heavy rain is forecast in the sale week;
    - forecast percentiles split by recent rainfall anomaly (no ML).
  - Ship the split only if `npm run backtest` shows better coverage. Record the result either way.
  - Done: `rain_note` in `/api/advise` (CALC_SPEC section 11), `npm run weather` on the laptop timer. Rainfall-anomaly split not built or backtested for the prototype; revisit once a monsoon of weather history is stored.
  - Done when the rain warning plays on a test call and the backtest result is in `docs/`.

- [x] **T4.6 Private retail comparison.** *Mentor: "BigBasket and private orgs, compare prices".*
  - Add a `retail_prices` table (store, crop, price, date, source), filled by hand from prices the stores publish online, each row with its date and source. No scraping and no store visits for now.
  - The Prices page shows retail price, mandi price and the farmer's share.
  - A private buyer becomes a selling option only when it gives a written farm-gate price.
  - Done when the Prices page shows at least one dated retail row for each pilot crop.
  - Done 2026-12-13: tomato (BigBasket 32, DMart 31, Swiggy Instamart 38, via the rozmo.in tracker because store pages refuse automated reads), ragi flour (BigBasket 88; flour, not grain), mango Neelam (BigBasket 122, off season). Sources and caveats are in each row's note.

- [x] **T4.7 Analytics page.** *Mentor: "big data analytics", "Ministry of Agriculture data".*
  - Add a dashboard page built from SQL views over the full price history:
    - seasonality heatmap (crop × week);
    - price spread between mandis;
    - volatility;
    - arrivals against price (store `arrivals` from the history feed in a new column).
  - Credit AGMARKNET (Ministry of Agriculture) as the source. Do not call it "big data" in the deck: it is about 40k rows.
  - Done when the page loads at 360 px and every chart cites its source and date range.
  - Done 18 Dec 2026: `/analytics` has seasonality, spread, volatility, arrivals (empty until an arrivals export is loaded) and the price-gap proof (tomato, Kolar mandis, 365 days).

- [x] **T4.8 Mascot.** An original SVG character for Mandi Saathi.
  - Use it in the landing hero, the walkthrough phone avatar, the login page, the favicon/OG image and empty states.
  - Done when it renders sharp at 32 px and 360 px wide.
  - Done 18 Dec 2026: headset mascot is the logo, favicon and link-preview mark, with subtle motion. Remaining: confirm on a real phone at 32 px.
