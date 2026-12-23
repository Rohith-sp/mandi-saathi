# Deployment readiness audit

Branch: `fix/deployment-readiness-ui`. Execution authorized 2026-12-23.
This is an evidence ledger, not a claim that every possible defect is found.

## Findings and checks

| ID | Finding | State | Evidence |
|---|---|---|---|
| DEP-01 | Installed Supabase SSR 0.4.1 did not satisfy manifest/lockfile ^0.12.7; typecheck failed at server.ts:24 | Resolved locally | `npm ls` reproduced invalid version; `npm ci`, `npm run check` and `npm run build` now exit 0 without type casts |
| AUTH-01 | Public credential display/autofill and provisioning conflict with user-only launch | Removed from source | English/Kannada server-rendered login tests first failed on credential display, now pass; deleted shared credential module and provisioning switch |
| AUTH-02 | Previously published demo credentials can still authenticate until revoked in Supabase | Release blocker requiring authorized admin | Removing UI does not revoke passwords or sessions; no account/data mutations performed |
| SEC-01 | Browser auth artifacts/test outputs require ignore rules | Added | `.auth/`, `playwright/.auth/`, `test-results/`, `playwright-report/`, `.superpowers/`, local reference seed input |
| AUTH-03 | Proxy dropped SSR cache headers and earlier cookies on repeated writes | Fixed | `tests/session.test.ts` reproduced missing cookie before fix; now verifies cookies and private/no-store headers survive multiple writes |
| AUTH-04 | Cookie-authenticated mutations lacked explicit Origin/Fetch Metadata checks | Hardened | `tests/mutation-origin.test.ts`: 15 route rejection cases plus valid-origin/malformed-origin coverage; no DB clients constructed for denied origins |
| DEP-02 | Dependency audit reported 9 advisories including critical dev-tool and high Zod findings | Resolved in dependency graph | Vitest 5 / Zod 4 and safe transitive updates; no force install; `npm audit` now reports 0 |
| DATA-01 | `db:types` redirected straight into tracked types, truncating them on CLI failure | Fixed | Safe generator plus 4 regression tests; no real schema generation executed |
| FILTER-01 | Impossible dates reached Postgres, and non-Monday choices missed the sale week | Fixed | Invalid-date and year-boundary normalization tests |
| UI-01 | Crop filters required internal IDs; empty filtered results implied missing source data | Fixed | Crop dropdown uses DB names/Kannada; visible labels, clear filters, distinct no-match copy; 2 rendering tests |
| UI-02 | Forecast graphics used different per-row scales | Simplified | Explicit low/middle/high values replace misleading bars; original numeric values unchanged |
| A11Y-01 | Walkthrough link depended on color alone | Fixed | Axe initially failed; persistent underline added; browser checks now pass |

## Verified baseline after initial patches

- `npm ci --no-audit --no-fund`: exit 0; no manifest/lockfile change.
- `npm run check`: exit 0, 356 tests / 33 files; lint and typecheck pass.
- `npm run build`: exit 0; production routes compile.
- After AUTH-03/04: `npm run check` exit 0, 377 tests / 35 files. Production build rerun remains part of subsequent acceptance.
- Latest `npm run check`: exit 0, **387 tests / 38 files** after dependency, generator, filter, motion and forecast-label changes.
- Latest `npm run test:e2e`: exit 0, **12/12**, production build included; fake local backend only.
- `npm audit`: **0 advisories** at verification time; not a guarantee about future advisories.
- `git diff --check`: exit 0.
- Final Impeccable changed-source detector: one advisory for existing mascot bounce easing; changed to decelerating easing. No full authenticated visual acceptance inferred.
- Read rendered before/after landing/login captures using Playwright. Impeccable `shot` could not find system Chrome; Playwright Chromium supplied the browser fallback.
- Existing provider tests mock calls; no real voice or SMS acceptance claimed.
- No real environment values read/printed, production migrations applied or data modified.

## Remaining execution

- [x] Initial security/session/origin regression coverage; full live RLS acceptance remains gated.
- [ ] Full authenticated failure recovery and mutation-timeout review.
- [x] Public before/after critique, responsive checks and focused dashboard source refinements.
- [x] Selective ReactBits/Motion/GSAP integration with progressive enhancement.
- [x] Public production-browser/accessibility checks; authenticated screens remain gated.
- [x] Local setup/environment/release and rollback guide.
- [x] Independent final branch review: no confirmed Critical/Important findings; release approval explicitly withheld pending integration gates.

## Decisions

- Continue in the user-requested bug-fix branch; no second worktree created.
- Ignore local credentials/generated artifacts, not application source or plan.
- Remove public demo access controls/provisioning; retain read-only protections.
- Do not disable accounts or revoke sessions on production without authorization.
- No deployment or real voice/SMS testing in this phase.
- Origin guard is defense in depth: headerless non-browser requests still need normal session/FPO checks; it does not replace RLS or authentication.
- Node 24 LTS is recommended; Vitest 5 requires Node 22.12+, 24 or 26+.
- Browser dependencies are test-only. Motion/GSAP are justified by the requested restrained navigation/landing animation, with recorded upstream licensing.
- The reference seed input is removed from the Git index while preserved locally; it was previously tracked, so ignore rules alone did not protect it.
- Ruling: do not claim the full 9-task plan complete. Authenticated RLS, operator side effects, data-heavy visual acceptance and production infrastructure are still unverified.
- Review follow-up: elevated misleading Kannada percentile-as-extrema wording to important financial clarity; added a failing translation regression, retained P10/P50/P90 with plain-language labels.
- Deferred minor: years 0001–0099 normalize through an existing `Date.UTC` legacy-year behavior; practical current sale dates are unaffected. A supported historical date range should be specified before expanding that scope.
- Deferred minor: Vitest emits a future config-loader warning for the current `.ts` configuration; checks still pass. No warning suppression added.

## Committed execution checkpoints

- `59f75aa`: remove public demo login/provisioning and record baseline.
- `445c0dc`: retain auth refresh cookies/cache protections; guard website mutation origins.
- `f6df0e6`: patch dependency graph, safe type generation, production public browser tests and CI; untrack the local seed input.
- `28c18e7`: restrained motion, filter recovery/date validation and clearer forecast display.

Before release, provide isolated Supabase test accounts/data for authenticated
acceptance. Existing production credentials were not used to bypass that gate.
