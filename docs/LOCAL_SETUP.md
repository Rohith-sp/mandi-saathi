# Run Mandi Saathi locally

Use Node **24 LTS** (also supported: Node 22.12+ on the 22 line, or Node 26+)
and npm. The current test runner no longer supports Node 20.

## 1. Install and configure

```bash
npm ci
```

If `.env.local` already exists, edit it rather than overwriting it. Otherwise
copy `.env.example` to `.env.local`. Fill the website group described in
[ENVIRONMENT.md](ENVIRONMENT.md). Never paste real values in chat or commit them.

Minimal website configuration:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_KEY
APP_URL=http://localhost:3000
```

Use a **separate Supabase test project** for development/testing. The frontend
uses the public key plus the operator's session; never put a service key in a
`NEXT_PUBLIC_*` variable.

## 2. Prepare your test database

Log into the Supabase CLI and link the intended test project:

```bash
npx supabase login
npx supabase link --project-ref YOUR_TEST_PROJECT_REF
npx supabase db push --remote --dry-run
```

Check the project name and pending migration list before applying:

```bash
npx supabase db push --remote
npm run db:types
npm run check
```

The repository contains migrations through `0023` at the time of this guide;
apply **all pending migrations in order**, not just the first two. PostGIS is
handled by the migrations. Never edit already-applied migrations, reset the
remote database, or repair migration history without first investigating.

Type generation now preserves the existing `lib/supabase/types.ts` if the CLI
fails or returns invalid output. Supabase CLI login/link are separate from app
credentials. Do not hand-edit the generated file.

## 3. Real operator and reference data

Create your real FPO with its true name/district in Supabase's Table Editor.
Copy its UUID, then provision your own email:

```bash
npm run operator -- YOUR_EMAIL YOUR_FPO_UUID
```

This **creates or resets that user's password** and prints it once locally;
store it securely. Do not use the command on another person's account. Public
demo login/provisioning has been removed.

For magic links set Supabase → Authentication → URL Configuration:

- Site URL: `http://localhost:3000`
- Allowed redirect: `http://localhost:3000/auth/callback`

Password sign-in avoids the built-in mailer's rate limit. Never turn off RLS to
make an empty dashboard show data.

Use the real reference-data input documented in `scripts/seed-reference.ts`.
If creating a new `supabase/seed/reference.json`, use the example's shape but
fill only verified FPO/mandi/village names and coordinates. The real input is
gitignored.

```bash
npm run seed
npm run ingest
npm run forecasts
```

These write to the database configured in `.env.local`; verify it is your test
project first. Ingestion needs existing mandis and matching source names; zero
source rows may simply mean no market reported for the selected date/district.
Do not substitute invented prices or coordinates.

## 4. Start the website

```bash
npm run dev
```

Open http://localhost:3000, then sign in at `/login`. Operator routes:
`/overview`, `/requests`, `/pools`, `/prices`, `/map`, `/analytics`, `/loans`.
Request/pool emptiness and price-data emptiness are different states.

Production-mode local check:

```bash
npm run build
npm run start
```

## 5. Safe automated checks

```bash
npm run check
npx playwright install chromium
npm run test:e2e
npm run test:a11y
npm audit
```

Playwright builds/starts its own production server on port **3106** using an
unreachable loopback backend and dummy keys. It does not sign into your real
project, seed production, or send calls/SMS. Do not run concurrent builds or
unit/type checks while Playwright rebuilds `.next`; run checks in sequence.

Browser coverage currently verifies the public site, all unauthenticated
operator redirects, viewport widths 360–1440, Kannada login, reduced motion,
no-JS public content, failed-login recovery and automated accessibility.
**Authenticated multi-FPO/RLS and operator action acceptance require a dedicated
test database and are not established by these public browser checks.**

For read-only RLS acceptance against a dedicated test project:

```bash
RLS_ACCEPT_TEST_PROJECT=true \
RLS_ACCEPT_PROJECT_URL=https://TEST_REF.supabase.co \
RLS_ACCEPT_ANON_KEY=TEST_ANON_KEY \
RLS_ACCEPT_FPO_A_EMAIL=operator-a@example.test \
RLS_ACCEPT_FPO_A_PASSWORD=TEST_PASSWORD_A \
RLS_ACCEPT_FPO_B_EMAIL=operator-b@example.test \
RLS_ACCEPT_FPO_B_PASSWORD=TEST_PASSWORD_B \
npm run accept:rls
```

The command only signs in and reads `sale_requests` plus `operators`. It does not
create users, write FPO data, disable RLS, reset passwords or revoke sessions.
Use credentials you provisioned separately for the test project.

## 6. Voice later

You do not need Bolna, SMS or Lyzr keys to inspect the website. Pool confirmation,
loan collection calls and weather SMS are real side effects when configured:
do not click their final send controls outside an authorized test.

When voice testing is authorized, use a public HTTPS deployment/tunnel, set the
corresponding secret/agent variables and point Bolna at that public URL.
`localhost:3000` is not reachable by Bolna. Follow `docs/BOLNA_SETUP.md` then;
the current website phase does not verify agents or real deliveries.
