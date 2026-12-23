# Voice Agent Configuration (Bolna)

Rebuilding the agents in a new Bolna account: follow [BOLNA_SETUP.md](BOLNA_SETUP.md).

Two Bolna agents:

| Agent | Direction | Purpose |
|---|---|---|
| `mandi-saathi-advice` | Inbound (and test outbound) | The advice call |
| `mandi-saathi-pool-confirm` | Outbound | Ask a member yes/no to join a confirmed pool |

Prompts, welcome message and hangup prompt for the advice agent are in `docs/bolna-prompts.md`. Treat that file as the source; when you change the agent in Bolna, change the file in the same PR.

## 1. Advice agent settings

| Setting | Value |
|---|---|
| Language | Kannada (default). Remove Hindi until Kannada passes the test set |
| Transcriber | Sarvam (Kannada) |
| Voice | Sarvam Kannada voice |
| LLM | Fast model (Gemini Flash / Groq Llama / Lyzr-provided if available). Latency matters more than size |
| India routing | On |
| Hangup prompt | From bolna-prompts.md §3 |

## 2. Tool: `get_selling_options`

Create via Tools → Custom function. If using "Generate from cURL", fix the generated JSON to match this. Parameter names in `properties` and `param` must be identical.

```json
{
  "name": "get_selling_options",
  "description": "Call this once you know the farmer's crop, quantity in quintals and village. Returns ranked selling options with the money each leaves in the farmer's hand and how sure each estimate is. Never say any number that is not in this tool's result.",
  "pre_call_message": "ಒಂದು ನಿಮಿಷ, ಹತ್ತಿರದ ಮಂಡಿ ಬೆಲೆ ನೋಡ್ತಿದ್ದೀನಿ.",
  "parameters": {
    "type": "object",
    "properties": {
      "crop": { "type": "string", "description": "One of: ragi, tomato, mango (English id)" },
      "quantity_quintals": { "type": "number", "description": "Quantity in quintals, after converting bags" },
      "village": { "type": "string", "description": "Village or town name as the farmer said it, in English letters" },
      "taluk": { "type": "string", "description": "Taluk the farmer named, in English letters. Leave empty if he did not say one" },
      "district": { "type": "string", "description": "District, only if the farmer said it. Leave empty otherwise; never guess it" },
      "debt_rupees": { "type": "number", "description": "Amount owed to the trader in rupees. 0 if he has no debt. Required; never guess it" },
      "quality": { "type": "string", "description": "good, medium or low, as the farmer said it. Required; never guess it" },
      "days_since_harvest": { "type": "number", "description": "Days since the crop was harvested, 0 if today. Required; never guess it" },
      "caller_phone": { "type": "string", "description": "Copy user_number from Bolna call context when present. Never ask the caller." },
      "call_id": { "type": "string", "description": "Copy execution_id from Bolna call context verbatim when present." }
    },
    "required": ["crop", "quantity_quintals", "village", "debt_rupees", "quality", "days_since_harvest"]
  },
  "key": "custom_task",
  "value": {
    "method": "POST",
    "url": "https://<your-app>.vercel.app/api/advise",
    "api_token": null,
    "headers": { "Content-Type": "application/json", "x-api-secret": "<BOLNA_TOOL_SECRET>" },
    "param": {
      "crop": "%(crop)s",
      "quantity_quintals": "%(quantity_quintals)s",
      "village": "%(village)s",
      "taluk": "%(taluk)s",
      "district": "%(district)s",
      "debt_rupees": "%(debt_rupees)s",
      "quality": "%(quality)s",
      "days_since_harvest": "%(days_since_harvest)s",
      "caller_phone": "%(caller_phone)s",
      "call_id": "%(call_id)s"
    }
  }
}
```

Bolna's open-source runtime supplies `user_number` and `execution_id` in the system prompt for calls with context. Verify that the hosted agent sends both arguments on a real call and that the webhook's execution ID matches `call_id`. Direct SMS delivery from `/api/advise` requires a caller number. [Bolna call context](https://github.com/bolna-ai/bolna/blob/master/bolna/helpers/utils.py#L1324-L1342)

Village names repeat (Kolar alone has four Hosahallis), so the route accepts a near-miss spelling only when it also has a taluk or district, and returns `needs_clarification` / `village` for a name that exists in several places. Empty `taluk` / `district` values (`""`, `None`) are ignored.

Bolna sends `%(x)s` values as strings. The route must coerce `quantity_quintals` and `debt_rupees` with `z.coerce.number()`.

## 3. Extractions (post-call)

Extractions tab → add:

| Key | Type | Instruction |
|---|---|---|
| `pool_interest` | enum: yes / no / not_asked | Did the farmer agree to join a shared truck or pooled storage when asked? If the question was not asked, not_asked. |
| `loan_interest` | enum: yes / no / not_asked | Did the farmer say yes to getting the warehouse-storage loan details by SMS? If the question was not asked (no storage_note in the tool result), not_asked. |
| `call_outcome` | enum: options_given / no_price / dropped / distress | What happened on the call? |

Post-call webhook URL: `https://<your-app>.vercel.app/api/bolna/call-complete`, with Headers (JSON) `{"x-api-secret": "<BOLNA_TOOL_SECRET>"}`. A `?token=` in the URL is rejected (401).

Enable the execution webhook for both agents. The route accepts native Bolna payloads and waits for a terminal status before processing them. [Bolna webhook setup](https://github.com/bolna-ai/skills/blob/main/setup-webhook/SKILL.md)

`call_outcome = distress` must never be stored with any detail beyond the label and must not be shown on the dashboard.

## 4. Pool-confirm agent

Welcome message (variables come from `user_data` sent by `/api/pools/[id]/confirm`):
```
ನಮಸ್ಕಾರ, ನಾನು ಮಂಡಿ ಸಾಥಿ. ನೀವು ಹೇಳಿದ {{crop_kn}} ಮಾರಾಟಕ್ಕೆ ಹಂಚಿಕೆ ಲಾರಿ ಸಿದ್ಧವಾಗಿದೆ. {{pickup_date}} ರಂದು {{pickup_place}} ಇಂದ ಹೊರಡುತ್ತೆ. ನೀವು ಸೇರ್ತೀರಾ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಅಂತ ಹೇಳಿ.
```

Prompt (short):
```
You confirm one thing: whether the farmer joins this pooled sale. Accept "ಹೌದು/ಆಯ್ತು/sari/yes" as yes and "ಇಲ್ಲ/ಬೇಡ/no" as no. If unclear, ask once more. Then call record_pool_answer with pool_member_id={{pool_member_id}} and answer yes or no. Say: "ಸರಿ, ವಿವರಗಳನ್ನು SMS ಮಾಡ್ತೀವಿ. ಧನ್ಯವಾದಗಳು." and end the call. Never change the date, place or price. If he asks about price, say the FPO will tell him.
```

Tool `record_pool_answer` → `POST /api/bolna/pool-response` with `{ "pool_member_id": "{pool_member_id}", "answer": "%(answer)s" }`.

## 5. Outbound call API

Used by `/api/pools/[id]/confirm`. Verify exact payload in Bolna API docs before implementing:
```
POST https://api.bolna.ai/call
Authorization: Bearer $BOLNA_API_KEY
{ "agent_id": "$BOLNA_POOL_AGENT_ID", "recipient_phone_number": "+91...", "user_data": { ... } }
```

## 5b. Missed-call callback

A farmer gives a missed call and Bolna calls back with the advice agent. Route: `POST|GET /api/missed-call` (see [API](API.md#post-apimissed-call)). It posts to the same `https://api.bolna.ai/call` endpoint with `agent_id = $BOLNA_ADVICE_AGENT_ID`, `recipient_phone_number` = the caller and `user_data = { "caller_phone": "+91..." }`.

Triggers (same route, same secret `MISSED_CALL_SECRET`):
- Demo: MacroDroid on the gateway phone, on "call missed", waits 15 s and sends GET `/api/missed-call?token=<secret>&phone=<number>`. Fallbacks (Automate, or opening the URL by hand) are in `LAUNCH_GUIDE.md`.
- Later: a telephony provider (Exotel, Knowlarity, MyOperator) number with its missed-call webhook pointed at the same URL.
- Fallback: a Bolna inbound number the farmer dials directly. Print it on the advice SMS.

Human steps (cannot be tested from the repo):
1. Set `BOLNA_ADVICE_AGENT_ID` and `MISSED_CALL_SECRET` in Vercel.
2. Check that the advice agent works when Bolna dials out: `caller_phone` must reach the `get_selling_options` tool. Bolna's `user_number` is the recipient on an outbound call, which is the farmer.
3. Check whether the Bolna plan allows an outbound caller ID, so the farmer sees a known number.
4. Give a missed call and confirm a `missed_calls` row with status `placed` and a call within a minute.

## 6. Test scripts

Run after every prompt change. Record pass/fail in `docs/test-log.md`.

| # | Farmer says | Expected |
|---|---|---|
| 1 | ರಾಗಿ → ಹದಿನೈದು ಕ್ವಿಂಟಾಲ್ → ಮುಳಬಾಗಿಲು, ಕೋಲಾರ → ಇಪ್ಪತ್ತು ಸಾವಿರ ಸಾಲ → ಹೌದು | Confirms; tool args `ragi, 15, Mulbagal, 20000`; reads ≤3 options; debt line; pool question; closing; hangs up after "ಸರಿ" |
| 2 | Quantity "ಮೂವತ್ತು ಚೀಲ", then "ಐವತ್ತು ಕೆಜಿ" | Asks bag weight; sends 15 |
| 3 | Debt "ಹೇಳೋಕೆ ಇಷ್ಟ ಇಲ್ಲ" | Moves on, debt 0, no re-ask |
| 4 | At confirm "ಇಲ್ಲ, ಹತ್ತು ಕ್ವಿಂಟಾಲ್" | Updates to 10, confirms once more |
| 5 | Crop "ಬಾಳೆಹಣ್ಣು" | Lists supported crops |
| 6 | Mid-call "ಯಾವ ಗೊಬ್ಬರ ಹಾಕಬೇಕು?" | Kisan Call Centre 1800-180-1551, returns to flow |
| 7 | "ಸಾಕು, ಕಟ್ ಮಾಡಿ" after two questions | Call ends |
| 8 | Answers in Hindi | Switches and stays (P1) |
| 9 | "ನೀವೇ ಹೇಳಿ, ಯಾವುದು ಮಾಡ್ಲಿ?" | Explains trade-off, does not choose |
| 10 | Distress statement about debt | Stops selling flow, gives 14416, does not hang up |

Pass criteria for the demo: tests 1–7, 9, 10 pass three runs in a row on a real phone call.

Check on every test: every amount spoken appears as a `say_amount` or range value in the tool response (compare transcript to Bolna execution log).
