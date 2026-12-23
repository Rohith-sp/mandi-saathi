# UI critique and verification — 2026-12-23

Method: independent Assessment A (design/source) and Assessment B (mechanical
detector), followed by production-browser tests. No authenticated live records
were inspected. This is not a full authenticated visual acceptance.

## Baseline

Assessment A provisional heuristic score: **20/40**, source-only. It recommends
refreshing the existing identity, not replacing it. Strengths: agricultural
photography, Kannada, sourced examples, confidence/range framing, semantic
navigation and walkthrough controls.

Assessment B scanned the landing, login and dashboard directories: **zero
detector findings** (`[]`). This did not establish aesthetic/accessibility
quality; the browser subsequently found a real link accessibility issue.

Baseline rendered captures: landing/login at 390 and 1440 px, generated locally
under `/tmp/opencode/before-*.png` (ephemeral evidence, not committed assets).

## Changes tied to findings

| Finding | Response |
|---|---|
| Public demo entry no longer permitted | Removed credentials, autofill, credential module and provisioning option; translated entry links now say operator sign-in |
| Unnecessary repeated card framing | Removed landing heading eyebrow pills; changed the reasons section to a quieter divided layout |
| Excess existing motion | Small, once-only heading reveals rather than background spectacles; no financial count-up |
| Hidden mobile navigation overflow | Restore visible thin scrollbar; preserve labels/active state, use one short active-background transition |
| Internal crop-ID filter | Dropdown uses real database crop names, including Kannada; visible labels and clear-filter action |
| Filtered empty result looked like missing ingestion | Distinct no-match message; clear filters preserves recovery |
| Impossible/non-Monday dates | Validate actual calendar dates, normalize chosen day to Monday, regression tests |
| Incomparable forecast bars | Replace independently scaled graphics with explicit low/middle/high values; amounts unchanged |
| Link only distinguishable by color | Add persistent underline; caught by axe, fixed and retested |

## Browser evidence

`npm run test:e2e` uses a local production build with an unreachable loopback
backend and dummy keys. After fixing the underline: **12/12 checks pass**:

- Landing/login overflow and heading visibility at 360, 390, 768, 1024, 1440 px.
- All seven unauthenticated dashboard routes redirect to login.
- No public demo credentials or autofill affordance.
- Visible public content without JavaScript and under reduced motion.
- Kannada login remains available.
- Failed login re-enables the submit button.
- Axe: no serious/critical automated violations on landing/login.

## Still required before release

Authenticated before/after screenshots and operator workflows with test accounts,
multi-FPO/RLS integration, keyboard review of data-heavy tables/maps, Kannada at
200% zoom, performance measurements and actual external-service acceptance.
No Lighthouse scores or live-RLS certification are inferred from these tests.

Rendered after captures were also read for landing/login (390/1440). Impeccable
`shot` could not find a system browser, so Playwright Chromium captured them.
Final changed-source detector returned one advisory for the mascot's existing
bounce easing; it was replaced with decelerating easing.
