# Demo video script (T3.3)

Target length: 2 min 30 s (limit 3 min). Split screen: phone on the left (screen recording or camera), dashboard on the right. English subtitles for every Kannada line.

Record only after voice tests 1–7, 9 and 10 pass three runs in a row (see [VOICE_AGENT.md §6](VOICE_AGENT.md)). Every amount shown must come from a real `/api/advise` response in that recording. Do not edit numbers in post.

## Before recording

- Choose a crop with prices no older than 2 days at the mandis used on camera. Use the warehouse segment only after the facility and crop eligibility are verified and the pilot has a forecast.
- Two team phones verified on the Twilio trial: **Farmer A** (caller) and **Farmer B** (second pool member).
- Farmer B has an open request for the same crop and week within 15 km. Confirm the combined quantity and available mandi support a truck pool before recording.
- Operator logged in on the dashboard, Requests page open, filtered to the demo crop.
- Phone notifications on, so the SMS shows on screen.

## Shot list

| Time | Screen | What happens | Caption / voice-over |
|---|---|---|---|
| 0:00–0:12 | Title card | "Mandi Saathi: what each sale leaves in your hand" | One line on the problem: small lots, local trader, no way to compare. |
| 0:12–0:25 | Phone | Farmer A dials the number. Agent greets in Kannada. | "Any phone. No app. Kannada." |
| 0:25–0:55 | Phone | Follow Script 1 with a village and crop confirmed in the live price check. | Subtitle each question and answer. |
| 0:55–1:20 | Phone | Agent reads up to three options, ranked by money in hand, each with a confidence level. Ends with "the decision is yours". | "Every number comes from the calculation engine, not the language model." |
| 1:20–1:30 | Phone | SMS arrives with the same options. | "Same numbers by SMS, to keep." |
| 1:30–1:45 | Dashboard | Refresh Requests. Farmer A's request appears (masked phone). | "The FPO sees the request." |
| 1:45–2:05 | Dashboard | Pools page: the truck pool with Farmer A and Farmer B, gain per farmer shown. Open it, set pickup point and time, confirm. | "Nearby lots for the same crop and week can share a truck." |
| 2:05–2:20 | Phone (Farmer B) | Phone rings: pool confirmation call, then SMS with pickup details. | "Members get a call and an SMS." |
| 2:20–2:30 | End card | Stack line and team name. Tele-MANAS 14416. | n/a |

## Fallbacks

- If the pool does not form on camera, cut to a pool created earlier in the same recording session. Say so in a caption.
- If a call fails, re-record the whole call. Do not splice two calls into one.
