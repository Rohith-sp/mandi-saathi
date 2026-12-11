# Testing

Four layers. When the farmer hears a wrong number, this order tells you where to look.

| Layer | What is checked | How | When |
|---|---|---|---|
| 1. Calc engine | Formulas, ranking, confidence | vitest golden tests (`tests/calc.test.ts`), cases A–C from CALC_SPEC | Every commit (CI) |
| 2. API routes | Auth, validation, statuses, DB writes | vitest with mocked `lib/data` and `lib/sms`; one test per status | Every commit (CI) |
| 3. Pooling | Grouping rules, idempotency | vitest on `lib/pooling/group.ts` (cases in TASKS T2.2) | Every commit (CI) |
| 4. Voice | Slot extraction, spoken numbers match tool output, guardrails | 10 scripts in VOICE_AGENT.md §6, logged in `docs/test-log.md` | After every prompt change, and daily in M3 |

Data checks (manual, weekly):
- Pick 5 random rows from `prices`; compare against AGMARKNET for the same mandi and date. Must match exactly. A mismatch is usually a unit bug (₹/kg vs ₹/qtl) or a wrong market mapping.
- Run `npm run backtest`; record coverage in `docs/data-notes.md`. Target 70–90%. Below 70% means ranges are too narrow and confidence is overstated.

Rules:
- A change to `lib/calc` without a test change is a smell. If a formula changes, CALC_SPEC changes in the same PR and the golden numbers are recomputed and justified in the PR description.
- Tests never hit real Supabase, the SMS gateway or Bolna. Integration happens on Vercel preview with real services.
- Before any demo: run voice tests 1–7, 9, 10 on the demo phone, on the demo network.

## Hosted acceptance

1. Configure the Vercel preview environment from `.env.example`, then add its auth callback URL in Supabase and create two operator test users in different FPOs. Check `GET /api/health`, sign in, and confirm each account sees only its FPO.
2. Set `DATA_GOV_API_KEY`, `DATA_GOV_RESOURCE_ID`, `INGEST_STATE`, `INGEST_DISTRICTS`, `NEXT_PUBLIC_SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` for GitHub ingestion. Set `APP_URL` and `CRON_SECRET` for pooling. The observed [ingest run](https://github.com/Rohith-sp/mandi-saathi/actions/runs/48190361242) and [pooling run](https://github.com/Rohith-sp/mandi-saathi/actions/runs/48273891994) were missing configuration. Dispatch ingestion, forecasts, then pooling and inspect their logs.
3. Configure the two [Bolna agents](VOICE_AGENT.md), set the SMS gateway (`SMS_PROVIDER=android`) and keep the gateway phone online. Make an inbound advice call on a crop with fresh prices. Match the spoken amounts to the API response and confirm the same options arrive by SMS. Confirm the call outcome lands on the request with the same execution ID.
4. Create two nearby test requests for the same crop and week with enough combined quantity and a viable mandi. Run the pooling job, confirm the pool as the operator, and check both outbound calls, their recorded answers, and the confirmation SMS.
5. Record three consecutive passing runs of the required voice scenarios in [the test log](test-log.md). Capture field feedback and record the [demo video](demo-script.md) after the hosted checks pass.
