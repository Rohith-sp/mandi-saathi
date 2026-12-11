# Agent plan: from here to submission (as of 2026-12-01)

The deadline is to submit by **Dec 12**, with Dec 13 as buffer. Feature freeze is **Dec 10**.

Each agent owns a fixed set of files, so several agents can run at the same time without editing the same file. Humans (H) do the steps that need accounts, phones or the field.

## Done so far

- All backend code paths from T0.1 to T2.6 exist. A hardening pass fixed:
  - **Advise:** the village coordinates bug, inserts that failed, and the ISO week calculation.
  - **Security:** RLS, the PKCE login flow, and pooling race conditions.
  - **Latency:** `/api/advise` now makes 2 database round trips instead of 8–11.
  - **Scripts:** pagination and held-out backtests.
- `npm run check` (real ESLint, typecheck, 107 tests) and `next build` both pass. All of this is pushed to `main`.
- The design is approved: see [DESIGN.md](DESIGN.md) and the mockup linked there.

## Rules for every agent

- Read `AGENTS.md` and the doc that governs your area before editing.
- Edit only the files you own. If you need a change elsewhere, write it down for the owning agent.
- Run `npm run check` before calling a task done. Make small commits, one task each, with no co-author trailer.
- Never apply migrations, use real secrets, or invent data. Leave those for a human step.
- Mark the task's checkbox in `docs/TASKS.md` in the same commit.

## Phase A: make it run on real data (Dec 1–4)

| ID | Owner | Task | Files | Done when |
|---|---|---|---|---|
| A1 | H | Apply migrations 0004, 0005 and 0006 (`supabase migration repair` for 0001 first if needed), then `npm run db:types` | Supabase | Types regenerate without diff |
| A2 | **Agent: data** | Remove the `TODO: regenerate types` casts once A1 is done | `lib/pooling/db.ts`, `lib/data/*`, `lib/advise/*` | `npm run check` passes with no casts |
| A3 | H | Collect real Kolar-area mandis (exact data.gov.in `market` strings), villages and warehouses with coordinates | `supabase/seed/reference.json` | At least 3 mandis within 80 km of Mulbagal |
| A4 | **Agent: data** | Run seed, ingest, backfill, forecasts and backtest. Record held-out coverage | `docs/data-notes.md` | Coverage number recorded; demo pairs have forecasts |
| A5 | H | Set `INGEST_DISTRICTS` to districts that have data; add secrets in Vercel and GitHub Actions; link the Vercel project | Vercel, GitHub | Preview deploy is live |
| A6 | H | Supabase Auth: add `<site>/auth/callback` to the redirect URLs; create operator users and `operators` rows | Supabase | Operator logs in and sees only their FPO |
| A7 | **Agent: data** | Write `tests/clean.test.ts` (it was blocked by permissions earlier) | `tests/clean.test.ts` | Test passes |

## Phase B: frontend build (Dec 2–8), following DESIGN.md

| ID | Owner | Task | Files | Done when |
|---|---|---|---|---|
| B1 | **Agent: ui-shell** | Tailwind theme tokens and fonts; shadcn setup (only the needed components); sidebar layout | `tailwind.config.js`, `app/globals.css`, `app/layout.tsx`, `app/(dashboard)/layout.tsx`, `components/ui/*` | Matches the mockup; works at 360 px |
| B2 | **Agent: ui-shell** | Login screen (split panel, password and email-link tabs) | `app/login/*` | Both sign-in modes work |
| B3 | **Agent: ui-pages** | Requests data table (filters, pagination, masked phone numbers, Kannada names) | `app/(dashboard)/requests/*` | Server-paginated, filters validated |
| B4 | **Agent: ui-pages** | Pools list and detail pages, plus the confirm form | `app/(dashboard)/pools/*` | Confirm works; 409 shown clearly |
| B5 | **Agent: ui-pages** | Prices page with charts (latest price and staleness, P10/P50/P90 band) | `app/(dashboard)/prices/*` | Uses `latest_prices`; no full-history fetch |
| B6 | **Agent: ui-pages** | Map page (Leaflet + OSM), T2.6 | `app/(dashboard)/map/*` | Requests plotted; no phone numbers on the map |
| B7 | **Agent: ui-landing** | Public landing page at `/` from the mockup; signed-in operators redirect to `/requests` | `app/page.tsx`, `app/(marketing)/*` | Matches the mockup; no invented numbers |

B1 must finish before B3–B7 start. After B1, B3–B7 can run in parallel because they touch different folders.

## Phase C: voice (Dec 4–9)

| ID | Owner | Task | Files | Done when |
|---|---|---|---|---|
| C1 | H | Configure the Bolna advice tool and prompt from `docs/bolna-prompts.md`; find the caller-number and execution-id variables | Bolna UI | Test script 1 works on a real phone |
| C2 | H | Bolna pool-confirm agent; post-call webhook to `/api/bolna/call-complete?token=…` | Bolna UI | `no_answer` is recorded |
| C3 | **Agent: voice** | Update code and docs for the verified Bolna field names | `app/api/bolna/*`, `docs/VOICE_AGENT.md` | Webhook tests use the real payload shape |
| C4 | H + **Agent: voice** | Run all 10 voice scripts (T2.7); the agent fixes prompt text and logs results | `docs/bolna-prompts.md`, `docs/test-log.md` | All 10 logged as pass or with a known issue |
| C5 | H + **Agent: voice** | Lyzr L1 (voice trial vs Bolna) and L3 (simulated farmer for C4) | `docs/test-log.md` | Decision recorded: Bolna or Lyzr |

## Phase D: polish and submit (Dec 9–12)

| ID | Owner | Task | Done when |
|---|---|---|---|
| D1 | **Agent: review** | Read-only review of the full diff since the hardening pass (correctness, security, AGENTS.md rules) | Findings fixed by the owning agents |
| D2 | H | Field validation: 2–3 calls with farmers or an FPO person (T3.2) | Reactions noted; real cost numbers put in `lib/calc/config.ts` |
| D3 | **Agent: docs** | Sync `docs/TASKS.md`, fix `PROGRESS.md` (T0.2, T0.4 and T2.7 were blocked, not done), rewrite `README.md` with how to run, test results and backtest coverage (T3.4) | Docs match reality |
| D4 | H | Feature freeze Dec 10; record the demo video, 2–3 min split screen (T3.3) | Video recorded |
| D5 | H | Submit (T3.5) | Submitted by Dec 12 |

## Open decisions (team)

1. **Warehouse pools almost never form.** They need a price of at least about ₹4,445/qtl (50 qtl cap × 0.75 LTV vs the ₹1 lakh minimum). Decide whether to keep this, raise the cap for warehouse pools, or drop them from the demo.
2. **LLM post-call summary** (Lyzr L4). This needs a written exception to the AGENTS.md "no LLM in backend" rule.

## If we run late, cut in this order

1. B7 landing page: keep it minimal, just a link to login.
2. B6 map: table only.
3. C5 Lyzr trial.
4. Forecasts: fall back to a 4-week trend ±10% with low confidence.

Do not cut A1–A6, B1–B4, C1, C2 or C4.

## Lyzr credits (120: 100 from the code plus 20 monthly)

The credits pay only for Lyzr agent usage. Phone calls stay on Bolna; SMS goes through the local Android gateway (`docs/PLAN_B.md`).

| ID | Item | Budget |
|---|---|---|
| L1 | Voice trial vs Bolna | ~10 |
| L2 | Lyzr as Bolna's LLM, if supported | per call |
| L3 | Simulated farmer caller | ~40 |
| L4 | Post-call summary, after the exception | ~20 |
| — | Reserve | ~30 |

Lyzr agents never compute or speak amounts on their own; every amount comes from `/api/advise`. Never commit the credit code.
