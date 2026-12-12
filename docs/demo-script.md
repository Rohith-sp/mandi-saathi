# Demo video script (T3.3)

Target length: 2 min 30 s (limit 3 min). Split screen: phone on the left (screen recording or camera), dashboard on the right. English subtitles for every Kannada line.

Record the full hosted walkthrough after voice tests 1–7, 9 and 10 pass three runs in a row (see [VOICE_AGENT.md §6](VOICE_AGENT.md)). Every amount shown must come from a real `/api/advise` response for the recorded scenario. Do not edit numbers in post.

## Round 2 scenario

Both test callers enter **tomato, 15 quintals, Srinivaspur taluk, Kolar district**, decline the optional debt question, and opt in to pooling. Start with Farmer B’s request, then record Farmer A’s call. Verify that both requests are open under the same FPO and sale week before running pooling.

The 9 Dec read-only rehearsal used 8 Dec prices. The API returned **₹13,200** for Srinivasapur APMC, **₹18,900** for Bangarpet APMC alone, and **₹20,100** for a shared truck to Bangarpet APMC. The shared-truck quote assumed the truck would reach the minimum fill. Separately, the pooling engine evaluated two 15-quintal test requests in memory and proposed a single 30-quintal pool to Bangarpet APMC. Refresh both mandis’ prices and use that day’s tool output when recording.

## Before recording

- On the laptop, run `npm run ingest` and then `npm run forecasts`. Check that `/api/health` shows today's or yesterday's `latest_price_date`.
- Run `npm run seed:demo -- --reset` so the demo FPO has clean sample requests and pools. Sign in with the demo login on the sign-in page to show them; the real operator login sees only real requests. Seed phones cannot receive calls or SMS.
- Gateway phone: SMS Gate open and online; MacroDroid macro on; background data, unrestricted battery and auto launch set for both apps.
- Every phone used on camera is verified in Bolna (trial accounts call verified numbers only), and the Bolna balance covers the calls.
- Ring the gateway phone from a given number at most once per 10 minutes; the callback ignores repeats inside that window.
- Use tomato for the recorded call. Ragi works, but in December the storage option ranks 4th and is not spoken (see data-notes).
- Check that both Srinivasapur APMC and Bangarpet APMC have tomato prices no older than two days. Confirm `/api/advise` still returns the local and shared-truck options.
- Two team phones (any Indian numbers; SMS comes from the gateway phone): **Farmer A** (caller) and **Farmer B** (second pool member).
- Farmer B has an open request for the same crop and week within 15 km. Confirm the combined quantity and available mandi support a truck pool before recording.
- Operator logged in on the dashboard, Requests page open, filtered to the demo crop.
- Phone notifications on, so the SMS shows on screen.

## Shot list

| Time | Screen | What happens | Caption / voice-over |
|---|---|---|---|
| 0:00–0:12 | Title card | "Mandi Saathi: what each sale leaves in your hand" | One line on the problem: small lots, local trader, no way to compare. |
| 0:12–0:25 | Phone | Farmer A dials the number. Agent greets in Kannada. | "Any phone. No app. Kannada." |
| 0:25–0:55 | Phone | Farmer A gives the Srinivaspur tomato inputs and confirms. | Subtitle each question and answer. |
| 0:55–1:20 | Phone | Agent reads up to three options, ranked by money in hand, each with a confidence level. Ends with "the decision is yours". | "Every number comes from the calculation engine, not the language model." |
| 1:20–1:30 | Phone | SMS arrives with the same options. | "Same numbers by SMS, to keep." |
| 1:30–1:45 | Dashboard | Refresh Requests. Farmer A's request appears (masked phone). | "The FPO sees the request." |
| 1:45–2:05 | Dashboard | Open the 30-quintal pool to Bangarpet APMC. Show both requests and the estimated gain. Set the test pickup point and time, then confirm. | "Nearby lots for the same crop and week can share a truck." |
| 2:05–2:20 | Phone (Farmer B) | Phone rings: pool confirmation call, then SMS with pickup details. | "Members get a call and an SMS." |
| 2:20–2:30 | End card | Stack line and team name. Tele-MANAS 14416. | n/a |

## Fallbacks

- If hosted voice, SMS, or operator access is blocked, record the real advice API response from local production against Supabase and the in-memory two-request pooling run. Caption them **API rehearsal with real prices** and **pooling simulation with two test requests**. Show phone calls, SMS delivery, and operator confirmation only where they were actually demonstrated.
- If the pool does not form on camera, cut to a pool created earlier in the same recording session. Say so in a caption.
- If a call fails, re-record the whole call. Do not splice two calls into one.
