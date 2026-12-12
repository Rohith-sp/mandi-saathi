# Mandi Saathi

A voice agent that tells small farmers what each selling option leaves in their hand, and pools nearby farmers so shared trucks and warehouse loans become reachable.

- **Farmer side:** a phone call (Bolna + Sarvam, Kannada) and SMS (local Android SMS gateway). The agent reads ranked options with confidence levels. It never recommends one.
- **Operator side:** a Next.js dashboard for FPO operators (requests, pools, pool confirmation, map, prices). Data lives in Supabase Postgres + PostGIS.

Prototype for Tech4Bharat (GAVS 2026), Problem 6.1. Live: https://mandi-saathi-livid.vercel.app

[Demo deck (PowerPoint)](docs/mandi-saathi-demo.pptx) · [Recording script](docs/demo-script.md)

## Architecture

```mermaid
flowchart LR
    subgraph Farmer["Farmer (any phone)"]
        CALL["Phone call / missed call"]
        INBOX["SMS inbox"]
    end

    subgraph Voice["Voice layer: Bolna"]
        STT["Sarvam speech-to-text"]
        AGENT["LLM agent<br/>asks questions, reads results<br/>(no arithmetic)"]
        TTS["Sarvam text-to-speech"]
        STT --> AGENT --> TTS
    end

    subgraph App["Next.js on Vercel"]
        MC["/api/missed-call"]
        ADV["/api/advise"]
        CALC["lib/calc<br/>pure calc engine"]
        CC["/api/bolna/call-complete"]
        POOLJOB["Pooling job"]
        PR["/api/bolna/pool-response"]
        DASH["FPO dashboard"]
        ADV --> CALC
    end

    subgraph DB["Supabase: Postgres + PostGIS"]
        TABLES["prices, forecasts<br/>mandis, villages, warehouses<br/>farmers, sale_requests<br/>pools, pool_members, sms_log"]
    end

    DG["data.gov.in<br/>AGMARKNET prices"]
    ING["Daily job<br/>ingest + forecasts"]
    GW["Android SMS gateway"]
    OP["FPO operator"]

    CALL -- "missed call" --> MC
    MC -- "callback" --> STT
    CALL -- "Kannada voice" --> STT
    TTS -- "spoken options" --> CALL
    AGENT -- "crop, quantity, village" --> ADV
    ADV -- "ranked options" --> AGENT
    AGENT -- "post-call webhook" --> CC
    CC -- "advice SMS" --> GW
    OP --> DASH
    DASH -- "confirm pool: member calls" --> STT
    AGENT -- "member yes / no" --> PR
    PR -- "pickup SMS" --> GW
    GW --> INBOX
    App -- "read / write" --> DB
    POOLJOB -- "proposed pools" --> TABLES
    DG --> ING --> TABLES
```

Every amount the farmer hears comes from `/api/advise`. The voice model only asks questions and reads the result. Details are in [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Stack

Next.js (App Router, TypeScript strict) on Vercel · Tailwind · zod · Supabase (`@supabase/supabase-js`, `@supabase/ssr`, PostGIS, RLS) · Android SMS gateway · Bolna + Sarvam · vitest · GitHub Actions for scheduled jobs · Node 20+, npm.

## Setup

```bash
npm install
cp .env.example .env.local   # fill in values; never commit .env* except .env.example
npm run dev
```

Env groups (see `.env.example`): Supabase, Bolna, SMS gateway, data.gov.in, cron/app URL.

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
npm run seed:demo    # add demo requests and pools (-- --reset to replace them)
npm run geocode      # geocode mandis
```

## Test status

- Lint, typecheck, and 210 tests pass (2026-12-12).
- Production build passes with `npm run build -- --webpack`.
- Forecast backtest (2026-12-08): **94.0%** (1,060 of 1,128) held-out 2026 prices fell inside the P10–P90 band (target 70–90%, so bands are slightly cautious). Tomato only, 7 Kolar-area mandis; ragi and tur history is too thin to forecast. Details in [data-notes.md](docs/data-notes.md).
- Voice test pass: see [test-log.md](docs/test-log.md).

## Deployment

The app runs on Vercel, deployed from `main`. On 12 Dec 2026 the full flow was verified on real phones:
1. A farmer gives a missed call and receives a callback.
2. The advice call reads the ranked options and records interest in pooling.
3. The farmer receives the same options by SMS, in Kannada and English.
4. The pooling job proposes a shared truck, and the FPO operator confirms it.
5. Each member gets a confirmation call and a pickup SMS.

Setup steps are in [LAUNCH_GUIDE.md](docs/LAUNCH_GUIDE.md).

## Limitations

This is a prototype for one district. Known limitations:

- **Coverage.** Mandis, villages and warehouses are seeded for Kolar district only. Supported crops are tomato, ragi and tur.
- **Price data.** Prices come from data.gov.in (AGMARKNET) and are only as fresh as mandi reporting. Mandis with prices older than 7 days are left out. Tur has no recent Kolar prices (it is seasonal), so tur requests return `no_price`.
- **Forecasts.** Ranges are statistical (P10–P90 from price history), not a model of weather or policy. They are reliable only where long history exists; tomato is the best covered crop.
- **Storage and loan option.** This option needs a forecast for the local mandi and a WDRA-registered warehouse within 80 km. Only one such warehouse (KSWC Bangarpet) is seeded, so the option appears rarely.
- **Cost constants.** Commission, transport, storage and loan figures in `lib/calc/config.ts` are estimates. They have not yet been checked with FPOs or farmers.
- **Language.** Calls and SMS are in Kannada, with English SMS as a copy. Other languages are not supported.
- **Infrastructure.** SMS is sent through a single Android phone acting as a gateway, so it depends on that phone staying online. The daily price ingest runs on a scheduled machine outside GitHub Actions, because data.gov.in refuses connections from GitHub runners.
- **Voice provider limits.** On the Bolna trial plan, outbound calls reach verified numbers only.
- **Pool calls.** A member who does not answer the pool confirmation call is not called again; the operator follows up.
- **No advice on what to choose.** By design, the agent ranks options and states uncertainty. It does not tell the farmer which option to pick.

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
