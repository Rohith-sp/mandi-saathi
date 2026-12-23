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

## Verified baseline after initial patches

- `npm ci --no-audit --no-fund`: exit 0; no manifest/lockfile change.
- `npm run check`: exit 0, 356 tests / 33 files; lint and typecheck pass.
- `npm run build`: exit 0; production routes compile.
- After AUTH-03/04: `npm run check` exit 0, 377 tests / 35 files. Production build rerun remains part of subsequent acceptance.
- Existing provider tests mock calls; no real voice or SMS acceptance claimed.
- No real environment values read/printed, production migrations applied or data modified.

## Remaining execution

- [ ] Security/session/mutation review and regression coverage.
- [ ] Failure recovery and timeout review.
- [ ] Rendered before/after critique and responsive UI work.
- [ ] Selective ReactBits/Motion/GSAP integration.
- [ ] Production browser/accessibility checks.
- [ ] Local setup/environment/release and rollback guide.
- [ ] Independent final branch review.

## Decisions

- Continue in the user-requested bug-fix branch; no second worktree created.
- Ignore local credentials/generated artifacts, not application source or plan.
- Remove public demo access controls/provisioning; retain read-only protections.
- Do not disable accounts or revoke sessions on production without authorization.
- No deployment or real voice/SMS testing in this phase.
- Origin guard is defense in depth: headerless non-browser requests still need normal session/FPO checks; it does not replace RLS or authentication.
