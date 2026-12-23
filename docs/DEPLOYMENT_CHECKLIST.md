# Deployment gate and rollback

This branch is **not authorization to deploy**. Review changes and obtain
separate deployment approval.

## Before release

- [ ] Existing Auth users, including any former demo account, remain unchanged.
  Do not disable, delete or revoke sessions as part of this website patch.
- [ ] Rotate previously public/compromised credentials where applicable;
  remember git history cannot be made secret with `.gitignore`.
- [ ] Configure production vars per `ENVIRONMENT.md`; verify only public
  Supabase URL/key reach client bundles.
- [ ] Run CI on the target Node version (24 LTS recommended).
- [ ] `npm ci`, `npm run check`, `npm run build`, `npm run test:e2e`,
  `npm run test:a11y`, `npm audit` succeed sequentially.
- [ ] Use two FPO operators and one read-only operator in a **test project**
  to verify data isolation, direct mutation denial, expired sessions and
  account switching. Public browser redirects are not proof of live RLS.
- [ ] Review authenticated screens at 360/390/768/1024/1440 px, Kannada,
  keyboard-only and 200% zoom; ensure real tables/maps remain usable.
- [ ] Review Impeccable before/after evidence. Public automated checks are not
  a substitute for authenticated operator workflow review.
- [ ] Check Supabase backup/restore availability. Review pending migrations
  with `db push --remote --dry-run`; no remote reset or editing applied SQL.
- [ ] Auth redirect allowlist includes the deployed `/auth/callback`.
- [ ] Verify HTTPS/headers and the actual origin presented to mutation routes
  through Vercel or any reverse proxy.
- [ ] Review an actual browser resource inventory before enforcing CSP.
  Existing protective headers remain; this branch does not claim a fully
  deployed CSP or safe blanket wildcard policy.
- [ ] Confirm the deployment region against database placement and measured
  latency. This branch does not relocate production.

## Operations

- Health: `/api/health` reports DB errors as 503, not a successful empty result.
  Inspect per-crop freshness, not only the newest global price.
- Price ingestion: the GitHub ingestion workflow is **manual only** in this
  repo. Existing documentation identifies a laptop timer; its actual status
  was not checked here. Assign a reliable ingest owner and alert path before
  relying on daily freshness.
- Forecasts are scheduled weekly; pool and SMS-status workflows require
  `APP_URL`/`CRON_SECRET` and an available deployed server. Verify successful
  workflow runs after approved deployment.
- Alert on 5xx/503, auth-refresh errors and stale active-crop prices without
  recording phone numbers, debts, transcripts or tokens.
- Do not repeat uncertain pool/call/SMS mutations blindly after a timeout.
  Inspect persisted status/provider delivery evidence first.
- Use pending controls and explicit retry for recoverable reads. A healthy
  database with no requests is different from an unavailable database.

## Rollback

1. Stop new side-effecting actions if failure is suspected.
2. Record the failing release SHA, route/status and sanitized correlation
   evidence; do not export farmer data into a public issue.
3. Restore the last known-good Vercel deployment after authorized review.
4. Roll back code/config independently; do not revert database migrations
   automatically. Prefer a reviewed forward migration compatible with both
   releases and restore from backup only through an authorized procedure.
5. Recheck login/logout, per-FPO reads, health/freshness and headers.

## Deferred external acceptance

Bolna agent/call behavior, real SMS delivery, gateway phone availability,
missed-call callbacks, live RLS and production infrastructure are not certified
by unit tests. Record their outcome separately when testing is authorized.
