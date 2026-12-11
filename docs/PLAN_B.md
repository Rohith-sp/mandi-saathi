# Plan B: browser voice agent (Lyzr) instead of a phone call

Status: approved (self-serve + OTP), 2026-12-11. Gated on the three checks below; nothing built yet. Plan A (Bolna phone call) is unchanged and stays the primary path. SMS for both plans goes through the local Android SMS gateway (see "SMS" below).

## Plan A and Plan B

- **Plan A (phone):** farmer gives a missed call (agent calls back) or calls directly; agent asks crop, quantity, village; `/api/advise` runs; call ends; details by SMS.
- **Plan B (web):** same conversation, but in a browser on the farmer's phone. Phone number verified by OTP first. After the conversation, details by SMS. Needs a smartphone and data, so Plan A stays better for feature-phone farmers.

## Why

If the Bolna phone agent is not ready or not reliable for the demo, the farmer can talk to the same agent in a browser. Everything after the conversation stays as it is: `/api/advise` computes the options, writes `sale_requests`, and sends the SMS. Only the channel changes from phone call to browser call.

Lyzr's voice agent runs over WebRTC (LiveKit): our server calls `POST https://voice-livekit.studio.lyzr.ai/v1/sessions/start` with the agent ID and an `x-api-key`, gets back a LiveKit URL and token, and the browser joins the room with a LiveKit SDK.

## Conflict with current docs (owner decision needed)

`AGENTS.md` ("Do not build a farmer-facing app or text input channel") and `PRD.md` non-goals ("A farmer-facing app or text input. Farmer input is voice only.") rule this out as written. Plan B keeps input voice-only, but it is still a farmer-facing web page. If we go ahead, update both files in the same PR.

Two ways to run it:

| | A. Operator-assisted (recommended) | B. Self-serve public link |
|---|---|---|
| Who holds the device | FPO operator's phone or laptop, farmer speaks | Farmer's own smartphone |
| Where the phone number comes from | Operator types it, behind existing login | Farmer must enter it; needs OTP |
| SMS abuse risk | None (logged-in operators only) | Anyone can text any number without OTP |
| Fits "farmer input is voice only" | Yes | Only if the number is not typed by the farmer |
| Extra work | None beyond the page | OTP flow + rate limits |

A spoken phone number transcribed by STT is not acceptable: one wrong digit texts a stranger.

**Decision (2026-12-11, owner): B, self-serve public link with OTP.**

OTP design:
- Our own OTP sent through the local SMS gateway, not Supabase phone auth. Farmers must not become Supabase auth users: dashboard RLS keys off `auth.uid()`, and a farmer session must never reach operator data.
- `POST /api/voice/otp/start { phone }`: generate a 6-digit code with `crypto.randomInt`, store only its HMAC in a `voice_otps` table (phone hash, code hash, expires in 5 min, attempts), send it with `sendSms` kind `otp`.
- `POST /api/voice/otp/check { phone, code }`: constant-time compare, max 5 attempts per code, single use. On success set an HttpOnly, Secure, SameSite=Strict cookie holding an HMAC-signed `{ phone, exp }` (15 min).
- `/api/voice/session` reads the phone only from that cookie, never from the request body.
- Rate limits in the same table (Vercel has no shared memory): max 3 codes per phone per hour and a per-IP cap on `otp/start`. These also protect the gateway SIM's daily SMS limit.
- Phone entry is the one typed field. It is identity, not crop/quantity input, so "farmer input is voice only" still holds for the advice itself.

## Gates (must pass before any code)

1. **Kannada quality.** Playground test (normal call, unsupported crop, "what is today's price?", "you decide for me", mumbled input): natural Kannada, correct transcription, never states a price on its own.
2. **Mid-call tool call.** Add one Lyzr custom tool pointing at a request bin (webhook.site). In one Playground session confirm: the tool fires during the conversation, the JSON arguments match the schema, the secret header arrives, and some session identifier is present. If the tool does not fire mid-call, Plan B is dead: invariant 1 (the LLM never computes numbers) depends on it.
3. **Per-session variables.** Confirm `sessions/start` accepts dynamic variables or metadata so our server can inject `caller_phone` and `call_id` (the room name). The LLM must not carry these by reciting them.

## Build list (only if gates pass)

1. `app/api/voice/session/route.ts`: verified-phone cookie check, then call Lyzr `sessions/start` server-side with `agentId`, `caller_phone`, `call_id`; return `{ url, token, roomName }`. `LYZR_API_KEY` and `LYZR_AGENT_ID` are server-only env vars.
2. `/api/advise`: unchanged contract. Accept a separate `LYZR_TOOL_SECRET` in `lib/auth.ts` alongside the Bolna secret, so either can be revoked alone.
3. Pool interest: Lyzr has no documented post-call webhook. Either add a second tool `record_pool_interest` and a small route that sets `sale_requests.pool_interest` by `call_id`, or drop pool interest from Plan B and say so in the demo.
4. One public page (`app/talk/page.tsx`): phone + OTP step, big mic button, live transcript, and a "details sent by SMS" end screen. No options table on the page: results go only by SMS, same as Plan A.
5. Agent prompt: copy `docs/bolna-prompts.md` into Lyzr, plus the rule "speak only `say_amount` from the tool result". Keep it in `docs/lyzr-prompts.md`.
6. Docs: `PRD.md` non-goals, `AGENTS.md`, `docs/API.md` (new route), `.env.example` (new vars).

## SMS (both plans)

Decision (2026-12-11, owner): Plan A and Plan B both send SMS (advice, pool confirm, OTP) through a local Android SMS gateway: an Android phone with an Indian SIM running an open-source gateway app (e.g. SMS Gate / sms-gate.app or textbee.dev; pick after checking current docs) that exposes an HTTP API, via its cloud relay so Vercel can reach it.

- Why: Twilio trial texts only verified numbers from an international sender; the gateway texts any Indian number from a normal +91 number, Kannada included, without DLT registration.
- Code: `lib/sms/client.ts` gets an `SMS_PROVIDER=android|twilio` switch; `sendSms` keeps its contract (never throws, failures go to `sms_log`). Twilio stays as fallback.
- Limits: a personal SIM allows roughly 100 SMS a day and must not be used for bulk sending. Fine for demo and a small pilot.
- Production: DLT-registered sender and templates via MSDG (C-DAC, through the state agriculture department) or a registered Indian provider.
- Needs: one spare Android phone with an SMS pack, on and online during the demo.

## Lyzr agent settings to fix now

- Prompt still says "Ask in order: 1) which crop"; the greeting already asks for the crop. Replace with the `docs/bolna-prompts.md` flow.
- Background audio: turn off `OFFICE_AMBIENCE` (hurts STT, odd on a farmer call). Keyboard sound during tool calls is fine.

## Not changing

Bolna agent and its telephony, `/api/bolna/*`, pooling job, SMS templates, dashboard pages.
