# Environment reference

Keep local values in `.env.local`, deployment values in Vercel environment
settings, and scheduled-job values in GitHub Actions secrets. Never commit
values. Only the two `NEXT_PUBLIC_*` variables below belong in client bundles.

## Website and database

| Variable | Classification | Required for | Consumer / check |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public project URL | Real login/dashboard, data scripts | `lib/supabase/*`, `proxy.ts`; URL from project Connect dialog |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public key, protected by RLS | Real login/dashboard | Browser/SSR client and proxy; never substitute service-role key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server secret | Health, admin scripts, authorized mutations/jobs | Service client; server/Vercel and only jobs that use it |
| `APP_URL` | Public origin | Correct metadata for local/deployed site; job target configuration | `app/layout.tsx` and workflows; set exact intended URL |

Server requests use operator cookies and per-FPO RLS. Missing operator mapping
does not grant access. Production auth URLs must allow
`https://YOUR_APP/auth/callback`; localhost uses the local callback instead.

## Price/reference scripts

| Variable | Classification | Required for / default |
|---|---|---|
| `DATA_GOV_API_KEY` | Secret | Price ingestion, source discovery/history |
| `DATA_GOV_RESOURCE_ID` | Public dataset ID | Current prices; verify ID in `.env.example` against source |
| `DATA_GOV_HISTORY_RESOURCE_ID` | Public dataset ID | Historical source workflows; source constant may provide fallback |
| `INGEST_STATE` | Public config | Ingestion state; use source spelling |
| `INGEST_DISTRICTS` | Public config | Comma-separated target districts; current ingestion supports documented cross-state notation |
| `PLACES_DISTRICTS` | Public config | Optional open-reference discovery override; otherwise ingestion districts |
| `OLA_MAPS_API_KEY` | Secret | Optional `npm run geocode` only, not website runtime |
| `MANDI_CANDIDATES` | Local path | Optional weather script candidate file override |
| `BACKTEST_YEAR` | Public config | Optional backtest year |

These are not needed merely to load/login to the website with an already
populated database. Weather ingestion uses Open-Meteo without an API key.

## Side effects / later end-to-end testing

| Variable | Classification | Required scenario |
|---|---|---|
| `BOLNA_TOOL_SECRET` | Secret | Advice tool and Bolna webhooks; same value in configured header |
| `BOLNA_API_KEY` | Secret | Any outbound callback/pool/loan call |
| `BOLNA_ADVICE_AGENT_ID` | Agent identifier, keep server-side | Missed-call callback |
| `BOLNA_POOL_AGENT_ID` | Agent identifier, keep server-side | Confirming a pool places member calls |
| `BOLNA_LOAN_AGENT_ID` | Agent identifier, keep server-side | Collecting loan details by outbound call |
| `MISSED_CALL_SECRET` | Secret | Protect `/api/missed-call`; do not put real token URLs in shared logs |
| `SMS_GATEWAY_USER` | Secret | SMS Gate sending/status polling |
| `SMS_GATEWAY_PASSWORD` | Secret | SMS Gate sending/status polling |
| `SMS_GATEWAY_URL` | Server URL | Optional; defaults to SMS Gate cloud endpoint in client/status modules; HTTPS required for remote transport |
| `TEST_PHONE` | Private personal data | Optional fallback SMS target; only your authorized test phone |
| `CRON_SECRET` | Secret | Authenticated pool and SMS-status cron routes; configure Actions and server identically |

## Dedicated RLS acceptance (not production credentials)

`npm run accept:rls` uses:

- `RLS_ACCEPT_TEST_PROJECT=true` — explicit test-project confirmation
- `RLS_ACCEPT_PROJECT_URL` — test Supabase URL only
- `RLS_ACCEPT_ANON_KEY` — test public key
- `RLS_ACCEPT_FPO_A_EMAIL` / `RLS_ACCEPT_FPO_A_PASSWORD`
- `RLS_ACCEPT_FPO_B_EMAIL` / `RLS_ACCEPT_FPO_B_PASSWORD`

Both users must already exist and belong to different test FPOs. The command only
reads `sale_requests` and `operators`; it never creates accounts, writes data,
changes RLS, resets passwords or revokes sessions.

**Complete Bolna flow:** website/database group, Bolna tool/API secrets, relevant
agent IDs, SMS credentials, public HTTPS URL, configured real reference/price
data and the gateway phone online. Add missed-call vars only if testing that
entry path. No real voice/SMS checks run as part of website acceptance.

## Deferred Plan B

`.env.example` retains `LYZR_API_KEY`, `LYZR_AGENT_ID`, `LYZR_TOOL_SECRET` and
`VOICE_COOKIE_SECRET` for the proposal in `docs/PLAN_B.md`. Current `app/` and
`lib/` runtime consumers do **not** implement that path; setting these variables
does not enable a working voice page. They are not required for this release's
website tests.

## CLI/CI boundaries

- Supabase access tokens/database password belong to the CLI login/link
  workflow, not browser app variables. Enter tokens through supported CLI
  prompts or secure CI secret storage, not tracked files.
- Website CI uses dummy local configuration for a credential-free build and
  public browser checks. Integration tests require explicitly separate test
  credentials; do not reuse production keys.
- `NEXT_PUBLIC_*` values are compiled into browser output: rebuild after
  changing them. Never log complete environment objects.
