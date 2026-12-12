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
- [x] **T3.4 README + deck update.** Architecture image, how to run, test results, backtest coverage. [Demo deck](mandi-saathi-demo.pptx).
- [ ] **T3.5 Submit by 12 Dec.** 13 Dec is buffer.

## Cut order if late

1. Leave storage-loan advice for the follow-up pilot.
2. Omit map and forecast screens from the recording if time is tight.
3. Capture any verified phone and dashboard steps. Use the labeled API and pooling rehearsal for hosted steps that are still blocked.
