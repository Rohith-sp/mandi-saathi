# Plan: from here to submission (as of 2026-12-11)

Single plan for the remaining work. `docs/TASKS.md` stays the checklist; `docs/PLAN_B.md` holds the Plan B design. The previous version of this file (dated 2026-12-01) is in git history.

Owners: **Me** = the coding agent in this repo. **Team** = teammates on Bolna and telephony. **User** = Rohith (accounts, phones, decisions).

## Where we are

- Done and tested: advice API, calc, price ingestion, forecasts, pooling, dashboard, landing page. `npm run check` passes: 179 tests. Migrations 0000–0008 applied; 2,638 villages and 11 mandis seeded; 0 warehouses.
- Not done: nothing is deployed; no voice agent is wired to the live API; SMS code still uses Twilio, which is being removed (T1.8).
- Decided on 2026-12-11:
  - Plan A: phone call (Bolna).
  - Plan B: browser voice (Lyzr) on a self-serve link with OTP.
  - SMS for both plans: local Android gateway only. Twilio is removed from the project.
  - Phone calling: Bolna. Backup if Bolna fails: Edesy trial (Indian, Kannada advertised) or Lyzr telephony via Plivo/Telnyx; decide after the Lyzr checks (P3).
  - Storage loan: stays deferred, per the Round 2 section of TASKS. No warehouse is seeded.

## Step 1: fix-ups now (Me, no blockers)

1. **SMS gateway choice: SMS Gate for Android (sms-gate.app).**
   - Why: Apache-2.0, free cloud relay, HTTP Basic auth. The env names already in `.env.example` (`SMS_GATEWAY_URL/USER/PASSWORD`) match it.
   - Rejected: textbee. Its free tier is 50 SMS/day and its licence is AGPL.
2. **`PROGRESS.md` credentials table:** SMS row changes from Twilio to the gateway.
3. **`docs/TASKS.md`:** T0.3 note says warehouses are deferred.
4. **`INSTRUCTIONS.md`** is untracked. User decides whether it is committed.

## Step 2: blocked on people (exact asks)

| # | Ask | Owner | Unblocks |
|---|---|---|---|
| P1 | Vercel project linked to the repo; env vars from `.env.example` set in Vercel and GitHub Actions secrets; Supabase auth redirect set to the Vercel URL | User | Everything hosted: Bolna and Lyzr tools need a public URL, plus cron and a real SMS test |
| P2 | Spare Android phone with an SMS pack. Install SMS Gate and sign up for cloud mode. Give the username and password; I put them in `.env.local`, and the user puts them in Vercel. | User | T1.8 live test, OTP, demo SMS |
| P3 | Lyzr checks: (a) Kannada Playground test; (b) a custom tool pointed at webhook.site fires mid-session, with headers and a session id; (c) dynamic variables can be set per session at `sessions/start` | User | Plan B build |
| P4 | Telephony answers for the missed-call option: (a) is the number farmers dial Indian? (b) can Bolna outbound reach unverified numbers? (c) which Bolna variable carries the farmer's number on an outbound advice call, so `/api/advise` gets `caller_phone`? | Team | Missed-call build |
| P5 | New submission date, now that the deadline is extended | User | Scheduling of step 4 |

## Step 3: build (Me)

### 3.1 T1.8 Local SMS gateway (buildable now, unit-tested with mocked `fetch`)

- Replace the Twilio sender in `lib/sms/client.ts` with the gateway sender. `sendSms` keeps its contract: it never throws, and failures go to `sms_log`. If the gateway env vars are missing, the existing `sms_not_configured` path applies.
- Remove the `twilio` npm dependency and the `TWILIO_*` env vars (`.env.example`, Vercel). `TEST_PHONE` stays.
- Android send: `POST {SMS_GATEWAY_URL}/3rdparty/v1/messages`, Basic auth, body `{ textMessage: { text }, phoneNumbers: [e164] }`, timeout of about 5 s. Store the returned message id in `sms_log.provider_id`.
- Phone numbers are normalised to E.164 `+91…` in one helper.
- `sms_log.kind` is free text in 0001, so the new `otp` kind needs no migration. `sms_log` never stores the message body, which keeps OTP codes out of the table.
- Tests in `tests/sms.test.ts`:
  - The request shape matches the gateway API.
  - A non-2xx response or a timeout produces `queued:false` and a failed `sms_log` row.
  - Missing env vars produce `sms_not_configured`.
- Done when: `npm run check` passes, and after P2 one advice SMS reaches an unverified Indian number in Kannada, within 3 segments.

### 3.2 Plan B: browser voice (after P1 and P3 pass)

Design in `docs/PLAN_B.md`. Build order:

1. Migration `0009_voice_otp.sql`: table `voice_otps` (phone_hash, code_hash, expires_at, attempts, ip_hash, created_at). RLS on, no policies, so it is service role only.
2. `lib/voice/otp.ts`, pure apart from the DB calls:
   - Generate a 6-digit code with `crypto.randomInt`.
   - Store the HMAC of the code, never the code itself.
   - Compare in constant time.
   - Each code: 5-minute expiry, at most 5 attempts, single use.
   - Rate limits: 3 codes per phone per hour, plus a per-IP cap.
3. `POST /api/voice/otp/start`:
   - Send the code with `sendSms` kind `otp`.
   - If `queued:false`, return `{ error: "otp_not_sent" }`.
   - Never use the `TEST_PHONE` fallback for OTP.
4. `POST /api/voice/otp/check`: on success, set an HttpOnly, Secure, SameSite=Strict cookie with the HMAC-signed `{ phone, exp }` (15 min), using `VOICE_COOKIE_SECRET`.
5. `POST /api/voice/session`:
   - Read the phone from the cookie only.
   - Call Lyzr `sessions/start` with `agentId`, the `caller_phone` and `call_id` dynamic variables, and `roomName`.
   - Return `{ url, token, roomName }`.
6. `lib/auth.ts`: accept `LYZR_TOOL_SECRET` on `/api/advise` alongside the Bolna secret.
7. `app/talk/page.tsx`, a public page, works at 360 px:
   - Phone step, then OTP step, then a mic button with the live transcript.
   - End screen: "details sent by SMS".
   - Adds `livekit-client`. Reason: Lyzr exposes only LiveKit WebRTC.
8. Lyzr agent prompt in `docs/lyzr-prompts.md`: copied from `docs/bolna-prompts.md`, plus "speak only `say_amount`". Turn off `OFFICE_AMBIENCE`.
9. Tests:
   - OTP: expiry, attempts, rate limits, constant-time check.
   - Cookie: sign and verify, tamper rejection.
   - Session route: rejects a request with no cookie.

**Gap: pooling without Bolna.** Plan B covers advice and SMS. Pool consent and pool confirmation are Bolna calls today. If Bolna is out:
- Add a question to the Lyzr prompt: "Would you join a shared truck?" The agent passes the answer as a `pool_interest` argument to a second tool, `record_pool_interest` (route updates `sale_requests` by `call_id`).
- Add an operator yes/no control on the pool detail page, so the operator records confirmations heard by phone. The confirmation SMS still goes out.

### 3.3 Missed-call callback for Plan A (optional, after P4)

Baseline stays direct inbound calling.

1. If added: `POST /api/telephony/missed-call`, the missed-call webhook of whatever telephony provider the team uses with Bolna.
   - Validate that provider's request signature.
   - Reject or hang up so the caller pays nothing.
   - Then call `bolnaOutboundCall` (`lib/bolna/client.ts`) with the advice agent and the caller's number.
2. Limit to one callback per number per 10 minutes.
3. Mask the phone in logs.

### 3.4 Docs with each change

`docs/API.md` (contracts once built), `.env.example`, `docs/TASKS.md` checkboxes, `docs/test-log.md`.

## Step 4: prove and package

Follows the Round 2 table in `docs/TASKS.md`:

1. Deploy (P1).
2. Rehearse two 15-quintal Srinivaspur tomato calls.
3. Run pooling to Bangarpet APMC and confirm.
4. Fill in the voice test log (T2.7).
5. Field feedback (T3.2).
6. Video (T3.3), with Plan A or Plan B, whichever works on the day.
7. Deck: add the SMS production path, a DLT-registered sender via MSDG (C-DAC) or a registered provider.
8. Submit (T3.5) by the date from P5.

## Order of work

1. Me: Step 1 and 3.1 now.
2. User and team: P1–P5 in parallel.
3. Me: 3.2 once P1 and P3 are done. 3.3 only if P4 says yes.
4. Everyone: Step 4.

## If late, cut in this order

1. Missed-call callback.
2. Plan B pooling tools: keep the operator yes/no control only.
3. Plan B entirely: demo on Plan A, mention Plan B in the deck.

Do not cut T1.8, deploy, or the rehearsal.
