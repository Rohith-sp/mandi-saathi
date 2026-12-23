# Mandi Saathi

A voice agent that tells small farmers what each selling option leaves in their hand, and pools nearby farmers so shared trucks and warehouse loans become reachable.

- **Farmer side:** a phone call (Bolna + Sarvam, Kannada) and SMS (local Android SMS gateway). The agent reads ranked options with confidence levels. It never recommends one.
- **Operator side:** a Next.js dashboard for FPO operators (overview, requests, pools, pool confirmation, map, prices). Data lives in Supabase Postgres + PostGIS.

Prototype for Tech4Bharat (GAVS 2026), Problem 6.1. Live: https://mandi-saathi-livid.vercel.app

The dashboard requires an operator account provisioned by your FPO admin. Public demo login is not available.

[Recording script](docs/demo-script.md)

## Architecture

```mermaid
flowchart TB
    farmer(["Farmer<br/>any phone"])
    operator(["FPO operator<br/>browser"])

    subgraph voice["Voice: Bolna"]
        agent["Kannada voice agent<br/>Sarvam STT / TTS + LLM"]
    end

    subgraph app["Next.js on Vercel"]
        api["Bolna-facing API<br/>advise · call-complete · pool-response · missed-call"]
        calc["Calc engine<br/>lib/calc (pure)"]
        dash["Operator dashboard"]
        pool["Pooling job"]
    end

    sms["Android SMS gateway"]
    db[("Supabase<br/>Postgres + PostGIS")]
    ingest["Daily job<br/>ingest prices + forecasts"]
    agmark["data.gov.in<br/>AGMARKNET"]

    farmer <-->|call| agent
    agent -->|tool calls, webhooks| api
    api --> calc
    api -->|SMS| sms
    sms -->|SMS| farmer
    operator --> dash
    api <--> db
    dash <--> db
    pool <--> db
    agmark --> ingest --> db

    classDef person fill:#fef3c7,stroke:#b45309,color:#1f2937
    classDef ext fill:#e0e7ff,stroke:#4338ca,color:#1f2937
    classDef core fill:#dcfce7,stroke:#15803d,color:#1f2937
    classDef store fill:#f1f5f9,stroke:#334155,color:#1f2937
    class farmer,operator person
    class agent,sms,agmark ext
    class api,calc,dash,pool,ingest core
    class db store
```

### Call flow

```mermaid
sequenceDiagram
    autonumber
    actor F as Farmer
    participant B as Bolna agent
    participant A as Next.js API
    participant D as Supabase
    participant G as SMS gateway
    actor O as FPO operator

    F->>A: Missed call (optional)
    A->>B: Start callback
    B->>F: Asks crop, quantity, village
    B->>A: /api/advise
    A->>D: Prices, forecasts, mandis, warehouses
    A-->>B: Ranked options with amounts
    B->>F: Reads options, asks about pooling
    B->>A: Post-call webhook
    A->>G: Advice SMS (Kannada)
    G->>F: SMS
    Note over A,D: Pooling job groups nearby requests into a shared truck
    O->>A: Confirms pool on dashboard
    A->>B: Call each member
    B->>A: Member says yes / no
    A->>G: Pickup SMS
    G->>F: SMS
```

Every amount the farmer hears comes from `/api/advise`. The voice model only asks questions and reads the result. Details are in [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Stack

Next.js (App Router, TypeScript strict) on Vercel · Tailwind · zod · Supabase (`@supabase/supabase-js`, `@supabase/ssr`, PostGIS, RLS) · Android SMS gateway · Bolna + Sarvam · vitest · GitHub Actions for scheduled jobs · Node 24 LTS recommended, npm.

## Setup

See [local setup](docs/LOCAL_SETUP.md), [environment reference](docs/ENVIRONMENT.md)
and the [deployment gate](docs/DEPLOYMENT_CHECKLIST.md). Preserve an existing
`.env.local` rather than overwriting it.

```bash
npm ci
test -e .env.local || cp .env.example .env.local   # preserve existing values
npm run dev
```

Env groups (see `.env.example`): Supabase, Bolna, SMS gateway, data.gov.in, cron/app URL.

## Database

Migrations live in `supabase/migrations/` (currently through `0023`). Apply pending migrations in order to the intended test project with `supabase db push --remote` or the Supabase SQL editor. Never edit an applied migration; add a new numbered one.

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
npm run seed:demo    # add sample requests and pools to the demo FPO (-- --reset to replace them)
npm run operator -- <email>   # create a real operator login
npm run geocode      # geocode mandis
```

## Test status

- Lint, typecheck, and 273 tests pass (2026-12-18).
- Production build passes with `npm run build -- --webpack`.
- Forecast backtest (2026-12-12): **93.4%** (1,097 of 1,174) held-out 2026 prices fell inside the P10–P90 band (target 70–90%, so bands are slightly cautious). Tomato has the most history; ragi forecasts exist for Chintamani APMC only. Details in [data-notes.md](docs/data-notes.md).
- Voice test pass: see [test-log.md](docs/test-log.md).

## Deployment

The app runs on Vercel, deployed from `main`. On 12 Dec 2026 the full flow was verified on real phones:
1. A farmer gives a missed call and receives a callback.
2. The advice call reads the ranked options and records interest in pooling.
3. The farmer receives the same options by SMS, in Kannada. If the crop can be stored near a warehouse and the farmer asks, a second SMS gives the warehouse loan details.
4. The pooling job proposes a shared truck, and the FPO operator confirms it.
5. Each member gets a confirmation call and a pickup SMS.

Setup steps are in [LAUNCH_GUIDE.md](docs/LAUNCH_GUIDE.md).

## Limitations

This is a prototype for one district. Known limitations:

- **Coverage.** Mandis, villages and warehouses are seeded for Kolar district only. Supported crops are tomato, ragi and mango. Tur was dropped on mentor advice; its rows are kept but switched off.
- **Price data.** Prices come from data.gov.in (AGMARKNET) and are only as fresh as mandi reporting. Mandis with prices older than 7 days are left out. Mango is seasonal: outside its season the call says so (`off_season`) instead of quoting a stale price.
- **Forecasts.** Ranges are statistical (P10–P90 from price history), not a model of weather or policy. They are reliable only where long history exists; tomato is the best covered crop.
- **Storage and loan option.** This option needs a forecast for the local mandi and a WDRA-registered warehouse within 80 km. Three WDRA-registered warehouses are seeded (KSWC Bangarpet from the reference seed; CWC Bangalore-I and CWC RV Layout, Yeshwanthpur from migrations 0014 and 0018), KSWC Bangarpet is within 80 road km of every Kolar mandi, while the two CWC warehouses in Yeshwanthpur are within 80 km only of Malur APMC (about 55 km); and only Chintamani APMC has a ragi forecast. In December 2026 the option is computed for ragi but ranks below the three spoken options, because prices are forecast to stay flat.
- **Cost constants.** Commission, transport, storage and loan figures in `lib/calc/config.ts` are estimates. They have not yet been checked with FPOs or farmers.
- **Language.** Calls and SMS are in Kannada. The website has an English/Kannada switch; its Kannada text is machine-drafted and awaits native review. Other languages are not supported.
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
| [Data sources](docs/data-sources.md) | Every data source: publisher, use, refresh, licence, SQL for the latest date held |
| [Testing](docs/TESTING.md) | Test layers and data checks |
| [Design](docs/DESIGN.md) | UI design tokens |
| [AGENTS.md](AGENTS.md) | Rules for coding agents and contributors |

Progress checklist: [docs/TASKS.md](docs/TASKS.md).

## Team

Quantum Pickles
