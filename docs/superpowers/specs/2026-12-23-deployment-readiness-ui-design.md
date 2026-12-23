# Deployment readiness and intentional UI

## Intent and approval

The user approved a targeted refresh and deployment audit, then requested an
implementation plan only on 2026-12-23. Preserve the agricultural identity,
English/Kannada support, existing functionality and operator workflows. Improve
visual quality without replacing the product with an animation showcase.

## Scope

- Public landing page, login and every existing dashboard screen.
- Website authentication, authorization, error recovery, data access and build.
- ReactBits-sourced motion, implemented selectively with Motion and GSAP.
- Local setup, environment reference and deployment acceptance checklist.
- No actual deployment, production account changes or live calls/SMS.
- Voice-agent configuration and live voice acceptance are deferred. Existing
  voice regression tests remain mandatory; do not change calculation formulas.

## Approaches

1. **Targeted refresh and hardening — selected.** Retain Next.js, Supabase,
   existing green identity and useful components; fix verified problems and
   reshape repetitive sections. Lowest regression risk.
2. Complete visual rebuild — rejected for this iteration because it discards
   useful work and expands deployment risk without evidence of need.
3. Animation-only polish — rejected because broken builds, access boundaries,
   error recovery and mobile usability matter more than decorative effects.

## Surface direction

Landing is Persuade: a clear explanation of phone advice, price comparisons and
FPO coordination, using real product evidence rather than invented impact.
Login and dashboard are Operate: immediate actions, legible tables, honest
freshness, restrained typography and predictable navigation.

Keep recognizable brand assets and Kannada labels. Remove generic repeated
cards, unnecessary badges, ornamental gradients and repetitive copy where
rendered review establishes that they weaken hierarchy. Do not replace real
copy or claim evidence without verification.

## Motion contract

- Fetch candidate source through ReactBits MCP and record component, source,
  license and adaptations. Candidates examined: FadeContent and AnimatedContent.
- Use the `motion` package's React API for small state/navigation transitions;
  use GSAP/ScrollTrigger for one coordinated landing-page reveal sequence.
- No two engines controlling the same element. No GSAP in dashboard routes.
- Prefer transform/opacity. UI transitions: 120–200 ms; landing sequences:
  350–600 ms, once per entry, no scroll hijacking.
- No animated currency, rankings, quantities or misleading count-up metrics.
- Content is visible in server-rendered HTML, with JavaScript disabled or a
  failed animation import. Reduced motion shows immediate final states.
- Unmount cancels timers, observers, listeners and animation contexts.
- No cursor trails, particle backdrops, flashing effects or mandatory autoplay.

## Security and reliability contract

Preserve per-FPO RLS and server-side authorization on every mutation. Public
demo login must be removed per the user's execution amendment: remove credential
display/autofill and public provisioning, preserve read-only safeguards, and
require authorized revocation of the deployed account before release. Never hide a failure behind an empty result or
report a failed health check as success. Retry only safe reads, with finite
timeouts; do not automatically repeat non-idempotent writes or outbound calls.

Never read or print `.env.local` values, use service-role credentials in browser
code, commit credentials, mutate production data for tests, disable RLS or edit
applied migrations. Verify deployment headers/CSP against actual scripts,
Supabase, fonts and map resources. Introduce no infrastructure without evidence.

## Known baseline

On this branch: `npm run check` passes lint but fails type checking at
`lib/supabase/server.ts:24`; the SSR client return type is incompatible with
`Db`. `npm test` independently passes 354 tests across 32 files. This does not
prove production readiness or live RLS correctness.

Repository now includes migrations through `0023`; earlier setup instructions
mentioning only `0000`–`0011` are outdated. SMS is Android SMS Gate, not Twilio.
ReactBits MCP is available. Clearly login failed because its daemon was
unavailable; track execution in the repository unless it becomes available.

## Acceptance

Production build, lint, strict type checks and all tests pass; website browser
tests and accessibility checks pass at the specified viewports. No unresolved
critical/high security findings; explicitly record deferred external checks.
Impeccable compares rendered before/after evidence. The user reviews the final
website before separately authorizing deployment.
