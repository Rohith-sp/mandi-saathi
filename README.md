# Mandi Saathi

A voice agent that tells small farmers what each selling option leaves in their hand, and pools nearby farmers so shared trucks and warehouse loans become reachable.

- **Farmer side:** a phone call (Bolna + Sarvam, Kannada) and SMS (local Android SMS gateway; Twilio fallback). The agent reads ranked options with confidence levels. It never recommends one.
- **Operator side:** a Next.js dashboard for FPO operators (requests, pools, pool confirmation, map, prices). Data lives in Supabase Postgres + PostGIS.

Prototype for Tech4Bharat (GAVS 2026), Problem 6.1.

[Demo deck (PowerPoint)](docs/mandi-saathi-demo.pptx) · [Recording script](docs/demo-script.md)

![Architecture: phone call through Bolna to the Next.js API, calc engine and Supabase; dashboard for FPO operators](docs/architecture.png)

## Stack

Next.js (App Router, TypeScript strict) on Vercel · Tailwind · zod · Supabase (`@supabase/supabase-js`, `@supabase/ssr`, PostGIS, RLS) · Twilio · Bolna + Sarvam · vitest · GitHub Actions for scheduled jobs · Node 20+, npm.

## Setup

```bash
npm install
cp .env.example .env.local   # fill in values; never commit .env* except .env.example
npm run dev
```

Env groups (see `.env.example`): Supabase, Bolna, SMS gateway, Twilio, data.gov.in, cron/app URL.

## Database

Migrations live in `supabase/migrations/` (`0000` to `0008`). Apply them in order, with `supabase db push` or the Supabase SQL editor. Never edit an applied migration; add a new numbered one.

After applying, run `npm run db:types` to regenerate `lib/supabase/types.ts`. Do not hand-edit that file.

## Commands

```bash
npm run dev          # local dev server
npm run lint
npm run typecheck    # tsc --noEmit
npm test             # vitest run
npm run check        # lint + typecheck + test (run before every commit)
npm run db:types     # regenerate lib/supabase/types.ts from Supabase
npm run ingest       # pull daily mandi prices
npm run backfill     # load historical price CSVs
npm run forecasts    # recompute forecast ranges
npm run backtest     # print forecast coverage
npm run seed         # load reference data
npm run geocode      # geocode mandis
```

## Test status

- Lint, typecheck, and 179 tests pass (2026-12-09).
- Production build passes with `npm run build -- --webpack`.
- Forecast backtest (2026-12-08): **94.0%** (1,060 of 1,128) held-out 2026 prices fell inside the P10–P90 band (target 70–90%, so bands are slightly cautious). Tomato only, 7 Kolar-area mandis; ragi and tur history is too thin to forecast. Details in [data-notes.md](docs/data-notes.md).
- Voice test pass: see [test-log.md](docs/test-log.md).

## Pending (needs real credentials and data)

- Verify and seed a warehouse that issues receipts for the pilot crop. Kolar villages and mandis are seeded. CWC Sedam is the Kalaburagi lead. See [warehouse and pilot coverage](docs/data-notes.md#warehouse-and-pilot-coverage).
- Set Vercel and GitHub Actions secrets; set `INGEST_DISTRICTS`.
- Configure Supabase auth redirect and operator users.
- Configure Bolna and the SMS gateway and run the [hosted acceptance checks](docs/TESTING.md#hosted-acceptance).

## Documentation

| Doc | Contents |
|---|---|
| [PRD](docs/PRD.md) | Problem, users, requirements, metrics, risks |
| [Architecture](docs/ARCHITECTURE.md) | Components, repo layout, data flows, security |
| [API](docs/API.md) | Route contracts and data sources |
| [Calc spec](docs/CALC_SPEC.md) | Every formula, config constant and golden test |
| [Voice agent](docs/VOICE_AGENT.md) | Bolna setup, tools, extractions, test scripts |
| [Bolna prompts](docs/bolna-prompts.md) | Welcome message, agent prompt, hangup prompt |
| [Tasks](docs/TASKS.md) | Build backlog with status |
| [Testing](docs/TESTING.md) | Test layers and data checks |
| [Design](docs/DESIGN.md) | UI design tokens |
| [AGENTS.md](AGENTS.md) | Rules for coding agents and contributors |

Progress log: [PROGRESS.md](PROGRESS.md).

## Team

Quantum Pickles
