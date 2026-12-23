# Launch guide (steps only you can do)

Everything the code can do is done and pushed on `feat/missed-call-callback`. These steps need your accounts, keys or decisions. Do them in order: later steps use values from earlier ones. Tick each box and run its "Check" line before moving on.

Demo scope: Kolar district, tomato only. Variable names are in `.env.example`.

## 0. Merge the branch

- [ ] Open a PR from `feat/missed-call-callback` into `main` and merge it (Vercel deploys from `main`).
- Check: `main` contains `app/api/missed-call/route.ts` and `supabase/migrations/0009_missed_calls.sql`. Migration 0009 is already applied to the live database; do not run it again.

## 1. Make the secrets

Generate four random strings (any 32+ characters). Keep them in a password manager; you will paste each one in more than one place.

```bash
openssl rand -hex 24   # run four times
```

| Name | Used in |
|---|---|
| `BOLNA_TOOL_SECRET` | Vercel, Bolna tool headers, Bolna webhook URL |
| `MISSED_CALL_SECRET` | Vercel, the missed-call trigger (step 7) |
| `CRON_SECRET` | Vercel, GitHub |
| `VOICE_COOKIE_SECRET` | Vercel only, and only if you build Plan B |

## 2. Supabase (dashboard, project `mandi-saathi`)

- [ ] Project Settings, API: copy the Project URL (`NEXT_PUBLIC_SUPABASE_URL`), the anon/publishable key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) and the service-role key (`SUPABASE_SERVICE_ROLE_KEY`).
- [ ] Rotate the service-role key if it was ever pasted into a chat, a screenshot or a commit. Copy the new one.
- [ ] Authentication, Providers, Email: turn on leaked-password protection (it is off now; the advisor warns about it).
- Check: the three values are in your password manager. You will set Auth URLs in step 4.

## 3. data.gov.in

- [ ] Sign in at data.gov.in, My Account, copy your API key (`DATA_GOV_API_KEY`).
- Keep the two resource IDs already in `.env.example` (`DATA_GOV_RESOURCE_ID`, `DATA_GOV_HISTORY_RESOURCE_ID`).
- Check: `curl "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=<KEY>&format=json&limit=1"` returns a record, not an error.

## 4. Vercel (first deploy)

- [ ] Import the GitHub repo as a new project. Framework: Next.js. Region is pinned by `vercel.json`.
- [ ] Add these environment variables for Production: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `BOLNA_TOOL_SECRET`, `MISSED_CALL_SECRET`, `CRON_SECRET`, `DATA_GOV_API_KEY`, `DATA_GOV_RESOURCE_ID`, `INGEST_STATE=Karnataka`, `INGEST_DISTRICTS=Kolar`. Leave `BOLNA_*` agent IDs and SMS values for steps 5 and 6.
- [ ] Deploy. Copy the URL (for example `https://mandi-saathi.vercel.app`), add it as `APP_URL`, then redeploy.
- [ ] Supabase, Authentication, URL Configuration: set Site URL to the Vercel URL and add the redirect `https://<your-url>/auth/callback`.
- Check: `curl https://<your-url>/api/health` returns `{"ok":true,...}` (it returns 503 with `ok:false` if the database is unreachable).
- Operator login: from your machine run `npm run operator -- <email>` to create a dashboard login linked to your real FPO. Check: you can sign in at the Vercel URL with that login.
- Public demo login has been removed. Before release, an authorized admin must disable any previously deployed public demo user and revoke its sessions in Supabase. Removing website controls does not revoke an existing account. Do not expose sample FPO data as real operating data.

## 5. GitHub Actions (prices, forecasts, pools)

- [ ] Repo, Settings, Secrets and variables, Actions: add `APP_URL`, `CRON_SECRET`, `DATA_GOV_API_KEY`, `DATA_GOV_RESOURCE_ID`, `INGEST_DISTRICTS` (`Kolar`), `INGEST_STATE` (`Karnataka`), `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. The values are the same as in Vercel.
- [ ] Run `gh workflow run forecasts.yml` then `pools.yml` once by hand. Do not rely on `ingest.yml`: data.gov.in blocks GitHub runners, so the daily ingest (prices, forecasts, weather) runs from the laptop systemd timer `mandi-ingest.timer` at 18:30 IST. If the laptop was off, run `npm run ingest`, `npm run forecasts` and `npm run weather` by hand. Watch workflows with `gh run list --limit 5`.
- Check: `curl https://<your-url>/api/health` shows a `latest_price_date` within the last day or two. If ingest fails with "Missing required env vars", a secret name above is misspelled.
- Why it matters: tomato prices go stale around 15 Dec without a working ingest, and advice then says `no_price`.

## 6. SMS Gate (Android phone)

- [ ] On the gateway phone: install SMS Gate, enable the Cloud server, copy the username and password (`SMS_GATEWAY_USER`, `SMS_GATEWAY_PASSWORD`). Keep the phone charged, on data, with a SIM that can send SMS and with battery optimisation off for the app.
- [ ] Add both to Vercel and redeploy. Leave `SMS_GATEWAY_URL` empty.
- [ ] Optional: set `TEST_PHONE` (your own number) to receive SMS when the caller number is missing.
- Check: after step 7, a test call ends with two SMS (Kannada and English) on the farmer's phone.

## 7. Bolna (app.bolna.ai)

- [ ] Account settings: copy the API key (`BOLNA_API_KEY`).
- [ ] Open the advice agent and copy its ID (`BOLNA_ADVICE_AGENT_ID`). Open the pool-confirm agent and copy its ID (`BOLNA_POOL_AGENT_ID`). Put all three in Vercel and redeploy.
- [ ] Advice agent, tool `get_selling_options`: URL `https://<your-url>/api/advise`, header `x-api-secret: <BOLNA_TOOL_SECRET>`. Body fields are in `docs/VOICE_AGENT.md` §2.
- [ ] Advice agent, post-call webhook: `https://<your-url>/api/bolna/call-complete`, with Headers (JSON) `{"x-api-secret": "<BOLNA_TOOL_SECRET>"}`.
- [ ] Pool agent, tool `record_pool_answer`: URL `https://<your-url>/api/bolna/pool-response`, same header.
- [ ] Check whether your plan lets you set an outbound caller ID. If it does, set it, so the farmer sees a number they can recognise and call back.
- Check: call the agent yourself (or have it call you), say a village and quantity, hear the options, receive both SMS. If no SMS arrives, the caller number is not reaching the tool: see `docs/VOICE_AGENT.md` §2 (`caller_phone`).
- Unknown until you test: whether the advice agent still receives the farmer's number when Bolna dials out (the missed-call case). Test it in step 8.

## 8. First call to the farmer: pick a way in

Do (a) first. Add (b) or (c) for free calls.

- [ ] **(a) Farmer calls in.** Attach an inbound number to the advice agent in Bolna (its telephony settings). Print that number on the SMS and the demo card.
- [x] **(b) Missed call from the gateway phone (demo).** Set up 12 Dec with MacroDroid; its Pro trial ended 19 Dec. **Since 19 Dec the gateway phone runs Automate (LlamaLab, free up to 30 blocks; this flow uses 4), tested end to end 19 Dec.** Same URL:
  - Copy the token from the old MacroDroid macro first (it is `MISSED_CALL_SECRET`).
  - Install Automate, allow Phone and Call log permissions.
  - New flow, 4 blocks in a loop: (1) wait for an incoming call and store the caller number in `num` (the gateway phone never answers, so every incoming call is a missed call); (2) Delay 15 s (lets the farmer hang up and the network wake up); (3) HTTP request, GET, URL in expression mode (fx): `"https://<your-url>/api/missed-call?token=<MISSED_CALL_SECRET>&phone={urlEncode(num)}"` (urlEncode keeps the `+` of `+91`); (4) back to block 1. Block names vary by version; search "call incoming", "delay", "HTTP request".
  - Start the flow. On OPPO/ColorOS give Automate background data, unrestricted battery and auto launch, and lock it in recents. Otherwise the request fails with `UnknownHostException`.
  - Disable or uninstall the MacroDroid macro so one missed call does not fire twice (the 10-minute cooldown would block the second, but keep it clean).
  - Old MacroDroid setup, for reference: trigger Call Missed (Any Number); Wait 15 s; HTTP Request GET with `{call_number}`.
- **Fallback 2: no auto-callback.** A team member opens the same URL in a browser, with the farmer's number as `phone`. Or the farmer calls the Bolna number directly. The missed call is only a convenience; the advice and pool flows do not depend on it.
- [ ] **(c) Missed call via a provider (later).** Buy a number from Exotel, Knowlarity or MyOperator. Point its missed-call webhook at the same URL. If it cannot set a token, put `?token=` in the URL. Tell Claude the provider so the field names can be checked.
- Check (b): ring the gateway phone from your own phone and hang up. Within about a minute Bolna calls you. In Supabase run `select phone, status, created_at from missed_calls order by created_at desc limit 5;`. The row should say `placed`. Ringing again within 10 minutes should do nothing, and the fourth callback in a day is ignored.
- If the row says `failed`, check `BOLNA_ADVICE_AGENT_ID` and the Bolna account balance. If no row appears, check the secret and the number format in the Vercel logs.

## 9. Decisions only you can make

Write each answer in `docs/TASKS.md` under T0.4 or tell Claude.

- [ ] **Cost constants:** truck rate, commission and mandi fees in `lib/calc/config.ts` are estimates. Ask the FPO for real ones (T3.2).
- [ ] **Local trip cost:** `sell_local` uses a flat ₹500. Keep it, or give a rate per km.
- [ ] **Store-and-loan:** 3 WDRA-registered warehouses are seeded (KSWC Bangarpet, CWC Bangalore-I and CWC RV Layout, Yeshwanthpur), so the option can appear for ragi. KSWC Bangarpet has no published fee, so its loan SMS says the fee is not confirmed. Get the real KSWC tariff when you can. Do not invent rates.
- [ ] **Non-Kolar mandis:** The mandi list is now 16, and about half are outside Kolar district (Bengaluru-side and Annamayya, Andhra). Keep them as selling options or drop them.
- [x] **Header vs token:** decided 2026-12-12. Bolna sends the header, so `?token=` is off on the post-call route.
- [ ] **Rate limiting:** `/api/advise` is open to anyone with the secret. Decide whether to add limits; AGENTS.md needs a written reason for any new dependency.

## 10. Before the demo

- [ ] `npm run check` passes on `main`.
- [ ] Health shows fresh prices; the dashboard loads at 360 px wide.
- [ ] One full run-through of `docs/demo-script.md`: missed call, callback, advice, two SMS, request on the dashboard, pool, confirm, pool member phone rings.
- [ ] Log the call results in `docs/test-log.md`.
- [ ] Keep the gateway phone plugged in, and keep a recorded call as a fallback.
