# Deployment Readiness and UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the existing website buildable, secure, resilient and visually intentional, with selective ReactBits motion and reproducible local acceptance.

**Architecture:** Preserve App Router server rendering and session/RLS-scoped dashboard data. Keep animation in small client boundaries, separate landing-only GSAP from lightweight Motion interactions, and add browser/security regression coverage without touching voice-agent behavior.

**Tech Stack:** Existing Next.js 16, React 19, TypeScript, Tailwind, Supabase SSR/PostGIS, Vitest; proposed additions: `motion`, `gsap`, `@playwright/test`, `@axe-core/playwright`.

**Spec:** `docs/superpowers/specs/2026-12-23-deployment-readiness-ui-design.md`

## Global Constraints

- Execution approved by the user. Branch: `fix/deployment-readiness-ui`.
- User amendment: remove public demo login/UI/provisioning, preserve operator login and read-only authorization. Deployed account revocation is a release prerequisite, not an automatic destructive action.
- No actual deployment, production account changes or live calls/SMS.
- Voice-agent configuration and live voice acceptance are deferred.
- Preserve English/Kannada support, FPO isolation and all calculation invariants.
- Never print secret values or commit `.env*` except `.env.example`.
- Do not invent mandi coordinates, prices, testimonials or impact metrics.
- Do not edit applied migrations or hand-edit `lib/supabase/types.ts`.
- Check installed official Next.js guides and current Supabase docs before API changes.
- Record dependency rationale and licenses; ReactBits source is reviewed code, not blindly trusted.
- Read Impeccable craft-floor immediately before UI editing. Do not repair unrelated Impeccable setup drift.
- Commit each completed task using explicit file paths, after `npm run check`; never `git add -A`.
- Test accounts/data belong to a dedicated test Supabase environment, never production.

## Review Focus

1. Expired session or changed operator: no previous FPO's cached data remains accessible (Tasks 2, 8).
2. Network timeout during a mutation: clear uncertain state, no duplicate side effects from retry (Tasks 3, 8).
3. Disabled JavaScript, failed animation chunk or reduced motion: content/actions remain usable (Tasks 5, 8).
4. Kannada text, 200% zoom and narrow screens: no clipped labels or inaccessible actions (Tasks 6, 8).
5. Public demo/direct HTTP writes: server authorization rejects changes even if UI controls are bypassed (Tasks 2, 8).

## Execution and tracking

Tasks are sequential unless explicitly read-only. Use this file's checkboxes and
`docs/deployment-readiness-audit.md` for current status, evidence and blockers.
If Clearly is reachable, mirror task status there; do not start or reconfigure
the user's daemon merely to enable tracking. No promise of “all bugs found” or
“perfect security”: report reviewed coverage, reproducible findings and limits.

## File ownership

| Area | Existing files | Planned additions |
|---|---|---|
| Auth/session | `lib/supabase/{server,service,browser}.ts`, `proxy.ts`, `app/auth/callback/route.ts`, `app/logout/route.ts` | `tests/session.test.ts`, browser auth tests |
| Dashboard authorization | `lib/data/{dashboard,loans}.ts`, `app/api/pools/[id]/confirm/route.ts`, `app/api/loans/[id]/{route.ts,collect/route.ts}`, `app/api/weather-alerts/route.ts` | focused mutation authorization tests |
| Resilience | `app/(dashboard)/error.tsx`, `app/api/health/route.ts`, existing data modules | `lib/http/fetch-with-timeout.ts` only if repeated uncovered need is confirmed |
| Public site | `components/landing/{landing,demo-walkthrough,section-nav}.tsx`, `components/brand/*`, `app/login/{page,login-form}.tsx` | `components/motion/{reveal,landing-sequence}.tsx` |
| Dashboard | `app/(dashboard)/{layout,nav}.tsx`, existing overview/requests/pools/prices/map/analytics/loans pages, `components/ui/*` | focused shared controls only where repetition justifies them |
| Browser tests | `package.json`, lockfile | `playwright.config.ts`, `tests/e2e/*.spec.ts` |
| Release | `next.config.js`, `vercel.json`, `.env.example`, `README.md`, existing workflows if present | `docs/{LOCAL_SETUP,ENVIRONMENT,DEPLOYMENT_CHECKLIST,deployment-readiness-audit}.md` |

Confirm any listed path still exists before editing; current repository evidence
overrides historical summaries. New migrations, if necessary, use the next unused number.

### Task 1: Baseline, visual inventory and deployment type blocker

**Interfaces:** Preserve `createServerClient(): Promise<Db>` and generated `Database` typing; no casts to `any` or `unknown as Db` to hide incompatibility.

- [ ] Record current commit, Node/npm/installed package versions and clean/dirty state. Read governing architecture/API docs and installed Next guides.
- [ ] Create the audit log with route inventory, security boundaries and severity rubric. Mark confirmed type error separately from hypotheses.
- [x] Reproduce `npm run typecheck` failing at `lib/supabase/server.ts:24`; inspect SSR/client version compatibility and official generic signatures.
- [x] Correct dependency/type compatibility at its source. Finding: stale installed SSR 0.4.1 violated the lockfile; `npm ci` restored 0.12.7 without unnecessary code/type casts.
- [x] Run `npm run check` and `npm run build`; both exit 0 after lockfile synchronization (356 tests including two new login checks).
- [ ] Start a dedicated local server only if needed, record PID/port/stop command; do not kill the user's dev server.
- [ ] Capture baseline landing/login plus representative dashboard pages at 390 and 1440 px. Use mocked test data or test accounts; do not expose real farmer records in artifacts.
- [ ] Commit the blocker fix and audit baseline.

### Task 2: Authentication, FPO isolation and read-only demo

**Files:** Auth/session and dashboard authorization rows above; existing `tests/{auth,dashboard,pool-confirm,loans}.test.ts`.
**Interfaces:** Preserve `getOperatorContext()`'s existing user/FPO/read-only contract and route error envelopes.

- [ ] Add failing tests for missing/expired session, user without operator mapping, cross-FPO pool/loan IDs, demo writes, safe callback redirects and logout cookie removal.
- [ ] Include direct HTTP authorization tests for pool confirmation, loan mutation/collection and weather-alert sending. Wrong FPO/read-only returns 403, unauthenticated returns 401, and denied operations invoke no external client.
- [ ] Run focused tests and confirm each new test reproduces a real defect; label already-passing security assertions as coverage, not fixes.
- [ ] Audit request-scoped caches, `staleTimes`, proxy matcher/cookie refresh, session transitions and security-definer RPC grants/search paths. Ensure authenticated data is not globally cached.
- [ ] Fix confirmed defects using session/RLS access and server-side checks. Check mutation Origin against request/configured app origin; do not apply browser-origin assumptions to machine webhooks.
- [ ] Verify relevant RLS with two FPO users and a read-only user in the test database. If no environment exists, mark live RLS acceptance blocked rather than equivalent to mocks.
- [ ] Run focused tests plus `npm run check`, record results and commit.

### Task 3: Failures, timeouts and honest data states

**Files:** Health, dashboard error boundaries, website data modules and mutation client forms.
**Interfaces:** Health returns 200 `{ok:true, latest_price_date}` only after a successful DB check; failures return 503 `{ok:false, latest_price_date:null}`.

- [ ] Add tests `health_returns_503_on_query_error_and_throw`, `dashboard_db_failure_is_not_empty_data`, `mutation_failure_restores_controls` and `repeat_submission_does_not_duplicate_action`.
- [ ] Check pending/retry behavior in confirm forms, loan rows and weather alerts; distinguish “not sent” from uncertain delivery after timeout.
- [ ] Implement missing bounded timeouts on website-owned external reads only; permit at most one retry for transient idempotent reads. Never retry writes/calls/SMS automatically.
- [ ] Preserve last usable data only when explicitly labeled stale. Render actionable retry states without raw SQL/provider errors or sensitive logs.
- [ ] Add tests for timeout, non-JSON upstream response, empty results and stale data. Test timers/abort cleanup.
- [ ] Run focused tests and `npm run check`; commit. Do not expand into voice-client rewrites.

### Task 4: Impeccable baseline critique and concrete visual contract

**Files:** Read existing brand/landing/dashboard sources and `docs/DESIGN.md`; create `PRODUCT.md` and scoped surface briefs after confirming product facts.
**Interfaces:** No functional changes; output is an evidence-backed list of UI changes with before screenshots.

- [ ] Capture confirmed product truth from the spec and repo in `PRODUCT.md`; do not invent missing audiences or product claims.
- [ ] Load Impeccable's new-work/refinement and Operate guidance as appropriate; preserve the approved green identity.
- [ ] Run critique's independent Assessment A (design/rubric) and B (detector/browser) using its required isolated reviewers. A must not see detector output before forming its verdict.
- [ ] Review landing, login, overview and requests first, then all remaining screens. Record specificity, hierarchy, heuristic scores, Kannada readability, mobile behavior and false positives.
- [ ] Prepare a concrete before/after direction: fewer repetitive containers, stronger product-specific hierarchy, useful empty states, visible freshness, clear primary actions.
- [ ] Record precise component/motion decisions and affected sections. A large departure from the approved identity requires user review, not silent redesign.
- [ ] Commit the product/context record and critique artifacts without repairing unrelated tool drift.

### Task 5: ReactBits motion with progressive enhancement

**Files:** New `components/motion/reveal.tsx`, `components/motion/landing-sequence.tsx`; landing/client interaction call sites; package files.
**Interfaces:** `Reveal({children, className?}: {children: React.ReactNode; className?: string})`; `LandingSequence({children, className?}: same props)`. Both render visible accessible content on the server.

- [ ] Fetch current ReactBits source and usage via MCP, beginning with FadeContent/AnimatedContent. Record source/license/version in the audit.
- [ ] Explain dependencies in the change: `motion` for local UI state, `gsap` for one landing sequence; no redundant animation framework or UI kit.
- [ ] Add regression tests asserting visible no-JS content, reduced-motion final state, keyboard/focus stability, and cleanup when navigating away mid-animation.
- [ ] Implement small client wrappers with visible-by-default markup. Do not copy ReactBits' `invisible` initial wrapper or its unnecessary noise/mask effects.
- [ ] Use Motion for a restrained mobile navigation or disclosure transition (120–200 ms). Use GSAP for one landing narrative sequence (350–600 ms, once); no scroll locking or currency count-up.
- [ ] Lazy-load landing GSAP, cancel contexts/observers/timers on teardown, and ensure both engines never own the same element.
- [ ] Confirm SSR/client rendering consistency, reduced-motion changes and failed chunk fallback. Compare route bundle output before/after; animation code must not enter dashboard chunks through shared imports.
- [ ] Run tests, build and `npm run check`; commit.

### Task 6: Landing, login and dashboard refinement

**Files:** Public site/dashboard/UI rows above; `lib/i18n/{en,kn}.ts` and tests where copy changes.
**Interfaces:** Preserve route URLs, form/API contracts, translation key parity and crop labels from `crops.name_kn`.

- [ ] Read Impeccable craft-floor immediately before edits. Work on landing/login first, then shell/overview, then each data screen in small commits.
- [ ] Add browser tests for navigation, filters, pagination, login pending/error states, read-only affordances, confirmations and empty/error/loading states before changing those interactions.
- [ ] Replace only critique-supported generic layout/copy patterns. Use existing brand assets and real product content; label illustrative walkthrough data as examples.
- [ ] Make navigation accessible by keyboard and touch; maintain focus on close, Escape behavior and accurate expanded/current state.
- [ ] Keep dashboard actions immediate. Preserve semantic tables and contain horizontal table scrolling; no page-wide overflow or crucial actions hidden on mobile.
- [ ] Verify all screens at 360, 390, 768, 1024 and 1440 px, plus Kannada and 200% zoom. Retain 44 px targets, visible focus and AA contrast.
- [ ] Capture rendered after screenshots and compare against baseline. Revert only this task's visual changes if they reduce usability; no blanket user-work reversions.
- [ ] Run route-specific browser checks, translation tests and `npm run check` before each commit.

### Task 7: Build, security headers and deploy configuration

**Files:** `next.config.js`, `vercel.json`, package files, existing CI files if present; add `.github/workflows/ci.yml` only if absent.
**Interfaces:** Existing auth, map/font resources and SSR continue to work under production headers.

- [ ] Run dependency audit and inspect advisories for installed versions; record severity, reachability and fix decisions. No `npm audit fix --force`.
- [ ] Add tests for same-origin website mutations, safe redirects and deployed security-header expectations.
- [ ] Review headers already present rather than duplicating them. Develop CSP from actual resource requirements; validate report-only before enforcement. Document nonces/inline-script requirements for Next and GSAP styles.
- [ ] Check cache controls, frame protections, referrer policy, HTTPS settings and route-specific permissions. Do not expand microphone access while voice UI is out of scope.
- [ ] Verify anonymous health and machine endpoints are not coupled unnecessarily to session refresh. Preserve their existing secret checks without live provider testing.
- [ ] Ensure CI runs install/check/build without production credentials or network side effects. Browser tests use isolated fixtures/test environment.
- [ ] Record deployed region, DB region, runtime and timeout constraints; change region only with measured evidence, not an assumed India region.
- [ ] Run production build and server smoke tests, header checks and `npm run check`; commit.

### Task 8: Browser, isolation and final critique acceptance

**Files:** `playwright.config.ts`, `tests/e2e/{public,auth,dashboard,accessibility,resilience}.spec.ts`, package scripts.
**Interfaces:** Add `npm run test:e2e` and `npm run test:a11y`; no real SMS/calls during either.

- [ ] Configure Playwright against a production-mode local server with reuse disabled in CI; redact credentials and keep authenticated storage state ignored.
- [ ] Cover public browsing, operator login/logout, protected redirects, each dashboard route, filters/pagination and direct forbidden mutations.
- [ ] Exercise two FPO sessions and read-only demo; switch/logout/login and confirm no earlier tenant's data survives through router/back cache.
- [ ] Simulate unavailable DB, slow responses, expired session, failed mutation and offline transition. Assert honest error states, usable retry and no repeated side effects.
- [ ] Test no-JS public content, failed motion chunk, reduced motion, Kannada, 200% zoom and all target widths.
- [ ] Run axe with no serious/critical violations; manually check keyboard order, screen-reader labels, contrast, mobile map/table interaction and focus.
- [ ] Run final Impeccable critique with isolated A/B reviewers; reuse B's detector output rather than rerunning in the parent. Run the changed-source detector once at final UI completion.
- [ ] Compare landing/login and representative data-heavy pages to baseline under repeatable mobile Lighthouse settings: target LCP ≤2.5 s, CLS ≤0.1; record measured results and INP as requiring field data. Do not invent scores.
- [ ] Run `npm run check`, `npm run build`, `npm run test:e2e`, `npm run test:a11y`; no unresolved critical/high security defects. Commit evidence and remaining blockers.

### Task 9: Local setup, environment matrix and release handoff

**Files:** `docs/LOCAL_SETUP.md`, `docs/ENVIRONMENT.md`, `docs/DEPLOYMENT_CHECKLIST.md`, `.env.example`, `README.md`, audit log.
**Interfaces:** Documentation distinguishes static preview, real website testing and deferred voice acceptance.

- [ ] Add copy-pastable local instructions: supported Node satisfying installed packages and `--env-file-if-exists`, `npm ci`, preserve an existing `.env.local`, configure Supabase, apply outstanding migrations to test project, generate types safely, create real operator, seed verified reference data, ingest, run dev.
- [ ] Fix `db:types` via a portable script that writes a temporary sibling file, validates nonempty generated output, and replaces `types.ts` only on success. Add failure-preserves-original tests before implementation.
- [ ] Document required website vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; `APP_URL` for configured public origin; identify actual runtime consumption from exact `process.env` references.
- [ ] Document optional/test-specific groups: data ingestion IDs/key/state/districts; `CRON_SECRET`; SMS Gate credentials/URL; Bolna key, tool secret and three agent IDs; missed-call secret; Plan B Lyzr/cookie vars explicitly deferred. Confirm every listed variable against code; don't imply unused variables affect runtime.
- [ ] Mark secret/public, consumer, local/Vercel/CI destination, required scenario, safe default and verification for each variable. Never include real values.
- [ ] Explain Supabase callback allowlist using current `/auth/callback` implementation, RLS/operator setup, public HTTPS tunnel for later Bolna testing and SMS phone prerequisites; no calls/SMS in this phase.
- [ ] Document fault recovery, scheduled ingest ownership/freshness monitoring, alert handling, rollback, backup checks and new migration rollout without editing applied files. Do not promise cron schedules that are not deployed.
- [ ] Include explicit deferred acceptance: real Bolna calls/webhooks, SMS delivery, live RLS if blocked, infrastructure configuration and actual deployment require separate approval.
- [ ] Validate guide commands in a clean test environment without overwriting user secrets; record anything not executable here.
- [ ] Update the audit with addressed IDs, tests, screenshots, dependency notes, open risks and a go/no-go decision; commit and hand off for website review. Do not push/deploy automatically.

## Plan self-review

- Spec coverage: targeted identity-preserving refresh (4–6), motion safety (5, 8),
  authorization (2), resilience (3), deploy configuration (7), evidence (8), local
  setup/environment/release (9). Voice remains deferred throughout.
- Review-focus scenarios each have named owning tests/tasks above.
- Test-only browser dependencies and motion dependencies need documented reasons.
- Unit success does not substitute for browser, real RLS, external configuration
  or production-mode verification.
- Findings discovered during implementation may require extra bounded tasks;
  record evidence and obtain approval if they change scope or behavior.

## Execution checkpoint — 2026-12-23

Implemented and committed: user-only login UI/provisioning, proxy cookie/cache
fixes, website mutation-origin guards, patched dependencies, safe type generation,
public browser/axe CI, bounded landing/navigation motion, crop/week filter
recovery, explicit forecast values, and local/environment/release guides.

Verified sequentially: `npm run check` (387 tests), production build within
`npm run test:e2e` (12 tests), and `npm audit` (0 advisories). Independent review
found no confirmed Critical/Important defects; its percentile-label clarity
observation was elevated and fixed with a regression test.

**Not the end of the full plan:** authenticated two-FPO/read-only RLS checks,
operator mutation-timeout acceptance, all dashboard viewport/Kannada/zoom
review, field performance and deployed infrastructure remain gated. Public
browser success does not establish these. An authorized admin must revoke the
previously deployed public demo account/sessions before release. No real
voice/SMS test or deployment was performed.
