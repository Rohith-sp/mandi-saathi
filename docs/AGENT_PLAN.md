# Agent plan: hardening pass (2026-12-01)

Four review agents audited the repo and four fixer agents fixed their areas. One fixer ran per area, on separate files.

Status: all fixes are applied. `npm run check` passes (real ESLint rules, typecheck, 107 tests) and `next build` passes. **Not committed. Migrations 0004–0006 are not applied.**

## What changed

| Area | Migration | Fixes |
|---|---|---|
| Calc and `/api/advise` | `0005_advise_rpcs.sql` | **Village lookup:** geography came back as WKB, so every village resolved to 0,0 and returned `no_price`. It now goes through the `resolve_village` RPC. **Inserts:** `sale_requests` inserts sent GeoJSON and always failed; they now use EWKT. **Dates:** the ISO week was off by one. **Missing RPC:** `open_requests_near` was absent; it now exists with `st_dwithin`. **Confidence:** the rule is fixed. **Response:** all options are returned with a `spoken` flag. **Latency:** 8–11 sequential DB round trips are now 2. Writes and SMS run in `after()`. **Retries:** each `call_id` maps to a stable `request_id` (UUIDv5), so retries are idempotent. **Farmer upsert:** a single statement that never sets fields to null. |
| Pooling, Bolna and SMS | `0004_pooling_atomic.sql` | **Pool creation:** the `create_pool_atomic` RPC prevents races and double pooling. **Confirm:** a guarded transition that returns 409 `pool_not_proposed`. **Webhooks:** idempotent. **`no_answer`:** implemented. **Call loop:** runs in `after()`. **Grouping:** groups by FPO; the target is the far mandi with the best pooled net. **Queries:** bounded SQL. **SMS:** Twilio messages are never logged; templates use `name_kn`. |
| Dashboard, auth and RLS | `0006_rls_hardening.sql` | **RLS:** enabled on 6 tables. Before this, an operator could reassign their own FPO and read another FPO's data. **Login:** PKCE `/auth/callback` with a safe `next`, and `shouldCreateUser:false`. **Indexes:** added. **Prices:** `latest_prices` view. **Requests list:** paginated. **Logout:** POST only. **Auth calls:** `getUser` cached per request. **Layout:** works at 360 px. **Errors:** `error.tsx` added. |
| Scripts and workflows | none | **Pagination:** reads past the 1000-row cap. **Backtest:** fixed key bug and held-out evaluation. **Upserts:** deduped and batched. **Fetch:** retry and timeout. **Cleaner:** one shared `lib/ingest/clean.ts`. **Workflows:** `curl -f`, concurrency groups and timeouts. |
| Final pass | none | Real ESLint rules (was `rules: {}`). Fixed a `SelectScrollDownButton` bug that dropped its props. `ROAD_FACTOR` moved to config. |

## Human steps (in order)

1. Review the diff and commit one commit per area. Add no co-author trailer.
2. If the remote DB has PostGIS in `public` from the original 0001, run `supabase migration repair` first.
3. Apply 0004, 0005 and 0006 with `supabase db push`. Then run `npm run db:types` and remove the `TODO: regenerate types` casts.
4. Supabase Auth: add `<site>/auth/callback` to the redirect allow-list.
5. Bolna: point the pool-confirm agent's post-call webhook at `/api/bolna/call-complete?token=…`. Verify the execution-id field name.
6. Allow writing `tests/clean.test.ts` (it was blocked by permissions; the content is ready).
7. Rerun `npm run forecasts`. Past forecast weeks were stored with the off-by-one ISO week.

## Next (product)

1. **Seed data.** Seed real Kolar-area mandis, villages and warehouses using exact data.gov.in `market` strings. `reference.json` has only Hubballi, about 400 km away.
2. **Price data.** Set `INGEST_DISTRICTS` to districts with data. Run ingest, backfill, forecasts and backtest, and write the held-out coverage to `docs/data-notes.md`.
3. **Deploy.** Deploy to Vercel and set the secrets in Vercel and GitHub Actions.
4. **Voice tests (T2.7).** Run the 10 scripts and log the results in `docs/test-log.md`.
5. **Map (T2.6).** Add a Leaflet map; it is currently a table only.
6. **Docs.** Sync the `docs/TASKS.md` checkboxes. Correct `PROGRESS.md`: T0.2, T0.4 and T2.7 are blocked, not done. Update `README.md`, which still says "no code yet".
7. **PRD question.** Warehouse pools need prices of at least about ₹4,445/qtl (50 qtl cap × 0.75 LTV vs the ₹1 lakh minimum), so they almost never form. Decide the intended behaviour.
8. **Release.** Feature freeze 10 Dec, then the demo video (T3.3), then submit by 12 Dec.

## Lyzr credits ($100, Team Quantum Pickles)

Do not commit the credit code, and do not put it in `.env.example`. If an API key is needed, it goes in `.env.local`, Vercel and GitHub secrets only.

What Lyzr Agent Studio offers, per its docs:
- Agents built in a no-code studio and exposed through a REST API (inference, knowledge bases and tools).
- Voice agents over Twilio, Telnyx or Plivo.
- RAG, knowledge-graph and text-to-SQL knowledge bases.
- Multi-agent flows (SuperFlow).

Our rules first: the LLM never computes numbers (invariant 1), the live call reads only our database (invariant 8), and AGENTS.md says "no LLM calls in the backend for the prototype". PRD §11 #1 says to use Lyzr only where it fits, without restructuring.

| Use | Fits our rules? | Value | Effort |
|---|---|---|---|
| **A. Simulated Kannada farmer caller for T2.7.** A Lyzr agent with a persona and test-script knowledge base plays the farmer. It runs the 10 voice scripts against our Bolna number and checks the spoken numbers against the `/api/advise` output. | Yes. Dev and test only, never in the product path. | Repeatable voice regression tests, which are our biggest manual gap. | Medium |
| **B. Post-call summary for the FPO operator.** Turns the call into a short structured note (crop, intent, concerns) on the request row. The note never contains amounts. | Needs a written AGENTS.md exception (backend LLM call). Must run in `after()` or a job, never in the call path. Store the summary, not the transcript. | Better dashboard demo. | Low |
| **C. Operator Q&A on the dashboard.** Text-to-SQL over read-only views, for example "how many ragi requests near Mulbagal this week?". | Same exception needed. Read-only role, RLS-scoped views only, no farmer phone numbers. | Strong demo moment. | Medium–high |
| **D. Lyzr voice agent as a Bolna fallback.** | Only if Bolna fails. Kannada STT/TTS quality on Lyzr is unverified. Never move the calculation into its prompt; it must call `/api/advise`. | Risk hedge. | High |
| **E. LLM for the Bolna agent** (`VOICE_AGENT.md` lists "Lyzr-provided if available"). | Fits, if Bolna accepts a custom OpenAI-compatible endpoint and Lyzr exposes one. Both are unverified. | Credits cover LLM cost. | Low if supported |

Suggested order: claim the credits (create the account, watch the video), then check what the credits cover. After that, do E if it is supported, then A. Do B only if the team signs off on the AGENTS.md exception. Skip C and D before the Dec 12 submission unless there is time left.

### Lyzr credit plan (120 credits: 100 from the code plus 20 monthly, reset Jan 1)

Credits pay for Lyzr agent usage only. Phone numbers, call minutes and SMS are still billed through Twilio, Telnyx or Plivo. SMS stays on Twilio through `lib/sms/client.ts`; Lyzr does not send SMS.

| # | Item | When | Budget | Done when |
|---|---|---|---|---|
| L1 | **Voice trial.** One Lyzr Voice agent with an `/api/advise` tool, prompt from `docs/bolna-prompts.md`. Compare it with Bolna on test script 1. | After deploy | ~10 credits | Kannada quality and reply latency are noted in `docs/test-log.md`, with a decision on Bolna vs Lyzr. |
| L2 | **LLM for the Bolna agent**, if Bolna accepts an OpenAI-compatible endpoint. | With L1 | Per-call usage | Bolna agent runs on Lyzr. |
| L3 | **Simulated farmer caller** for the 10 voice scripts (T2.7). | Before feature freeze, Dec 10 | ~40 credits | All 10 scripts can be rerun with one click; spoken numbers match `/api/advise`. |
| L4 | **Post-call operator summary** with no amounts, run in `after()`. | Needs a written AGENTS.md exception first | ~20 credits | The summary shows on `/requests`. |
| — | Reserve for the demo and retakes | — | ~30 credits | — |

Rule for all of these: Lyzr agents never calculate or say amounts on their own. Every number comes from `/api/advise`.
