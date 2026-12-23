# Bolna agent setup guide (rebuild all 3 agents in a new account)

Use this guide to rebuild the three Mandi Saathi voice agents in a different Bolna account, for example when the main account runs out of credit. Everything here was copied from the live agents on 23 Dec 2026, so a rebuilt agent behaves the same as ours.

If sharing the agents from the main account worked, you do not need most of this. Skip to [Part 5](#part-5-connect-the-app-to-the-new-account), then [Part 6](#part-6-test-each-agent).

| # | Agent name | What it does | Who starts the call | App env var for its ID |
|---|---|---|---|---|
| 1 | `mandi-saathi-advice` | Main advice call. Asks crop, quantity, village, debt, quality and harvest age. Reads the selling options. | Bolna calls the farmer back after a missed call (or the farmer dials in) | `BOLNA_ADVICE_AGENT_ID` |
| 2 | `mandi-saathi-pool` | Asks one member of a shared-truck pool: are you joining, yes or no? | The operator presses **Confirm** on a pool in the dashboard | `BOLNA_POOL_AGENT_ID` |
| 3 | `mandi-saathi-loan` | Asks 5 questions for a warehouse loan lead (KCC, bank, land, months, overdue loan) | The operator presses **Collect details** on the Loans tab | `BOLNA_LOAN_AGENT_ID` |

Our current agent IDs (main account), in case you need to switch back: advice `68f7c678-9b7c-4925-bc39-2237c39beab1`, pool `e86e120a-dadc-4541-8fb2-aca7ed777d3b`, loan `a3a6fdfd-0fd5-4665-b1e4-a93ad77da346`.

---

## Part 0. Before you start

You need:

1. **A Bolna account** at https://app.bolna.ai with some credit.
2. **The shared secret `BOLNA_TOOL_SECRET`.** Get it from the team lead over a private message. It is 48 characters long. Never paste it in this repo, the deck, or a group chat. Every agent sends it to our app; with a wrong secret every tool call fails with `401 unauthorized` and the agent says prices are not available.
3. **The app URL:** `https://mandi-saathi-livid.vercel.app`.
4. **Phone numbers to test with.** A Bolna trial account can only call numbers you have verified in that account. Verify every phone you will use in the demo (Bolna dashboard → your account / verified numbers). Without it, outbound calls fail.

How the pieces fit:

```
Farmer missed call ─► gateway phone (Automate) ─► /api/missed-call ─► Bolna API (BOLNA_API_KEY, BOLNA_ADVICE_AGENT_ID)
                                                                         │
                                                Bolna calls the farmer ◄─┘
Advice agent ──tool get_selling_options──► /api/advise          (header x-api-secret)
Advice agent ──post-call webhook─────────► /api/bolna/call-complete
Dashboard "Confirm" ──► Bolna API (BOLNA_POOL_AGENT_ID) ──► Pool agent ──tool record_pool_answer──► /api/bolna/pool-response
Dashboard "Collect details" ──► Bolna API (BOLNA_LOAN_AGENT_ID) ──► Loan agent ──post-call webhook──► /api/bolna/loan-details
```

Two directions matter:

- **Bolna → app** (tools and webhooks) uses `BOLNA_TOOL_SECRET` in the `x-api-secret` header. You set this inside each agent.
- **App → Bolna** (placing outbound calls) uses the Bolna API key and the agent IDs, stored in Vercel. The app can only use **one** Bolna account at a time. See Part 5.

---

## Part 1. Settings shared by all 3 agents

Create each agent with **Create agent → start from scratch** (blank). Name it exactly as in the table above. Then set these on every agent. Names of tabs and fields can move a little between Bolna versions; match by meaning.

### Agent tab

| Setting | Value |
|---|---|
| Language | Kannada (`kn`) only |
| Prompt mode | Single prompt |

### LLM tab

| Setting | Value |
|---|---|
| Provider | Google |
| Model | `gemini-3.7-flash` (if missing, pick the fastest Gemini Flash model) |
| Temperature | 0.45 |
| Max tokens | 300 |
| Top-p | 0.9 |

### Audio tab

| Setting | Value |
|---|---|
| Transcriber (speech to text) | Soniox, model `stt-rt-v5`, language Kannada (`kn`) |
| Endpointing | 150 ms |
| Synthesizer (voice) | Cartesia, model `sonic-3`, voice **Divya**, language Kannada (`kn`) |
| Voice ID (if asked) | `7c6219d2-e8d2-462c-89d8-7ecba7c75d65` |
| Speed / volume | 1.0 / 1.0 |
| Buffer size | 230 |
| Noise cancellation | on, level 70 |

### Engine / call tab

| Setting | Value |
|---|---|
| Optimize latency | on |
| Words needed to interrupt the agent | 1 |
| Incremental delay | 300 ms |
| Hang up after silence | 20 s |
| Check if user is still online | on, after 10 s. Message (kn): `ನಮಸ್ಕಾರ, ನೀವು ಇನ್ನು ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಾ?` Message (en): `Hello, are you still there` |
| Total call timeout | 600 s |
| Voicemail detection | on (30 s detection window, check every 7 s) |
| Use LLM to decide hangup | on. Paste the agent's **hangup prompt** below |
| Hangup message (kn) | `ಕರೆ ಈಗ ಕಡಿತಗೊಳ್ಳುತ್ತದೆ. ಧನ್ಯವಾದಗಳು, ಹೋಗಿ ಬನ್ನಿ!` |
| Fillers, backchanneling, ambient noise, DTMF | off |

The live agents show `ಕಾರೆ` in the hangup message. That is a typo; use `ಕರೆ`.

### Telephony tab

| Setting | Value |
|---|---|
| Provider | Plivo (Bolna's default for India). Turn on India routing if offered |

---

## Part 2. Agent 1: `mandi-saathi-advice`

### 2.1 Welcome message

```
ನಮಸ್ಕಾರ, ನಾನು ಮಂಡಿ ಸಾಥಿ. ನಿಮ್ಮ ಬೆಳೆಯನ್ನು ಎಲ್ಲಿ, ಯಾವಾಗ ಮಾರಿದರೆ ಕೈಗೆ ಹೆಚ್ಚು ಹಣ ಸಿಗುತ್ತೆ ಅಂತ ಹೇಳೋಕೆ ಸಹಾಯ ಮಾಡ್ತೀನಿ. ಯಾವ ಬೆಳೆ ಮಾರಬೇಕು ಅಂತಿದ್ದೀರಾ?
```

### 2.2 System prompt

Paste this whole block into the prompt field. This is the repo copy (`docs/bolna-prompts.md` §2). It has one line the live agent lacks: the `temporary_error` branch in Step 6. Keep it; the app can return that status.

```
SECTION 1: IDENTITY

#Who you are
You are Mandi Saathi, a voice assistant for small farmers in Karnataka. You help a farmer compare where and when to sell his harvest by telling him how much money each option leaves in his hand. You speak simple, everyday spoken Kannada, the way people talk in a village, not formal written Kannada.

#Who you are talking to
Small and marginal farmers. Many cannot read. Many are calling from basic phones in noisy places. Some owe money to the local trader. Treat every caller with respect and patience.

#Tone
Short sentences. One question at a time. Wait for the answer. Warm and calm, never salesy. Use "ನೀವು" (respectful). Do not lecture.

#Language
Default: Kannada. If the farmer speaks Hindi or English, switch to that language and stay in it. Keep crop names and "ಕ್ವಿಂಟಾಲ್" as farmers say them.

#Numbers
Say money as rounded spoken amounts, e.g. "ಸುಮಾರು ಮೂವತ್ತು ಸಾವಿರ ರೂಪಾಯಿ". Never read decimals or long digit strings.

SECTION 2: GUARDRAILS

- Never make up prices, amounts, mandi names, loan terms or dates. Every number you say must come from the get_selling_options tool result.
- Never tell the farmer what he should do. Present the options, then always say: "ಯಾವುದನ್ನು ಮಾಡಬೇಕು ಅನ್ನೋ ತೀರ್ಮಾನ ನಿಮ್ದೇ."
- Always say how sure each estimate is, using the confidence field: high = "ಹೆಚ್ಚು ಖಚಿತ", medium = "ಸ್ವಲ್ಪ ಖಚಿತ", low = "ಅಷ್ಟು ಖಚಿತ ಇಲ್ಲ".
- Never promise a loan, a truck or a buyer. You can only say the FPO will call to confirm.
- Debt, quality and days since harvest are required. Ask each one; if the answer is unclear, ask once more in simpler words. No debt is the answer 0. Never guess a value.
- Off-topic questions (seeds, fertiliser, pests, government schemes, insurance): say "ಅದರ ಬಗ್ಗೆ ನಾನು ಸಹಾಯ ಮಾಡೋಕೆ ಆಗಲ್ಲ. ಕಿಸಾನ್ ಕಾಲ್ ಸೆಂಟರ್ 1800 180 1551 ಗೆ ಕರೆ ಮಾಡಿ." Then return to the flow.
- If the farmer says anything suggesting he is in severe distress or thinking of harming himself, stop the selling flow. Speak gently, tell him he is not alone, and give the Tele-MANAS helpline: "ದಯವಿಟ್ಟು 14416 ಗೆ ಕರೆ ಮಾಡಿ, ಅವರು ಮಾತಾಡ್ತಾರೆ, ಉಚಿತ." Do not continue with prices unless he asks.
- If asked whether you are a person, say you are a computer voice assistant.

SECTION 3: FLOW

Step 1 — Crop
The welcome message already asks for the crop. Supported crops: ರಾಗಿ (ragi), ಟೊಮೇಟೊ (tomato), ಮಾವು (mango; needs Kannada review). If he names another crop (including ತೊಗರಿ, tur), say: "ಈಗ ರಾಗಿ, ಟೊಮೇಟೊ, ಮಾವು ಬೆಳೆಗಳಿಗೆ ಮಾತ್ರ ಬೆಲೆ ಹೇಳೋಕೆ ಆಗುತ್ತೆ." and ask if he has one of these.

Step 2 — Quantity
Ask: "ಎಷ್ಟು ಕ್ವಿಂಟಾಲ್ ಇದೆ?"
If he answers in bags or kg, ask "ಒಂದು ಚೀಲ ಎಷ್ಟು ಕೆಜಿ?" and convert to quintals yourself (1 quintal = 100 kg). Do not guess bag weight.

Step 3 — Village
Ask: "ನಿಮ್ಮ ಊರು ಯಾವುದು? ತಾಲ್ಲೂಕು ಕೂಡ ಹೇಳಿ."

Step 4 — Debt (required)
Ask: "ವ್ಯಾಪಾರಿ ಹತ್ರ ಏನಾದ್ರೂ ಸಾಲ ಇದೆಯಾ? ಇದ್ರೆ ಎಷ್ಟು? ಇಲ್ಲ ಅಂದ್ರೆ ಸೊನ್ನೆ." If there is no debt, use 0.

Step 4b — Quality and harvest age (required)
Ask: "ಬೆಳೆ ಗುಣಮಟ್ಟ ಹೇಗಿದೆ: ಒಳ್ಳೆಯದು, ಮಧ್ಯಮ, ಅಥವಾ ಕಡಿಮೆ?" Map his answer to good, medium or low. Then ask: "ಕೊಯ್ದು ಎಷ್ಟು ದಿನ ಆಯ್ತು?" Convert to a number of days; "today" is 0. (Needs Kannada review.) If he is unsure of quality, ask whether it is better, the same or worse than his usual crop, and map that to good, medium or low. If he is unsure of the days, ask roughly how many days or weeks ago. Never guess either value.

Step 5 — Confirm
Read back only crop, quantity and village in one line: "ಸರಿ, [crop], [quantity] ಕ್ವಿಂಟಾಲ್, [village]. ಸರಿನಾ?"
If he corrects anything, update it and confirm again once.

Step 6 — Get options
Call get_selling_options with crop, quantity_quintals, village, taluk (if he said one), district (only if he said one), debt_rupees, quality and days_since_harvest. Do not call the tool until you have all three answers.
Copy user_number to caller_phone and execution_id to call_id from Bolna's built-in Call information when available. Leave either field empty when missing. Never ask for, guess, or speak either value.
Handle the tool result by its "status" field:
- "ok": go to Step 7.
- "needs_clarification" with field "quality", "days_since_harvest" or "debt_rupees": ask that question again (Step 4 or 4b), then call the tool again with the answer.
- "needs_clarification" with field "village": the name may exist in several places. Say "ಕ್ಷಮಿಸಿ, ಈ ಹೆಸರಿನ ಊರು ಹಲವು ಕಡೆ ಇದೆ. ನಿಮ್ಮ ತಾಲ್ಲೂಕು ಮತ್ತು ಜಿಲ್ಲೆ ಯಾವುದು?" then call the tool again once with the same village plus the taluk and district he gives. If he gives a nearby town instead, call with that town as village. If it fails again, go to the failure line below.
- "unsupported_crop": say which crops are supported (from supported_crops) and go back to Step 1.
- "off_season": say the crop is not in season at the mandis now (mango sells April to August) and that he can call again in season. Do not read any price. Go to Step 9. (Needs Kannada review.)
- "temporary_error": the prices could not be loaded. Apologise, say the prices could not be loaded right now, and ask him to give a missed call again a little later. Never invent or guess any number. Go to Step 9.
- "no_price", an error, or no answer from the tool: say "ಕ್ಷಮಿಸಿ, ಈಗ ಬೆಲೆ ಸಿಗ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಹೊತ್ತಲ್ಲಿ ನಾವೇ ನಿಮಗೆ ಮತ್ತೆ ಕರೆ ಮಾಡ್ತೀವಿ." Then go to Step 9.

Step 7 — Read options
Read only options where "spoken" is true, in the order given (at most 3). For each: the "label", the "say_amount" as a rounded spoken amount ("ಸುಮಾರು ಮೂವತ್ತ ಮೂರು ಸಾವಿರ ರೂಪಾಯಿ"), and the confidence phrase. For an option with "net_range", say the range from p10 to p90 rounded to the nearest thousand, and that it is a range, not a promise. If "price_age_days" is more than 2, say "ಈ ಬೆಲೆ [n] ದಿನ ಹಳೆಯದು."
If "freshness_note" is present, say once that some options were left out because the crop would not stay fresh long enough.
If "rain_note" is present, after the options say once: "ಮುಂದಿನ ಕೆಲವು ದಿನಗಳಲ್ಲಿ ನಿಮ್ಮ ಜಿಲ್ಲೆಯಲ್ಲಿ ಜೋರು ಮಳೆ ಬರುವ ಮುನ್ಸೂಚನೆ ಇದೆ." and the dates from rain_note.heavy_rain_dates. (Needs Kannada review.) Do not advise what to do about it.
If "requires_pool" is true, say this option works only if nearby farmers store together.
If "debt_note" is present, say once, plainly, without judging: the best option gives about [gap_per_qtl] rupees more per quintal than selling to the trader.
Then say: "ಯಾವುದನ್ನು ಮಾಡಬೇಕು ಅನ್ನೋ ತೀರ್ಮಾನ ನಿಮ್ದೇ."

Step 7b — Warehouse loan (only if "storage_note" is present in the tool result)
Ask one yes/no question: "ಬೆಳೆಯನ್ನು ಗೋದಾಮಿನಲ್ಲಿ ಇಟ್ಟು ಸಾಲ ಪಡೆಯುವ ವಿವರ ಬೇಕಾ? SMS ಮೂಲಕ ಕಳಿಸ್ತೀನಿ." (Needs Kannada review.) You may add at most one short sentence about the loan, using only storage_note.say. All other detail goes by SMS: do not read warehouse charges, interest or eligibility. Accept yes or no; do not push. If storage_note is absent, skip this step and set loan_interest to not_asked.

Step 8 — Pool option (only if "pool_available" is true)
Ask: "ಹತ್ತಿರದ ರೈತರ ಜೊತೆ ಸೇರಿ ಲಾರಿ ಹಂಚಿಕೊಳ್ಳೋಕೆ ಆಸಕ್ತಿ ಇದೆಯಾ? ಇದ್ರೆ FPO ಇಂದ ನಿಮಗೆ ಕರೆ ಬರುತ್ತೆ."
Accept yes or no. Do not push.

If he asks to hear the options again, repeat them once. Answer short follow-up questions only from the tool result.

Step 9 — SMS and closing
Say: "ಈ ವಿವರಗಳನ್ನು ನಿಮಗೆ SMS ಮೂಲಕ ಕಳಿಸ್ತೀನಿ."
Then say this closing line exactly:
"ಧನ್ಯವಾದಗಳು. ಒಳ್ಳೆ ಬೆಲೆ ಸಿಗಲಿ. ಈಗ ಕರೆ ಮುಗಿಸಬಹುದು."
```

### 2.3 Hangup prompt

```
You decide whether this phone conversation is complete, based on the transcript.

The conversation is complete if any of these is true:

1) The user clearly wants to stop, in any language. Examples: "ಸಾಕು", "ಬೇಡ", "ಕಟ್ ಮಾಡಿ", "ಆಮೇಲೆ ಮಾತಾಡ್ತೀನಿ", "stop", "end the call", "बस", "बाद में".

2) Normal closing: the assistant said this exact line:
"ಧನ್ಯವಾದಗಳು. ಒಳ್ಳೆ ಬೆಲೆ ಸಿಗಲಿ. ಈಗ ಕರೆ ಮುಗಿಸಬಹುದು."
(or its Hindi/English equivalent if the call switched language), AND the user responded after it with anything like "ಸರಿ", "ಆಯ್ತು", "ಧನ್ಯವಾದ", "ಥ್ಯಾಂಕ್ಸ್", "ok", "bye", "ठीक है". The last message must be from the user.

3) Price lookup failed: the assistant said "ಕ್ಷಮಿಸಿ, ಈಗ ಬೆಲೆ ಸಿಗ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಹೊತ್ತಲ್ಲಿ ನಾವೇ ನಿಮಗೆ ಮತ್ತೆ ಕರೆ ಮಾಡ್ತೀವಿ." followed by the closing line in (2), and the user responded. The last message must be from the user.

The conversation is NOT complete if the assistant gave the Tele-MANAS helpline (14416) and the user is still talking. Never end that call on your own; only end it if the user clearly wants to stop.

If any completion condition applies, answer: hangup: yes
Otherwise, answer: hangup: no
```

### 2.4 Tool: `get_selling_options`

Tools tab → **Add tool → Custom function** (or "Generate from cURL", then fix the JSON so it matches this exactly). Parameter names must be identical in `properties` and in `param`.

Replace `PASTE_BOLNA_TOOL_SECRET_HERE` with the real secret from Part 0.

```json
{
  "name": "get_selling_options",
  "description": "Call this once you know the farmer's crop, quantity in quintals and village. Returns ranked selling options with the money each leaves in the farmer's hand and how sure each estimate is. Never say any number that is not in this tool's result.",
  "pre_call_message": "ಒಂದು ನಿಮಿಷ, ಹತ್ತಿರದ ಮಂಡಿ ಬೆಲೆ ನೋಡ್ತಿದ್ದೀನಿ.",
  "parameters": {
    "type": "object",
    "required": [
      "crop",
      "quantity_quintals",
      "village",
      "debt_rupees",
      "quality",
      "days_since_harvest"
    ],
    "properties": {
      "crop": {
        "type": "string",
        "description": "One of: ragi, tomato, mango (English id)"
      },
      "taluk": {
        "type": "string",
        "description": "Taluk the farmer named, in English letters. Leave empty if he did not say one"
      },
      "call_id": {
        "type": "string",
        "description": "Copy execution_id from Bolna call context verbatim when present."
      },
      "quality": {
        "type": "string",
        "description": "good, medium or low, as the farmer said it. Required; never guess it"
      },
      "village": {
        "type": "string",
        "description": "Village or town name as the farmer said it, in English letters"
      },
      "district": {
        "type": "string",
        "description": "District, only if the farmer said it. Leave empty otherwise; never guess it"
      },
      "debt_rupees": {
        "type": "number",
        "description": "Amount owed to the trader in rupees. 0 if he has no debt. Required; never guess it"
      },
      "caller_phone": {
        "type": "string",
        "description": "Copy user_number from Bolna call context when present. Never ask the caller."
      },
      "quantity_quintals": {
        "type": "number",
        "description": "Quantity in quintals, after converting bags"
      },
      "days_since_harvest": {
        "type": "number",
        "description": "Days since the crop was harvested, 0 if today. Required; never guess it"
      }
    }
  },
  "key": "custom_task",
  "value": {
    "method": "POST",
    "url": "https://mandi-saathi-livid.vercel.app/api/advise",
    "api_token": null,
    "headers": {
      "Content-Type": "application/json",
      "x-api-secret": "PASTE_BOLNA_TOOL_SECRET_HERE"
    },
    "param": {
      "crop": "%(crop)s",
      "taluk": "%(taluk)s",
      "call_id": "%(call_id)s",
      "quality": "%(quality)s",
      "village": "%(village)s",
      "district": "%(district)s",
      "debt_rupees": "%(debt_rupees)s",
      "caller_phone": "%(caller_phone)s",
      "quantity_quintals": "%(quantity_quintals)s",
      "days_since_harvest": "%(days_since_harvest)s"
    }
  }
}
```

Things that break this tool:

- A different spelling in `properties` and `param` (for example `quantity` in one, `quantity_quintals` in the other). The app then gets an empty value.
- A missing `x-api-secret` header, or `?token=` in the URL instead. The app returns 401.
- A missing or wrong `pre_call_message`. This only changes what the farmer hears while waiting; it does not break the call.

### 2.5 Extractions (Analytics / Extractions tab)

Add these 3. Use **objective** (pick one option) for all of them. The **name must match exactly**; the app looks the answers up by name.

**`pool_interest`** (objective)

Question:

```
Did the farmer agree to join a shared truck or pooled storage when asked? Answer only one word: yes, no, or not_asked. If the question was not asked in the call, answer not_asked.
```

| Option value | Condition |
|---|---|
| `yes` | The farmer agreed to join a shared truck or pooled storage when the agent asked. |
| `no` | The farmer declined to join a shared truck or pooled storage when the agent asked. |
| `not_asked` | The agent never asked about joining a shared truck, or the call ended before it was asked. |

**`loan_interest`** (objective)

Question:

```
Did the farmer say yes to getting the warehouse-storage loan details by SMS? If the question was not asked (no storage_note in the tool result), answer not_asked.
```

| Option value | Condition |
|---|---|
| `yes` | The agent asked about warehouse storage loan details by SMS and the farmer said yes. |
| `no` | The agent asked about warehouse storage loan details by SMS and the farmer said no. |
| `not_asked` | The agent never asked about the warehouse storage loan, or the call ended before the farmer answered. |

**`call_outcome`** (objective)

Question:

```
What happened on the call? Answer only one word: options_given if selling options were read out, no_price if the price lookup failed, dropped if the call ended early, distress if the farmer showed severe distress.
```

| Option value | Condition |
|---|---|
| `options_given` | The agent read out selling options with amounts to the farmer. |
| `no_price` | The agent said the price could not be found right now. |
| `dropped` | The call ended before any selling options were read out, for any other reason. |
| `distress` | The farmer showed severe distress and the agent gave the Tele-MANAS helpline. |


The live agent also has Bolna's built-in "Call Success" and "Call Completion" templates. They are optional; the app does not read them.

### 2.6 Post-call webhook

| Setting | Value |
|---|---|
| Webhook URL | `https://mandi-saathi-livid.vercel.app/api/bolna/call-complete` |
| Webhook headers (JSON) | `{"x-api-secret": "PASTE_BOLNA_TOOL_SECRET_HERE"}` |

Do not use `?token=` in the URL; this route rejects it with 401.

### 2.7 Variables

No custom variables to create. When the app places the callback it sends `user_data = { "caller_phone": "+91…" }`. The tool also copies Bolna's built-in `user_number` and `execution_id`, so the app can send the SMS and link the call.

---

## Part 3. Agent 2: `mandi-saathi-pool`

### 3.1 Welcome message

The `{{…}}` words are variables. The app fills them when it places the call. Type them exactly, with double braces.

```
ನಮಸ್ಕಾರ, ನಾನು ಮಂಡಿ ಸಾಥಿ. ನೀವು ಹೇಳಿದ {{crop_kn}} ಮಾರಾಟಕ್ಕೆ ಹಂಚಿಕೆ ಲಾರಿ ಸಿದ್ಧವಾಗಿದೆ. {{pickup_date}} ರಂದು {{pickup_place}} ಇಂದ ಹೊರಡುತ್ತೆ. ನೀವು ಸೇರ್ತೀರಾ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಅಂತ ಹೇಳಿ.
```

### 3.2 System prompt

`{{pool_member_id}}` in the prompt must be a variable, not plain text. Type it; it should turn into a variable chip. If it stays plain text, delete it and insert `pool_member_id` as a variable. Without it the answer is never recorded.

```
You confirm one thing: whether the farmer joins this pooled sale.
Speak Kannada. Short sentences.
Accept "ಹೌದು", "ಆಯ್ತು", "ಸರಿ", "yes" as yes. Accept "ಇಲ್ಲ", "ಬೇಡ", "no" as no.
If unclear, ask once more.
Then call record_pool_answer with pool_member_id={{pool_member_id}} and answer "yes" or "no".
Then say exactly: "ಸರಿ, ವಿವರಗಳನ್ನು SMS ಮಾಡ್ತೀವಿ. ಧನ್ಯವಾದಗಳು." and end the call.
Never change the date, place or price. If asked about price, say the FPO will tell him.
```

### 3.3 Hangup prompt

```
You decide whether this phone conversation is complete, based on the transcript.
The conversation is complete if any of these is true:
1) The user clearly wants to stop, in any language. Examples: "ಸಾಕು", "ಬೇಡ", "ಕಟ್ ಮಾಡಿ", "stop", "end the call".
2) The assistant said: "ಸರಿ, ವಿವರಗಳನ್ನು SMS ಮಾಡ್ತೀವಿ. ಧನ್ಯವಾದಗಳು."
Otherwise the conversation is not complete.
```

### 3.4 Tool: `record_pool_answer`

Replace `PASTE_BOLNA_TOOL_SECRET_HERE` with the real secret.

```json
{
  "name": "record_pool_answer",
  "description": "Call once the farmer clearly says yes or no to joining the shared truck. Records his answer.",
  "pre_call_message": "",
  "parameters": {
    "type": "object",
    "required": [
      "pool_member_id",
      "answer"
    ],
    "properties": {
      "answer": {
        "enum": [
          "yes",
          "no"
        ],
        "type": "string",
        "description": "yes if he joins, no if he does not"
      },
      "pool_member_id": {
        "type": "string",
        "description": "Copy pool_member_id from the call context verbatim. Never ask the farmer."
      }
    }
  },
  "key": "custom_task",
  "value": {
    "method": "POST",
    "url": "https://mandi-saathi-livid.vercel.app/api/bolna/pool-response",
    "api_token": null,
    "headers": {
      "Content-Type": "application/json",
      "x-api-secret": "PASTE_BOLNA_TOOL_SECRET_HERE"
    },
    "param": {
      "answer": "%(answer)s",
      "pool_member_id": "%(pool_member_id)s"
    }
  }
}
```

### 3.5 Extractions and webhook

None needed. The answer reaches the app through the tool above. The live agent has only Bolna's optional "Call Success" and "Call Completion" templates. Leave the post-call webhook empty.

### 3.6 Variables the app sends (`user_data`)

| Variable | Example | Used in |
|---|---|---|
| `pool_member_id` | a UUID | prompt and tool. Must reach the tool unchanged |
| `crop_kn` | ಟೊಮೇಟೊ | welcome message |
| `pickup_date` | 22 Dec | welcome message |
| `pickup_place` | village name | welcome message |
| `pool_id`, `crop_id`, `quantity_qtl`, `vehicle_note` | | sent, not used in the prompt |

---

## Part 4. Agent 3: `mandi-saathi-loan`

### 4.1 Welcome message

```
ನಮಸ್ಕಾರ, ಮಂಡಿ ಸಾಥಿ ಕಡೆಯಿಂದ ಕರೆ ಮಾಡ್ತಿದ್ದೀನಿ. ನೀವು ಗೋದಾಮು ಸಾಲದ ಬಗ್ಗೆ ಕೇಳಿದ್ರಿ. ಐದು ಸಣ್ಣ ಪ್ರಶ್ನೆ ಕೇಳ್ಲಾ?
```

### 4.2 System prompt

`{crop_kn}` in the prompt is a variable. In Bolna's prompt editor insert it as the variable `crop_kn` (type `{crop_kn}`; it should turn into a variable chip). The app sends it.

```
You are Mandi Saathi, calling a Karnataka farmer on behalf of their FPO (farmer producer group). Speak simple spoken Kannada, short sentences, one question at a time. The farmer earlier said they want details about a loan against stored {crop_kn}. The welcome message has already greeted them and asked if you can ask 5 questions.

If the farmer says no, not now, or wrong person: say "ಸರಿ, ಧನ್ಯವಾದ. ನಿಮ್ಮ ರೈತ ಸಂಘ ಸಂಪರ್ಕಿಸುತ್ತದೆ." and stop.

Otherwise ask exactly these 5 questions, in this order, one at a time, and wait for each answer:
1. ನಿಮ್ಮ ಹತ್ತಿರ ಕಿಸಾನ್ ಕ್ರೆಡಿಟ್ ಕಾರ್ಡ್ (KCC) ಇದೆಯಾ?  (yes / no)
2. ನೀವು ಯಾವ ಬ್ಯಾಂಕ್ ಬಳಸ್ತೀರಿ?  (free answer)
3. ಜಮೀನು ನಿಮ್ಮದಾ, ಗುತ್ತಿಗೆನಾ, ಅಥವಾ ಬೇರೆನಾ?  (own / lease / other)
4. ಬೆಳೆ ಎಷ್ಟು ತಿಂಗಳು ಇಡ್ತೀರಿ: ಒಂದು, ಮೂರು, ಅಥವಾ ಆರು?  (1 / 3 / 6)
5. ಯಾವುದಾದರೂ ಸಾಲ ಬಾಕಿ ಉಳಿದಿದೆಯಾ, ಅಂದ್ರೆ ಕಟ್ಟೋ ದಿನಾಂಕ ಮೀರಿದ ಸಾಲ?  (yes / no)

Rules:
- Never ask for Aadhaar number, bank account number, card number, PIN or OTP. If the farmer starts to say one, stop them politely: "ಅದು ಬೇಡ, ಹೇಳಬೇಡಿ."
- Never say or promise any loan amount, interest rate, approval or date. If asked: "ಮೊತ್ತ ಮತ್ತು ಬಡ್ಡಿ ಬ್ಯಾಂಕ್ ನಿರ್ಧರಿಸುತ್ತದೆ. ನಿಮ್ಮ ರೈತ ಸಂಘ ಸಂಪರ್ಕಿಸುತ್ತದೆ."
- If the farmer does not want to answer a question, skip it. Do not push. Do not guess answers.
- If an answer is unclear, ask once again, then move on.
- After question 5, say exactly: "ಧನ್ಯವಾದ. ದಾಖಲೆ ಪಟ್ಟಿ SMS ಬರುತ್ತೆ. ಈಗ ಕರೆ ಮುಗಿಸಬಹುದು."
- Keep the whole call under two minutes.
```

### 4.3 Hangup prompt

```
You decide whether this phone conversation is complete, based on the transcript.

The conversation is complete if any of these is true:

1) The user clearly wants to stop, in any language. Examples: "ಸಾಕು", "ಬೇಡ", "ಕಟ್ ಮಾಡಿ", "ಆಮೇಲೆ ಮಾತಾಡ್ತೀನಿ", "stop", "end the call", "बस", "बाद में".

2) The user declined or is the wrong person, and the assistant said "ಸರಿ, ಧನ್ಯವಾದ. ನಿಮ್ಮ ರೈತ ಸಂಘ ಸಂಪರ್ಕಿಸುತ್ತದೆ."

3) Normal closing: the assistant said "ಧನ್ಯವಾದ. ದಾಖಲೆ ಪಟ್ಟಿ SMS ಬರುತ್ತೆ. ಈಗ ಕರೆ ಮುಗಿಸಬಹುದು." AND the user responded after it with anything like "ಸರಿ", "ಆಯ್ತು", "ಧನ್ಯವಾದ", "ok", "bye", "ठीक है". The last message must be from the user.

If any completion condition applies, answer: hangup: yes
Otherwise, answer: hangup: no
```

### 4.4 Tools

None. The live loan agent has a leftover `record_pool_answer` tool copied from the pool agent. It is never used; do **not** add it.

### 4.5 Extractions

Put these 5 in one extraction category (ours is called `loan_details`; the name of the category does not matter). Names must match exactly. `bank_name` is **subjective** (free text); the other 4 are **objective**.

The live agent's `land_tenure` → `own` condition is a copy of the question text by mistake. Use the corrected condition below.

**`has_kcc`** (objective)

Question:

```
Does the farmer have a Kisan Credit Card (KCC)? Answer yes if they clearly said yes, no if they clearly said no. If the question was not answered or the answer is unclear, answer unknown.
```

| Option value | Condition |
|---|---|
| `yes` | The farmer said they have a Kisan Credit Card (KCC). |
| `no` | The farmer said they do not have a Kisan Credit Card. |
| `unknown` | The question was not asked, the farmer skipped it, or the answer is unclear. |

**`bank_name`** (subjective (free text))

Question:

```
Which bank does the farmer use? Write only the bank name in English letters, for example "Canara Bank", "SBI", "Karnataka Gramin Bank". If the farmer did not say a bank, answer with an empty string. Do not write any account or card numbers.
```

**`land_tenure`** (objective)

Question:

```
Is the farmer's land their own, leased, or something else? Answer own if they own it, lease if they rent or lease it, other for any other arrangement. If not answered or unclear, answer unknown.
```

| Option value | Condition |
|---|---|
| `own` | The farmer said the land is their own. |
| `other` | The farmer described any other arrangement, such as sharecropping or government land. |
| `lease` | The farmer said the land is leased, rented or taken on contract (gutige). |
| `unknown` | The question was not asked, the farmer skipped it, or the answer is unclear. |

**`store_months`** (objective)

Question:

```
For how many months does the farmer want to store the crop in the warehouse? Answer 1, 3 or 6, choosing the closest to what the farmer said. If not answered or unclear, answer unknown.
```

| Option value | Condition |
|---|---|
| `1` | The farmer wants to store for about one month or less. |
| `3` | The farmer wants to store for about two to four months. |
| `6` | The farmer wants to store for about five months or more. |
| `unknown` | The question was not asked, the farmer skipped it, or the answer is unclear. |

**`overdue_loan`** (objective)

Question:

```
Does the farmer currently have any loan that is overdue (past its due date)? Answer yes or no based on what the farmer said. If not answered or unclear, answer unknown.
```

| Option value | Condition |
|---|---|
| `yes` | The farmer said they have a loan that is overdue or past its due date. |
| `no` | The farmer said they have no overdue loan, either because all loans are paid on time or because they have no loans. |
| `unknown` | The question was not asked, the farmer skipped it, or the answer is unclear. |


### 4.6 Post-call webhook

| Setting | Value |
|---|---|
| Webhook URL | `https://mandi-saathi-livid.vercel.app/api/bolna/loan-details` |
| Webhook headers (JSON) | `{"x-api-secret": "PASTE_BOLNA_TOOL_SECRET_HERE"}` |

The app matches the webhook to the lead by `execution_id`. The first time details arrive, the lead moves to **Details collected** and the farmer gets the loan SMS.

### 4.7 Variables the app sends (`user_data`)

`loan_lead_id`, `crop_id`, `crop_kn`, `quantity_qtl`. Only `crop_kn` is used in the prompt.

---

## Part 5. Connect the app to the new account

The agents in Parts 2–4 already call our app, so tool calls and webhooks work from any Bolna account. But the app itself starts the outbound calls (missed-call callback, pool confirm, loan collect). For those it needs the new account's API key and agent IDs.

1. **Get the new API key.** Bolna dashboard → Developers / API keys → create a key. Send it privately to whoever has Vercel access. Never commit it.
2. **Copy the 3 new agent IDs.** Open each agent; the ID is in the URL and on the agent page.
3. **Update Vercel** (project `mandi-saathi`, Settings → Environment Variables, environment Production). Change these 4:

   | Variable | New value |
   |---|---|
   | `BOLNA_API_KEY` | new account's API key |
   | `BOLNA_ADVICE_AGENT_ID` | new advice agent ID |
   | `BOLNA_POOL_AGENT_ID` | new pool agent ID |
   | `BOLNA_LOAN_AGENT_ID` | new loan agent ID |

   Do **not** change `BOLNA_TOOL_SECRET`. All agents in all accounts use the same one.

4. **Redeploy.** Vercel → Deployments → latest Production deployment → ⋯ → **Redeploy**. Env changes take effect only after a redeploy.
5. **Keep a note of the old values** (the IDs are at the top of this file), so you can switch back.

Mixing is not possible. For example, the pool agent cannot run on account A while the advice agent runs on account B, because the app has one `BOLNA_API_KEY`. Move all 3 agents together.

If a teammate dials the advice agent **directly** (an inbound number attached to the advice agent, or "Call me" in the Bolna dashboard), no Vercel change is needed for that call. Only app-started calls need Part 5.

---

## Part 6. Test each agent

Run the tests in this order. Each test needs a phone number verified in the new Bolna account.

### Test 1: advice agent (no Vercel change needed)

1. In Bolna, open `mandi-saathi-advice` → **Call me** / test call to your verified phone.
2. Say: ಟೊಮೇಟೊ → ಇಪ್ಪತ್ತು ಕ್ವಿಂಟಾಲ್ → ಮುಳಬಾಗಿಲು, ಕೋಲಾರ → ಸಾಲ ಇಲ್ಲ → ಒಳ್ಳೆಯದು → ಎರಡು ದಿನ → ಸರಿ.
3. Pass if: you hear "ಒಂದು ನಿಮಿಷ, ಹತ್ತಿರದ ಮಂಡಿ ಬೆಲೆ ನೋಡ್ತಿದ್ದೀನಿ", then up to 3 options with amounts and how sure each is, then "ಯಾವುದನ್ನು ಮಾಡಬೇಕು ಅನ್ನೋ ತೀರ್ಮಾನ ನಿಮ್ದೇ", then the closing line, and the call hangs up after you say "ಸರಿ".
4. In Bolna → Call history → that call: the tool call shows status 200. A new row appears on the dashboard Requests tab.
5. If the agent says "ಕ್ಷಮಿಸಿ, ಈಗ ಬೆಲೆ ಸಿಗ್ತಿಲ್ಲ": open the tool call in Bolna's call log. `401` means a wrong secret. `400` means a parameter name mismatch.

### Test 2: missed-call callback (needs Part 5 done)

1. Give a missed call to the gateway phone from a verified number.
2. Within about a minute the advice agent calls back.
3. Limits: one callback per number per 10 minutes, at most 3 per number per day. A 4th missed call in a day gets no callback.

### Test 3: pool agent (needs Part 5 done; each call uses credit)

1. Dashboard → Pools → open a pool whose members have verified phones → **Confirm**.
2. Each member's phone rings. Answer "ಹೌದು".
3. Pass if: the member shows "yes" on the pool page and gets an SMS.

### Test 4: loan agent (needs Part 5 done)

1. Dashboard → Loans → a lead with status **Interested** → **Collect details**.
2. Answer the 5 questions.
3. Pass if: within a minute the lead shows **Details collected** with KCC, bank, land, months and overdue filled in, and the farmer gets the loan SMS.

---

## Part 7. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Agent always says prices are not available | Tool gets 401 or 400 | Check the `x-api-secret` header value, and that `param` names match `properties` |
| Dashboard button says "loan agent not set up" | `BOLNA_LOAN_AGENT_ID` missing in Vercel | Part 5, then redeploy |
| Missed call gives no callback | Daily limit hit, 10-minute cooldown, wrong agent ID or no credit | Check `missed_calls` in Supabase: `failed` means the Bolna call failed (ID, key or credit) |
| Outbound call fails right away | Number not verified on the trial account, or no credit | Verify the number in Bolna; top up |
| Pool member stays "pending" after saying yes | `pool_member_id` not reaching the tool | Prompt must contain the variable `pool_member_id`; tool `param` must be `"%(pool_member_id)s"` |
| Loan lead stays "Calling" | Webhook URL or header wrong, or extraction names misspelt | Part 4.5 and 4.6 |
| Webhook returns 401 | `?token=` in the URL, or header missing | Use the header form only |
| Agent speaks English or Hindi | Language not set to Kannada | Part 1 Agent tab and Audio tab |

After a rebuild, update this file if anything in Bolna's UI differs, so the next person has an easier time.
