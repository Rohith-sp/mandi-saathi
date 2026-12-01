# Mandi Saathi

A voice agent that tells small farmers what each selling option leaves in their hand, and pools nearby farmers so shared trucks and warehouse loans become reachable.

- **Farmer side:** a phone call (Bolna + Sarvam, Kannada) and SMS (Twilio). The agent reads ranked options with confidence levels. It never recommends one.
- **Operator side:** a Next.js dashboard for FPO operators (requests, pools, pool confirmation, map, prices). Data lives in Supabase Postgres + PostGIS.

Prototype for Tech4Bharat (GAVS 2026), Problem 6.1.

## Stack

Next.js (App Router, TypeScript strict) on Vercel · Tailwind · zod · Supabase (`@supabase/supabase-js`, `@supabase/ssr`, PostGIS, RLS) · Twilio · Bolna + Sarvam · vitest · GitHub Actions for scheduled jobs · Node 20+, npm.

## Setup

```bash
npm install
cp .env.example .env.local   # fill in values; never commit .env* except .env.example
npm run dev
```

Env groups (see `.env.example`): Supabase, Bolna, Twilio, data.gov.in, cron/app URL.

## Database

Migrations live in `supabase/migrations/` (`0000` to `0006`). Apply them in order, with `supabase db push` or the Supabase SQL editor. Never edit an applied migration; add a new numbered one.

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

- `npm run check` passes: lint, typecheck, and 107+ tests.
- `next build` passes.
- Backtest coverage: TBD after real data.

## Pending (needs real credentials and data)

- Apply migrations 0004–0006, then `npm run db:types`.
- Seed real Kolar mandis, villages and warehouses. No invented data.
- Set Vercel and GitHub Actions secrets; set `INGEST_DISTRICTS`.
- Configure Supabase auth redirect and operator users.
- Rerun forecasts; record backtest coverage.
- Bolna setup and voice tests (see [VOICE_AGENT.md](docs/VOICE_AGENT.md)).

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
