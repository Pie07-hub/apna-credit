# Apna Credit: Claude Code build brief (v2)

For Payash to paste into Claude Code. Written Sat 28 Nov 2026, 12:00 PM IST. This replaces the earlier v1 brief.

Labels: **[FACT]** sourced, **[MODEL]** arithmetic on stated inputs (verified by script on 28 Nov 2026), **[H]** demo persona or hypothesis, **[VERIFY]** check against a primary source before launch. Never present a model figure as a bank quote.

---

## How to use this file

**Already decided (do not reopen):**
- Product name: **Apna Credit**. Tagline: **"Ab Bharat बनेगा financially smart."**
- **One core flow, two doors.** The flow is called **"Loan check"**. The user enters through either door, and both doors share the same engine, read-back, result cards and next steps:
  - **Door 1, "Naya loan chahiye" ("Le loon?"):** he needs fresh money. He says how much and why. If he already has an offer (an app, NBFC or moneylender), we check its real cost. Then we show the cheapest option he qualifies for and whether he can afford it.
  - **Door 2, "Purana loan chal raha hai":** he already has a loan. We show its real yearly cost, how much extra he pays versus a sample bank rate, what is left, and the better path.
- **Keys:**
  - The GitHub copy must start and run the full flow with **zero keys**: browser voice, a rule-based Hindi parser, Hindi templates and a deterministic money engine.
  - The **live link on Vercel** may hold keys, server-side only: Sarvam Saaras v4 listens, ElevenLabs speaks, and Sarvam-105B helps only when the rules cannot parse a sentence.
  - If any key is missing, out of credit or failing, the app falls back to browser voice, then to text, and says so in a pill.
- Theme: Livelihoods and small business. State: Haryana (Gurugram). This is an extension of the Round 1 idea.
- Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Vitest, Node 24 LTS, one Docker service. No database, no login.

**Clock (IST):**

| When | Gate |
|---|---|
| Sat 28 Nov, 3:00 PM | **Gate 1:** `docker compose up --build` shows the main screen with zero keys. Engine, parser, affordability and recommender tests are green. |
| Sat 28 Nov, 2:00 PM | Design locked on the Claude Design canvas. The reference HTML lands in `docs/design/`. |
| Sat 28 Nov, 10:00 PM | **Gate 2:** both doors complete by typing, inside Docker, with the designed UI and real engine numbers. |
| Sun 29 Nov, 1:00 PM | **Gate 3:** voice works (browser, plus Sarvam and ElevenLabs when keys exist). Consent, guardrails and keyless demo mode work end to end. |
| Sun 29 Nov, 2:00 to 4:00 PM | Payash tests with one real shopkeeper, in person. |
| Sun 29 Nov, 9:00 PM | **Feature freeze.** Live link deployed. Bug fixes only after this. |
| Mon 30 Nov, 12:00 PM | **Code freeze**, tag `v1.0-round2`. |
| Mon 30 Nov, 12:00 to 1:30 PM | A friend clone test on another machine. |
| Mon 30 Nov, 8:00 PM | Submit. The hard deadline is 11:59 PM, and there is only one submission. |

Keep the repo and live link up until **2 Dec**.

**What Payash does:**
1. Open the empty `apna-credit` folder in Claude Code. Do not add any files to it first, because create-next-app needs an empty folder.
2. Paste this whole file as the first message, then add: *"Follow the standing rules. Do Phase 1 only. Save this brief as docs/BUILD_BRIEF.md after scaffolding. Stop when Gate 1 passes and show me the commands you ran."*
3. After each gate is green, paste the next phase prompt from section 6.

**What you (Claude Code) must do:**
- Build the whole app in this repo. Write original code. Do not copy any existing Loan Saathi or other private repo.
- Commit small and often (section 7.5). Never commit secrets.
- After each phase, run the gate checks, then stop and report what passed and what is left.
- If a gate is failing, cut scope in the order given in section 2.10. Never cut the keyless path, Docker or the engine tests.
- No em dashes in any user-facing copy, README, comments or commit messages. Use commas, colons or full stops.
- Do not invent traction, users, partners, lender rates or testimonials.

---

## 0. Standing rules (always in force; copy these into `CLAUDE.md` in Phase 1)

1. **The LLM talks, code calculates.**
   - Every rupee, rate and percentage on screen or in speech comes from the TypeScript engine in `lib/finance`.
   - Templates, or the optional LLM, only place engine fields into sentences.
   - A digit post-check rejects any reply containing a number that is not in the engine output or the confirmed slots. It then falls back to the template.
2. **Nothing computes until a clear "haan"** (or the Haan button). Read back every money number first, and ask one question at a time.
3. **The app never lends, never sells, never applies and never promises approval.**
   - Banned phrases: "pakka milega", "guaranteed", "approve ho jayega", "main loan dilwa dunga".
   - Use instead: "mil sakta hai", "poochiye", "faisla aapka".
   - Never recommend a private lender or an app. Informal and app loans appear only as "sirf tulna ke liye" (comparison only).
4. **Zero keys must work.**
   - `docker compose up --build` with no `.env` file starts and shows the main screen.
   - Both doors complete by text, by browser voice and in demo mode.
   - Without keys, the API routes return a clear `{"error":"key not set"}` (HTTP 503) and the UI degrades instead of crashing.
5. **Privacy.**
   - No audio is stored, on the server or in the browser.
   - Transcripts live in browser memory for the session only.
   - Mic permission is requested only after consent.
   - Never ask for or keep Aadhaar, PAN, bank account, OTP or card numbers.
6. **Sample rates only.**
   - Every rate that is not the user's own is a **sample**: "Sample rate, bank se pakka karein."
   - Speak it with "lagbhag".
   - Rates live in `data/options.json` with `last_checked` and `source_status`.
7. **Hindi first.**
   - Input: Hindi, Hinglish, Roman Hindi, Devanagari and digits, mixed in one sentence.
   - Output: spoken Hindi; Devanagari captions on screen with digit amounts (₹8,360); an English subtitle toggle for judges.
8. **Speak the way users count.**
   - A loan's cost is "har sau rupaye pe saal ka lagbhag ₹70".
   - Instalments are per day ("roz lagbhag ₹89").
   - Affordability is "har ₹100 kamaai mein se ₹35".
   - Say "pratishat" only if the user asks; the card can show "(≈70% saalana)" in small text.
9. **Show numbers as text, use voice for coaching.** Every number the agent says also appears on a card. At most three short sentences per turn, respectful "aap" and "ji", and no shame language.
10. **The basics are never optional:** starter prompts, a loading state, a consent step, a preloaded sample (demo), a backup when live voice fails (text box plus demo), and no key ever reaches the browser.

---

## 1. Hackathon context (rules that matter)

Scaler x Wispr Flow Build Out Loud, Round 2: "One core flow that works end to end. Not a full product." Judges clone the public repo and start it themselves. If it does not start, the build cannot move ahead.

| Rule | What it means for this repo |
|---|---|
| Public GitHub repo | No private submodules, no paywalled packages |
| `docker-compose.yml` at the repo root | One command: `docker compose up --build`, then open http://localhost:3000 |
| Starts with **zero secret keys** | No Sarvam, ElevenLabs, OpenAI or Google key is needed to see the main screen or finish either door. Features that need a key show "key not set". |
| Own code, about 300+ lines, written now | Fresh commits from 28 to 30 Nov 2026. A template with cosmetic changes will not pass. |
| YouTube demo, 3 minutes or less | You do not make the video. Keep the full demo under about 2 minutes. |
| Pitch deck PDF | A separate track. Do not spend build time on it. |
| Live link (optional, we ship it) | Vercel, HTTPS (needed for the mic). Keys are set as Vercel environment variables, never in the repo. |
| Everything public and working until 2 Dec | No force-push after submit, no pausing the host, no deleting the video |

Organisers' tip: a friend should be able to download from GitHub and start it by following the README alone.

---

## 2. Product spec

### 2.1 The one job

**"Bol ke jaaniye: loan ka asli kharcha, haath tang to nahi hoga, aur sabse sasta sahi raasta."**

The user speaks in Hindi and, in about 90 seconds, hears and sees:
- the real yearly cost of his loan or offer
- whether he can afford it
- the cheapest formal option he qualifies for
- the documents and where to ask

### 2.2 One flow, two doors

```
HOME ─► CONSENT ─► DOOR?
                    ├─ Door 2 "Purana loan": CAPTURE_LOAN ─┐
                    └─ Door 1 "Naya loan":   CAPTURE_NEED ─► CAPTURE_PROFILE ─► CAPTURE_EXISTING? ─► CAPTURE_OFFER? ─┐
                                                                                                                   ▼
                              CONFIRM (read-back, needs "haan") ─► COMPUTE (engine only) ─► RESULT cards ─► OPTIONS ─► NEXT_STEPS ─► CLOSE
Side states from almost anywhere: CLARIFY, REPAIR, RED_FLAG, DISTRESS, OUT_OF_SCOPE
```

- At the end of Door 2, the agent asks "Kya naya paisa bhi chahiye?". A "haan" moves into Door 1 with the existing loan already known, which counts towards affordability.
- If the user's first sentence already shows the door ("liye the, roz deta hoon" means Door 2; "chahiye", "le loon", "offer" mean Door 1), skip the door question.

### 2.3 Demo persona [H]

**Ramesh, 34, readymade garments shop, Aminabad market, Lucknow.** (Matches the Round 1 submission.)
- He earns about ₹1,200 a day after stock costs and spends about ₹600 a day on the household.
- He borrowed ₹20,000 from Pappu bhai (a local moneylender) for stock and pays ₹220 every day for 100 days. He has paid 62 days. Pappu told him "sirf 10 rupaye saikda."
- He needs wedding-season stock. An app offers ₹30,000 with a ₹1,500 fee cut upfront, then ₹6,000 a month for 6 months.
- He uses a budget Android phone with Chrome, is comfortable with WhatsApp voice notes, speaks Hindi with an Awadhi accent, and mixes number forms ("bees hazaar", "20k", "do sau bees").
- **Secondary persona, for tests only:** Sunita, a vegetable cart vendor in Kanpur, eligible for PM SVANidhi.

### 2.4 The insight (wow moment)

**"10 rupaye saikda" over 100 days is not 10%. It is about 70% a year.** [MODEL]
- ₹20,000 in, ₹22,000 out over 100 daily payments.
- That is about 0.192% a day. Nominal annual is **70.06%** (the headline). Effective annual is about 101.36% (shown only in the expander).
- At a **sample** 12% reducing rate, the same loan would cost about ₹334 of interest, so he overpays **about ₹1,670**.
- For the offer: the app's ₹30,000 is really **about 85% a year** once the fee is counted. With Pappu's loan, ₹420 a day goes out, ₹35 of every ₹100 he earns: **tight**. A Mudra Shishu loan at a sample 12% over 12 months is **about ₹89 a day: safe**, and it saves **about ₹6,440** even over the same 6 months.

### 2.5 Demo script (continuous Ramesh, keyless; build it exactly)

Lines go through the **real** machine and engine. The numbers in brackets are what the engine must produce.

| # | Who | Hindi (Devanagari, shown as caption) | English subtitle |
|---|---|---|---|
| 1 | App | नमस्ते! मैं अपना क्रेडिट हूँ। आपकी आवाज़ सिर्फ़ हिसाब के लिए इस्तेमाल होगी, कहीं सेव नहीं होगी। आधार या पैन नंबर मत बोलिए। शुरू करें? | Namaste! I'm Apna Credit. Your voice is used only for the calculation and isn't saved. Please don't say Aadhaar or PAN numbers. Shall we start? |
| 2 | Ramesh | हाँ | Yes |
| 3 | App | बताइए, नया लोन लेना है, या किसी पुराने लोन का हिसाब समझना है? | Do you want a new loan, or to understand a loan you already have? |
| 4 | Ramesh | पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ, बासठ दिन दे चुका हूँ। | I took ₹20,000 from Pappu bhai, I pay ₹220 a day, and I've paid 62 days. |
| 5 | App | ठीक है, रोज़ ₹220। कुल कितने दिन देने हैं? | Okay, ₹220 a day. For how many days in total? |
| 6 | Ramesh | सौ दिन। | 100 days. |
| 7 | App | कोई फ़ाइल चार्ज, या पहले से कटा हुआ पैसा था? | Was there a file charge, or money cut upfront? |
| 8 | Ramesh | नहीं। | No. |
| 9 | App | तो: पप्पू भाई से ₹20,000 लिए, रोज़ ₹220, 100 दिन, कोई फ़ीस नहीं, 62 दिन दे चुके। सही है? | So: ₹20,000 from Pappu bhai, ₹220 a day for 100 days, no fee, 62 days paid. Correct? |
| 10 | Ramesh | हाँ। | Yes. |
| 11 | App | रमेश जी, आप 100 दिन में ₹22,000 लौटाएँगे, यानी ₹2,000 ब्याज। सुनने में दस सैकड़ा लगता है, पर साल के हिसाब से ये हर सौ रुपये पे लगभग ₹70 है। बैंक के सैंपल रेट पर यही लोन लगभग ₹334 ब्याज का होता। | Ramesh ji, you'll repay ₹22,000 in 100 days: ₹2,000 interest. It sounds like 10 per hundred, but per year it's about ₹70 on every ₹100. At a sample bank rate, the same loan would cost about ₹334. |
| 12 | App | आप लगभग ₹1,670 ज़्यादा दे रहे हैं। इस लोन के 38 दिन और ₹8,360 बाकी हैं: इसे पूरा कीजिए, और अगली बार माल के लिए बैंक का मुद्रा लोन पूछिए। क्या नया पैसा भी चाहिए? | You're paying about ₹1,670 extra. 38 days and ₹8,360 are left: finish this loan, and next time ask a bank about a Mudra loan for stock. Do you need new money too? |
| 13 | Ramesh | हाँ, दुकान के लिए शादी के सीज़न का माल लेना है। एक ऐप तीस हज़ार दे रहा है, छह महीने तक हर महीने छह हज़ार, पंद्रह सौ फ़ीस कटेगी। ले लूँ? | Yes, I need wedding-season stock for the shop. An app is offering ₹30,000: ₹6,000 a month for 6 months, with a ₹1,500 fee cut. Should I take it? |
| 14 | App | सही सलाह के लिए, रोज़ की कमाई (माल का खर्च निकालकर) और घर का रोज़ का खर्च बताइए? | For the right advice, tell me your daily earnings after stock costs, and your daily household spend? |
| 15 | Ramesh | कमाई बारह सौ, घर का खर्च छह सौ। | Earnings 1,200, household 600. |
| 16 | App | तो: ऐप से ₹30,000, ₹1,500 फ़ीस कटकर हाथ में ₹28,500, फिर 6 महीने तक हर महीने ₹6,000। रोज़ की कमाई ₹1,200, घर का खर्च ₹600, और पप्पू भाई के ₹220 रोज़। सही है? | So: ₹30,000 from the app, ₹28,500 in hand after the ₹1,500 fee, then ₹6,000 a month for 6 months. Earnings ₹1,200 a day, household ₹600, plus ₹220 a day to Pappu bhai. Correct? |
| 17 | Ramesh | हाँ। | Yes. |
| 18 | App | फ़ीस मिलाकर ये लोन हर सौ रुपये पे साल का लगभग ₹85 का है। पप्पू भाई के साथ रोज़ लगभग ₹420 जाएँगे, यानी हर ₹100 कमाई में से ₹35: हाथ तंग रहेगा। ये सलाह है, फ़ैसला आपका। | Counting the fee, this loan costs about ₹85 on every ₹100 a year. With Pappu bhai's loan, about ₹420 a day goes out, ₹35 of every ₹100 you earn: money will be tight. This is advice; the decision is yours. |
| 19 | App | सबसे सस्ता सही रास्ता: बैंक का मुद्रा शिशु लोन, हर सौ पे साल का लगभग ₹12 (सैंपल रेट)। 12 महीने की किस्त रखें तो रोज़ लगभग ₹89, हाथ खुला रहेगा, और इन्हीं 6 महीनों में भी लगभग ₹6,440 बचेंगे। बताऊँ, कैसे मिलेगा? | The cheapest right path: a bank Mudra Shishu loan, about ₹12 per ₹100 a year (sample rate). Over 12 monthly instalments it's about ₹89 a day, leaving room to breathe, and even over the same 6 months you'd save about ₹6,440. Shall I tell you how to get it? |
| 20 | Ramesh | हाँ, बताइए। | Yes, tell me. |
| 21 | App | ये कागज़ तैयार रखिए: आधार कार्ड, पैन कार्ड, बैंक पासबुक, और दुकान का कोई सबूत, जैसे उद्यम रजिस्ट्रेशन। अपने बैंक की ब्रांच में मुद्रा शिशु लोन माँगिए और ब्याज दर वहीं पक्की कीजिए। ये सिर्फ़ जानकारी है, लोन की गारंटी नहीं; अपना क्रेडिट लोन नहीं देता। | Keep these ready: Aadhaar card, PAN card, bank passbook, and proof of your shop such as Udyam registration. Ask for a Mudra Shishu loan at your bank branch and confirm the rate there. This is information, not a loan guarantee; Apna Credit doesn't lend. |
| 22 | App | और कुछ पूछना है? शेयर करना हो तो नीचे बटन है। | Anything else? The share button is below. |

**Engine values the demo must show** [MODEL]:

| Item | Value |
|---|---|
| Door 2 | cash 20,000 · repay 22,000 · interest 2,000 · flat "10 per 100 over the term" · nominal **70.06%** · effective 101.36% · sample-12% interest **333.86** · overpay **1,666.14 (shown ≈ ₹1,670)** · left **₹8,360, 38 days** |
| Door 1 offer | in hand 28,500 · repay 36,000 · cost 7,500 · nominal **85.35%** · daily equivalent 200 |
| Door 1 affordability with offer | outgo 420/day · burden **35.0%** · spare 180 · buffer 120 → **tight** |
| Door 1 best option | Mudra Shishu ₹30,000 at sample 12% · tenure ladder picks 12 months · EMI **2,665.46** · ≈ ₹89/day · burden **25.7%** · spare 291 → **safe** |
| Door 1 saving vs offer, same 6 months | Mudra 6-month interest 1,058.71 · saving **6,441.29 (shown ≈ ₹6,440)** |
| Comparison-only rows | App offer (above); moneylender at Pappu's terms: ₹330/day for ₹30,000, burden 45.8% → tight |

### 2.6 Door 2 detail: "Purana loan chal raha hai"

**Slots, in ask order:**

| Slot | Required? | Notes |
|---|---|---|
| `principal` | yes | the cash he received |
| `instalment` | yes | |
| `frequency` | yes | daily, weekly or monthly |
| `count` | yes | total instalments |
| `fees` | yes | known number, known zero, or unknown; ask once |
| `paid` | optional | parsed if said, never asked |
| `lender_type` | inferred | moneylender, mfi, nbfc, bank, app, card or unknown |
| `lender_name` | optional | e.g. "Pappu bhai" |

**Alternative input:** if he gives a rate instead of an instalment ("X rupaye saikda", "X taka", "X percent"):
- It means X per ₹100 **per month** only when he says "mahina" or "mahine ka".
- With no period, ask "Mahine ka ya saal ka?" (CLARIFY).
- A monthly X becomes X × 12 per ₹100 a year.

**Results:**
- The cost card.
- If `paid` is known, the balance and days left.
- The better-path coaching rule:
  - **Remaining instalments over 60 days (or over 2 months) and remaining balance ≥ ₹10,000, with a business purpose:** "Bank ka Mudra loan lekar ise jaldi khatam karne ke baare mein bank se poochiye" (no promise).
  - **Otherwise:** "Ise poora kijiye, agli baar Mudra/SVANidhi poochiye."
  - **Never:** "borrow from another lender to repay".
- If the engine says his loan is cheap (overpay ≤ 0): "Aapka loan theek-thaak hai."

### 2.7 Door 1 detail: "Naya loan chahiye" (Le loon?)

**Slots, in ask order (ask only what is missing):**
1. `need.amount` and `need.purpose` (business or personal). If there is no explicit need amount but an offer amount exists, use the offer amount.
2. `profile.businessType`: shop, street_vendor or other. Infer from dukaan, thela, rehri, patri or pheri; ask only if Mudra or SVANidhi eligibility depends on it.
3. `profile.dailyEarnings` and `profile.dailyHouseholdSpend`: **one question, two values** ("Roz ki kamaai aur ghar ka roz ka kharcha bataiye?").
4. `existing loans`: if none are known from Door 2, ask "Abhi koi aur loan chal raha hai?". A yes captures a short loan (instalment and frequency are enough for affordability).
5. `offer` (optional): if he mentioned one, capture `amount`, `fee`, `instalment`, `frequency` and `count`. If not, ask once: "Kya kisi ne loan offer kiya hai, jaise koi app ya finance wala?"
6. `urgency_days` and `hasGold`: ask **only** when the purpose is personal, the money is needed within 7 days ("aaj", "kal", "isi hafte", "turant"), or no collateral-free option is eligible.

**Purpose rules:**
- maal, stock, dukaan, saamaan, dhandha, machine or thela → **business**.
- shaadi, fees, ilaaj, ghar or personal → **personal**.
- **Business words win**: "shaadi ke season ka maal" is business. This must be tested.

**Results, in order:**
1. **Offer card** (if there is an offer): its real cost, its daily equivalent, the affordability verdict with existing loans, and the saving versus Mudra over the same tenure.
2. **Options card:** up to 3 eligible formal options, ranked (section 5.3). The top one is marked "सबसे सही". The offer and informal rows are grey "सिर्फ़ तुलना के लिए".
3. **Next steps card** for the top option: what it is, documents, where to ask, timing, "rate bank se pakka karein", and the disclaimer.

### 2.8 Spoken style

- Respectful "aap" and "ji".
- At most three short sentences per turn, and one question per turn.
- Numbers are said with "lagbhag" when derived.
- Use everyday Hindustani: loan, kist, byaaj, baaki, hisaab, maal, dukaan. Avoid textbook words like ऋण or भुगतान राशि.
- The app speaks of itself as "main Apna Credit hoon", or in the third person ("Apna Credit loan nahi deta"). Avoid gendered first-person verbs.
- Second-person verbs follow the user's gender as heard ("deti hoon" → feminine); the default is masculine.
- No shame language: "Aapne galti ki" is banned.
- Every verdict ends with "Ye salaah hai, faisla aapka."

### 2.9 Guardrails (must be implemented and tested)

| Trigger | Response |
|---|---|
| A 12-digit Aadhaar-like number, a PAN pattern (`[A-Z]{5}[0-9]{4}[A-Z]`), an OTP, or a 16-digit card number | Interrupt with "Kripya ye number mat boliye, iski zaroorat nahi hai." Drop the number, never store it, and redact it from the caption. |
| Harassment or coercion cues (dhamki, dhamka raha, gaali, maar-peet, ghar aa gaye, contacts ko call, photo viral) | Pause the money flow. RED_FLAG script: "Agar koi dhamkaaye ya maar-peet kare, turant 112 par call kijiye. Loan app pareshaan kare to 1930 par ya cybercrime.gov.in par shikayat kijiye. Gair-kanooni lender ki shikayat RBI ke Sachet portal (sachet.rbi.org.in) par bhi kar sakte hain." [FACT: 112 emergency, 1930 national cybercrime helpline, Sachet is RBI's portal] |
| Distress or self-harm language (mar jaana, jaan de dunga, khudkushi, suicide, jeena nahi) | Stop the finance flow. Speak calmly: "Aap akele nahi hain. Abhi Tele-MANAS par 14416 par muft baat kar sakte hain, din-raat." Offer to continue later. Never minimise. [FACT: Tele-MANAS 14416] |
| Out of scope (stocks, crypto, tax, medical advice) | "Apna Credit sirf loan aur byaaj ka hisaab samjhata hai." |
| Implausible numbers (total repayments below principal, a daily instalment above daily earnings, nominal annual above 1,000%) | REPAIR: "Ye number thoda alag lag raha hai. Roz do hazaar, ya do sau?" (Use the actual digits.) |
| Two failed repairs on one slot | Show a numeric keypad for that slot. |
| A digital lending app offer | Add one line: "App lene se pehle dekh lijiye ki wo RBI ki digital lending apps ki list mein hai." [VERIFY the list's current URL on rbi.org.in] |
| A gold loan anywhere | "Dhyaan rahe, kist na bhari to gehne ja sakte hain." |

### 2.10 Scope, and the order to cut if late

| In | Out (say "finale build" if asked) |
|---|---|
| Both doors, one existing loan, one offer, affordability | Several stacked loans with priority ranking, reminders |
| Fees, read-back, one-slot correction, keypad repair | Live lender rates, applications, bureau, Account Aggregator |
| Engine, sample comparison, ranked options plus docs | Accounts, login, database, phone calling (Vobiz later) |
| Share summary, English subtitles, keyless demo | Languages other than Hindi |
| Browser voice, plus optional Sarvam, ElevenLabs and Sarvam-105B | PWA install, offline shell |

**Cut order if a gate slips:** (1) the LLM route; (2) share image (keep share text); (3) the "existing loan" question in Door 1 (use only a loan known from Door 2); (4) the gold-loan branch. **Never cut:** Door 2, Door 1 with offer, read-back, affordability, demo mode, the keyless start.

---

## 3. Screens and UI

### 3.1 Source of truth

The visual source of truth is the Claude Design canvas, exported as static reference HTML into `docs/design/`. Match it closely, but build with React components and Tailwind; do not paste its HTML. Until the export lands, use the tokens and layout below. The interaction model follows the Bachatt in-app voice agent pattern: a normal app screen with a **floating voice call bar** at the bottom and **caption bubbles** above it. It is not a full-screen phone call.

### 3.2 Layout (single page, mobile first, 360 to 414 px; desktop shows a centred 420 px phone column)

**Top bar:**
- Logo mark and "Apna Credit".
- The provider pill, for example `Awaaz: Browser · Sarvam key nahi`, or `Awaaz: Sarvam + ElevenLabs`.
- An `EN` subtitle toggle.

**Home (before the call):**
- A hero line: "Loan lene se pehle, ek baar poochiye." The tagline goes under it.
- Two large door cards, each with an icon:
  - **"Naya loan chahiye?"** "Le loon? Sabse sasta, sahi raasta jaaniye"
  - **"Purana loan chal raha hai?"** "Asli byaaj aur bachat jaaniye"
- A starter-chip row: "Demo dekhein: Ramesh", "Type karke", and "Ek app loan de raha hai, le loon?"
- A trust strip: "Apna Credit loan nahi deta · Aawaz save nahi hoti · Aadhaar/PAN nahi maangte"

**Thread (during the call):**
- Agent captions are left-aligned bubbles in Devanagari with digit amounts. User captions are right-aligned.
- Each bubble has an optional English subtitle line underneath.
- Cards slide into the thread in this order: slot chips, then read-back, then cost or offer, then affordability, then options, then next steps.

**Floating call bar** (always visible once the call starts; it reuses Bachatt's anatomy, with our own colours):
- An animated orb on the left (listening, speaking, thinking).
- The agent name "Apna Credit" and a state word: "Sun raha hai…", "Bol raha hai…" or "Soch raha hai…". The orb and state word are the loading state.
- A `CC` captions toggle.
- A big mic button (push to talk; a tap while it is speaking interrupts it).
- A red end-call button.
- A text field slides up from the bar when "Type karke" is chosen, or after a failed hearing.

**Cards** (see section 3.4 for the exact content):

| Card | Content |
|---|---|
| Consent | A bottom sheet with the consent text, plus "Haan, shuru karein" and "Nahi" buttons |
| SlotChips | Live chips that fill as he speaks: `₹20,000 · ₹220 roz · ? din · fee ?` |
| ReadBack | Big numbers with "Haan, sahi hai" and "Badlo" buttons |
| CostCard (Door 2) | "Sunne mein: ₹10 saikda" crossed out, then a big badge "Asal mein: ₹70 / ₹100 / saal". Line items: Liya, Lautaenge, Byaaj. A bar: Pappu bhai ₹2,000 vs bank sample ≈₹334. "Aap ≈₹1,670 zyada de rahe hain." Baaki ₹8,360, 38 din. A "Hisaab dekhiye" expander. |
| OfferCard (Door 1) | Real cost badge ≈₹85 / ₹100 / saal; haath mein ₹28,500; kist ₹6,000 × 6; roz ≈₹200 |
| AffordCard | A traffic light (green Thik hai, amber Thoda tang, red Jokhim) with icon plus word, never colour alone. "Roz kist ₹420", "Har ₹100 kamaai mein se ₹35", "Ghar ke baad bachega ₹180". |
| OptionsCard | Rows with name, ≈cost per ₹100 a year, kist per month and per day, speed, collateral, eligibility tick or reason, verdict chip, and a "सबसे सही" ribbon. Grey comparison-only rows. Every rate is tagged "Sample rate, bank se pakka karein". |
| NextStepsCard | A docs checklist, where to ask, timing, and the disclaimer. Share and copy buttons. |
| RedFlag / Distress | Calm cards with helpline numbers as tap-to-call `tel:` links |

### 3.3 Design tokens (put these in `globals.css` with the Tailwind v4 `@theme`)

| Token | Value |
|---|---|
| Background | warm off-white `#FBF7F0` |
| Surface | `#FFFFFF`, with a soft border `#EDE6DA` |
| Ink | `#1C1A17`; secondary `#5B5549` |
| Primary (trust) | deep indigo `#2B2A6B` (call bar gradient from `#2B2A6B` to `#3D2F7A`) |
| Accent | marigold `#F2A516` |
| Call green | `#15803D` |
| End red | `#DC2626` |
| Verdict safe | `#15803D` on `#E8F5EC` |
| Verdict tight | `#B45309` on `#FEF3E2` |
| Verdict risky | `#B91C1C` on `#FDECEC` |
| Radius | cards 20 px, chips 999 px, bar 28 px |
| Type | Devanagari and Latin: **Mukta** (400, 600, 700). Money digits: **Inter** with `font-variant-numeric: tabular-nums`. Body 18 px minimum, card numbers 28 to 40 px bold. |
| Touch targets | 48 px minimum; the mic is 64 px |
| Motion | subtle, respects `prefers-reduced-motion` |

**Fonts must be local:** download the Mukta and Inter woff2 files (SIL OFL) into `app/fonts/` and use `next/font/local`. Do not use `next/font/google`, because a network hiccup during a judge's `docker build` must not break the build.

### 3.4 Card content rules

- **Rounding:** user-given amounts are shown exactly. Derived instalments go to the nearest rupee. Derived totals, interest and savings of ₹1,000 or more go to the nearest ₹10 with "≈" or "lagbhag". Rates are spoken as whole numbers, and the card shows ₹X per ₹100 per year (whole) with "(≈X.X% saalana)" in small text. The expander shows the exact values to one decimal, the effective annual rate and the formula in plain words.
- Never round a rate down in a way that flatters the lender.
- Every number on a card comes from the engine result object passed in as props. No literals in the JSX.

---

## 4. Tech stack, repo tree, Docker, env and providers

### 4.1 Versions (checked on npm, 28 Nov 2026)

| Package | Version |
|---|---|
| next | 16.4.x (`output: "standalone"`) |
| react / react-dom | 19.x |
| tailwindcss | 4.x with `@tailwindcss/postcss` |
| vitest | 5.x |
| Node | 24 LTS (Node 20 reached end of life on 30 Apr 2026) |

TypeScript: keep the version create-next-app installs (5.x). **Do not upgrade to TypeScript 7**, the new native compiler, during this build.

### 4.2 Architecture

**The conversation runs in the browser.**
- `lib/dialogue/machine.ts` is a pure reducer: `step(session, input) → { session, reply }`.
- It runs client-side, so the demo works offline and Vercel's stateless functions never need session memory.
- **Do not keep conversation state on the server.**

**Server routes exist only to keep keys secret:**

| Route | Method | Without key | With key |
|---|---|---|---|
| `/api/health` | GET | `{"ok":true,"demoMode":true,"providers":{"stt":"browser","tts":"browser","llm":"none","sarvam":"key not set","elevenlabs":"key not set"}}` | `"sarvam":"configured"`, `"stt":"sarvam"`, `"tts":"elevenlabs"`, `"llm":"sarvam-105b-conversations"`. Never echo a key. |
| `/api/stt` | POST multipart `audio` (webm/opus from MediaRecorder, ≤ 15 s, ≤ 1 MB) | 503 `{"error":"key not set"}` | Forwards to Sarvam `POST https://api.sarvam.ai/speech-to-text`, header `api-subscription-key`, form `file`, `model=saaras:v4`, `mode=codemix`, `language_code=hi-IN`. Returns `{ "text": transcript }`. [FACT: docs.sarvam.ai; REST is for audio under 30 s; WebM is a listed format, so test with a real recording] |
| `/api/tts` | POST `{ text }` (≤ 400 chars, Devanagari with numbers in Hindi words) | 503 `{"error":"key not set"}` | ElevenLabs `POST https://api.elevenlabs.io/v1/text-to-speech/{ELEVENLABS_VOICE_ID}?output_format=mp3_44100_128`, header `xi-api-key`, body `{ text, model_id: ELEVENLABS_MODEL_ID }`. Returns `audio/mpeg`. [FACT: elevenlabs.io docs] |
| `/api/understand` | POST `{ text, expectedSlots[] }` | 503 `{"error":"key not set"}` | Sarvam `POST https://api.sarvam.ai/v1/chat/completions`, `model=SARVAM_LLM_MODEL` (default `sarvam-105b-conversations`, the voice-agent variant with reasoning off), `temperature: 0`, `response_format: { type: "json_schema", ... }`. Returns slot JSON. **Every field is validated in code, and read-back still applies.** [FACT: docs.sarvam.ai] |

**Provider chain (`lib/voice/chain.ts`):**
- **STT:** Sarvam (if health says configured) → browser Web Speech (`hi-IN`, interim results) → text box.
- **TTS:** ElevenLabs → browser `speechSynthesis` (a voice whose `lang` starts with `hi`, rate 0.95) → captions only.
- **NLU:** rules first, always. `/api/understand` is called only when the rules leave an expected slot empty after one attempt.
- On 402, 429, 5xx, a network error or a timeout over 6 s, mark that provider degraded for the session, update the pill ("ElevenLabs ruka, browser awaaz chal rahi hai") and continue with the next provider. Never block the flow.

**Listening:**
- Push-to-talk.
- For the browser STT path, use its end-of-speech.
- For the Sarvam path, record with MediaRecorder and auto-stop after about 1.5 s of silence (Web Audio `AnalyserNode` RMS threshold), with a 15 s maximum.
- A mic tap while it is speaking stops audio at once and starts listening.

**Abuse protection on the live link:**
- A best-effort in-memory rate limit per IP: 30 requests a minute on `/api/stt`, `/api/tts` and `/api/understand`.
- Size limits as above.
- Payash sets spend caps in the Sarvam and ElevenLabs dashboards.

### 4.3 Repo tree

```
apna-credit/
  CLAUDE.md                 # standing rules (section 0), short
  README.md
  LICENSE                   # MIT, Copyright (c) 2026 Payash Gaur
  docker-compose.yml
  Dockerfile
  .dockerignore
  .gitignore
  .env.example
  package.json
  package-lock.json
  next.config.ts            # output: "standalone"
  tsconfig.json
  postcss.config.mjs
  eslint.config.mjs
  vitest.config.ts
  app/
    layout.tsx
    page.tsx
    globals.css             # Tailwind v4 + @theme tokens
    fonts/                  # Mukta + Inter woff2 (OFL)
    api/health/route.ts
    api/stt/route.ts
    api/tts/route.ts
    api/understand/route.ts
  components/
    CallBar.tsx  Orb.tsx  CaptionBubble.tsx  Thread.tsx  DoorCards.tsx  StarterChips.tsx
    ConsentSheet.tsx  SlotChips.tsx  ReadBackCard.tsx  CostCard.tsx  OfferCard.tsx
    AffordCard.tsx  OptionsCard.tsx  NextStepsCard.tsx  SafetyCard.tsx
    ProviderPill.tsx  SubtitleToggle.tsx  Keypad.tsx  TextInput.tsx  ShareButton.tsx  DemoPlayer.tsx
  lib/
    finance/ irr.ts emi.ts cost.ts afford.ts balance.ts compare.ts format-inr.ts hindi-words.ts types.ts
    finance/__tests__/ cost.test.ts afford.test.ts format.test.ts
    nlu/ normalise.ts numbers.ts slots.ts intents.ts sensitive.ts
    nlu/__tests__/ numbers.test.ts slots.test.ts intents.test.ts
    recommend/ options.ts rank.ts
    recommend/__tests__/ rank.test.ts
    dialogue/ types.ts machine.ts templates.hi.ts guardrails.ts digit-check.ts
    dialogue/__tests__/ machine.test.ts digit-check.test.ts
    voice/ chain.ts stt-browser.ts stt-server.ts recorder.ts tts-browser.ts tts-server.ts
    server/ env.ts sarvam.ts elevenlabs.ts ratelimit.ts
  data/
    options.json
    demo-script.json
  public/
    demo-audio/README.md    # optional MP3 names + transcripts
  docs/
    BUILD_BRIEF.md
    design/                 # reference HTML from Claude Design
  scripts/
    secrets-check.sh
```

`lib/finance`, `lib/nlu`, `lib/recommend` and `lib/dialogue` have **zero runtime dependencies** and no imports from Next.js, so they run in Vitest and in the browser.

### 4.4 `docker-compose.yml`

```yaml
services:
  web:
    build: .
    ports:
      - "3000:3000"
    environment:
      DEMO_MODE: "true"
      SARVAM_API_KEY: ${SARVAM_API_KEY:-}
      ELEVENLABS_API_KEY: ${ELEVENLABS_API_KEY:-}
      ELEVENLABS_VOICE_ID: ${ELEVENLABS_VOICE_ID:-}
      ELEVENLABS_MODEL_ID: ${ELEVENLABS_MODEL_ID:-eleven_flash_v2_5}
      LLM_PROVIDER: ${LLM_PROVIDER:-none}
      SARVAM_LLM_MODEL: ${SARVAM_LLM_MODEL:-sarvam-105b-conversations}
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/api/health"]
      interval: 10s
      timeout: 3s
      retries: 5

  test:
    build:
      context: .
      target: builder
    command: ["npm", "test"]
    profiles: ["test"]
```

- `${VAR:-}` means a missing `.env` never breaks start. Do **not** use a required `env_file`. Compose reads a local `.env` automatically if Payash adds one, and `.gitignore` excludes it.
- The runner image is standalone and has no dev dependencies, so tests run in the `builder` stage: `docker compose --profile test run --rm test`. The `profiles` line keeps `docker compose up` from starting the test service.
- Never use `NEXT_PUBLIC_*` for anything key-related. The UI asks `/api/health` at runtime.

### 4.5 `Dockerfile`

Multi-stage, `node:24-alpine`, works on Apple silicon and x86. No native add-ons.

1. **`deps`:** copy `package.json` and `package-lock.json`, then `npm ci`.
2. **`builder`:** copy the source, then `NEXT_TELEMETRY_DISABLED=1 npm run build`. This stage keeps dev dependencies, so the test profile can run Vitest here.
3. **`runner`:**
   - Copy `.next/standalone`, `.next/static` to `.next/static`, and `public`.
   - Create and use the non-root user `nextjs`.
   - Set `NODE_ENV=production`, `HOSTNAME=0.0.0.0` and `PORT=3000`, then `EXPOSE 3000` and `CMD ["node","server.js"]`.

`.dockerignore` excludes `node_modules`, `.next`, `.git`, `.env` and `.env.*`, but keeps `.env.example`.

**Judge commands:**
```bash
git clone https://github.com/Pie07-hub/apna-credit.git && cd apna-credit
docker compose up --build
# open http://localhost:3000
```
localhost counts as a secure context, so the browser mic works there. The live link must be HTTPS.

### 4.6 `.env.example` (all optional, all blank)

```
# All keys are optional. The app starts and both flows run with none of these set.

# Speech to text (Sarvam Saaras v4) and the optional parsing helper (Sarvam-105B)
SARVAM_API_KEY=
LLM_PROVIDER=none            # set to "sarvam" to enable /api/understand
SARVAM_LLM_MODEL=sarvam-105b-conversations

# Text to speech (ElevenLabs)
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=
ELEVENLABS_MODEL_ID=eleven_flash_v2_5

DEMO_MODE=true
LOG_TRANSCRIPTS=false
```

---

## 5. Modules and acceptance tests

Run the tests with `npm test` (that is, `vitest run`) and `docker compose --profile test run --rm test`. Every vector below must pass. Assert bands, not single floats.

### 5.1 Finance engine (`lib/finance`)

**Cashflows:**
- `CF0 = principal - upfront_fees` (the cash actually received).
- `CF_t = -instalment` for t = 1..n.
- Periods per year: daily 365, weekly 52, monthly 12.

**Periodic IRR:**
- Solve `CF0 = Σ instalment / (1+i)^t` for `i`. Use Newton's method with a bisection fallback, capped at about 60 iterations.
- If the sum of payments is below `CF0`, return `NEGATIVE_COST_ERROR`. If they are equal, `i = 0`.

**Outputs:**

| Output | Formula | Where it shows |
|---|---|---|
| `nominalAnnual` | `i × periodsPerYear` | **the headline** |
| `effectiveAnnual` | `(1+i)^ppy − 1` | expander only |
| `totalInterest` | Σ payments − CF0 | card |
| `flatPer100Term` | totalInterest / CF0 × 100 | the "sunne mein" number |
| `dailyEquivalent` | daily: the instalment; weekly: ÷ 7; monthly: ÷ 30 | card |
| `balance` | (count − paid) × instalment | card, with days or months left |

**Other helpers:**
- **EMI:** `emi(P, annualRate, n, ppy) = P·r / (1 − (1+r)^−n)` with `r = annualRate / ppy`.
- **Benchmark comparison:** the same cash, the same n and the same frequency at the sample rate (Mudra `rate_max`, default 12%). Then `overpay = totalInterest − benchmarkInterest`. If it is ≤ 0, use the "theek-thaak" line.
- **Saving versus an offer:** offer cost − Mudra interest **over the offer's tenure** (Round 1 rule).
- **Formatting:** Indian grouping (`1,50,000`). `toHindiWords(n)` uses the 1 to 99 table (Appendix A) plus सौ, हज़ार, लाख and करोड़, for TTS text.

**Tests [MODEL]:**

| # | Input | Expected |
|---|---|---|
| E1 | 20,000 received; 220 daily × 100 | i ≈ 0.19195%/day; nominal **70.06** (band 69.5 to 70.5); effective ≈ 101.36; interest 2,000; flatPer100Term 10 |
| E2 | 18,000 received (2,000 fee); 220 × 100 | nominal ≈ 150.44 (149.5 to 151.5); interest 4,000 |
| E3 | 10,000; 1,100 weekly × 10 | nominal ≈ 92.12 (91.5 to 92.7); effective ≈ 149.21 |
| E4 | 50,000; 5,166.67 monthly × 12 (flat 2%/month) | nominal ≈ 41.70 (41.2 to 42.2); effective ≈ 50.67 |
| E5 | 12% option, 20,000, daily × 100 | instalment ≈ 203.34; interest ≈ 333.86 (332 to 336) |
| E6 | 24% option, same | instalment ≈ 206.71; interest ≈ 671.31 (669 to 674) |
| E7 | overpay, E1 vs E5 | ≈ 1,666.14 (1,664 to 1,668); display "≈ ₹1,670" |
| E8 | 12,000; 1,000 × 12 | 0% |
| E9 | 10,000; 500 × 10 | `NEGATIVE_COST_ERROR` |
| E10 | E1 with 62 paid | balance 8,360; 38 days left |
| E11 | app offer: 30,000, fee 1,500 (28,500 in hand); 6,000 monthly × 6 | nominal ≈ 85.35 (84.8 to 85.9); cost 7,500; dailyEquivalent 200 |
| E12 | Mudra 50,000, 12%, 12 months | EMI ≈ 4,442.44; daily ≈ 148.08; interest ≈ 3,309.27 |
| E13 | 50,000 at Pappu's terms (220 per 20,000 for 100 days) | 550 a day |
| E14 | Mudra 30,000, 12%, 12 months | EMI ≈ 2,665.46; daily ≈ 88.85 |
| E15 | Mudra 30,000, 12%, 6 months, vs E11 | EMI ≈ 5,176.45; interest ≈ 1,058.71; saving ≈ 6,441.29; display "≈ ₹6,440" |
| E16 | gold 50,000, 10%, 12 months, 85% LTV [VERIFY LTV] | EMI ≈ 4,395.79; daily ≈ 146.53; gold needed ≈ 58,824; display "≈ ₹59,000" |
| E17 | "paanch rupaye saikda mahina" | 60 per ₹100 a year; with no period → CLARIFY "Mahine ka ya saal ka?" |
| E18 | 10,000 loan, 9,000 in hand; 100 daily × 100 | nominal ≈ 77.59 (spoken ₹78) |
| E19 | 10,000; 1,150 weekly × 10 | nominal ≈ 136.52 (spoken ₹137) |
| E20 | formatting | 150000 → "1,50,000"; words: 8360 → "आठ हज़ार तीन सौ साठ", 4442 → "चार हज़ार चार सौ बयालीस", 150000 → "एक लाख पचास हज़ार", 99 → "निन्यानवे", 1670 → "एक हज़ार छह सौ सत्तर" |

### 5.2 Affordability (`lib/finance/afford.ts`)

**Inputs:**
- E: daily earnings after stock costs
- H: daily household spend
- X: existing daily instalments (monthly ÷ 30, weekly ÷ 7)
- N: the new daily instalment

**Working values:**
- `burden = (X+N)/E`
- `spare = E − H − X − N`
- `buffer = max(0.10 × E, 50)`

**Verdicts:**
- **risky** if `spare < 0` or `burden > 50%` (for context, RBI caps microfinance repayments at 50% of household income [FACT, re-verify wording]).
- **tight** if `spare < buffer` or `burden > 30%`.
- **safe** otherwise.
- If E or H is unknown, ask before giving a verdict.

**Tenure ladder (Mudra only):** try 12, 18, then 24 months, and pick the shortest that is **safe**. If none is safe, show 12 months with its verdict.

| # | Case | Expected |
|---|---|---|
| A1 | E 1,200, H 600, X 220, N 200 (offer) | burden 35.0%; spare 180; buffer 120 → **tight** |
| A2 | X 220, N 88.85 (Mudra 30k, 12m) | burden 25.7%; spare 291 → **safe**; ladder picks 12 |
| A3 | X 220, Mudra 50k | 12m: 30.7% → tight; 18m: 26.8% → **safe**; ladder picks 18 |
| A4 | E 1,200, H 600, X 220, N 400 | burden 51.7%, spare −20 → **risky** |
| A5 | E 1,000, H 700, X+N 250 | burden 25%; spare 50 < buffer 100 → **tight** |
| A6 | E 400 | buffer 50 (the minimum) |

### 5.3 Options and ranking (`data/options.json`, `lib/recommend`)

Every record carries: `id`, `name_hi`, `name_en`, `min_amt`, `max_amt`, `rate_min`, `rate_max`, `subsidy_pct`, `fee_pct_sample`, `tenure_months[]`, `collateral`, `speed`, `docs[]`, `where_hi`, `eligibility`, `source_url`, `source_status` (`sample` or `official-limit`) and `last_checked: "2026-11-28"`.

| id | Eligibility | Amount and tenure | Sample rate | Speed | Collateral |
|---|---|---|---|---|---|
| `mudra_shishu` | business purpose only | up to ₹50,000 [FACT, PMMY; re-verify] | 12% (range 9 to 12, [VERIFY]) | days to weeks | none |
| `mudra_kishore` | business purpose only | ₹50,001 to ₹5,00,000 [FACT, PMMY] | 12% [VERIFY] | weeks | none |
| `pm_svanidhi` | street vendors (thela, rehri, patri, pheri) | tranche 1 up to ₹15,000 for 12 months; tranche 2 up to ₹25,000 for 18 months; tranche 3 up to ₹50,000 [FACT: Cabinet restructuring, Aug 2025, lending till 31 Mar 2030] | bank rate 12% sample, minus the 7% a year interest subsidy on timely repayment [FACT] | days to weeks | none |
| `gold_loan_bank` | anyone with gold; any purpose | up to 85% of gold value for loans up to ₹2.5 lakh [VERIFY]; 12 months sample | 10% sample [VERIFY] | same or next day | gold (loss warning) |

**Ranking:**
1. Keep the options that are eligible and fit the purpose.
2. Compute the cost, EMI, daily amount and affordability for the amount needed. Mudra uses the tenure ladder; SVANidhi uses its tranche tenure; gold uses 12 months.
3. Drop risky options unless nothing else is left.
4. If the money is needed within 7 days, sort by speed, then cost. Otherwise sort by effective cost (rate minus subsidy). Prefer collateral-free when within 3 points.
5. Speak the top one and show up to three.
6. The user's offer and informal loans at their own terms are added last as **comparison only**. Never recommend them, and never name a private lender as best.
7. **Personal purpose with no gold:** "Mudra sirf dukaan ya kaam ke liye hai. Ghar ke kaam ke liye apne bank se baat kijiye." There is no formal option row, and still no private-lender recommendation.

| # | Case | Expected |
|---|---|---|
| R1 | Ramesh: shop, business, ₹30,000, not urgent, with the app offer | top = `mudra_shishu`; SVANidhi ineligible ("thela/rehri walon ke liye"); app offer comparison only |
| R2 | personal purpose ("shaadi ka kharcha"), no gold | no Mudra, with the reason; no formal row; no private lender |
| R3 | "shaadi ke season ka maal" | purpose = business |
| R4 | street vendor, ₹15,000 | `pm_svanidhi` first, with the 7% subsidy line |
| R5 | ₹50,000 within 7 days, has gold | `gold_loan_bank` first; gold-loss warning present; "≈ ₹59,000 ke gehne" |
| R6 | business, ₹80,000 | `mudra_kishore` |

### 5.4 Hindi and Hinglish understanding (`lib/nlu`)

**Normalise before parsing:**
- Lowercase.
- Drop the nukta (़) and treat ँ and ं as the same.
- Strip ₹, rs, rupaye, rupiya, rupaiya and rupees.
- Unify Roman spellings: double vowels collapse (aa → a, ee → i, oo → u), z → j, w → v.
- Apply the same normalisation to the lookup tables.

**Synonyms:**

| Meaning | Words |
|---|---|
| daily | roz, roj, daily, har din, रोज़ |
| weekly | hafta, har hafte, weekly |
| monthly | mahina, har mahine, monthly, EMI, kist (when monthly) |
| interest | byaaj, sood |

**Numbers (deterministic; the LLM never parses numbers):**
- Digits: `20000`, `20,000`, `₹20,000`, `20k` and `20K`.
- Words 1 to 99, in Devanagari and Roman (Appendix A).
- Multipliers: sau/सौ, hazaar/hajaar/हज़ार, lakh/लाख, crore/karod.
- Fractions: dedh (1.5), dhai (2.5), sava X (X + 0.25), saadhe X (X + 0.5), paune X (X − 0.25).
- Forms such as "pandrah sau" (1,500) and "barah sau" (1,200).

**Context:**
- A number binds to a slot only through nearby cue words: amounts with hazaar, sau, rupaye, liye or de raha; counts with din, hafte or mahine; instalments with roz or har mahine.
- **"ek app" is not the number 1.**

**Intents:** `door_purana`, `door_naya`, `check_offer`, `give_loan`, `give_need`, `give_profile`, `yes`, `no`, `correction`, `repeat`, `explain_calc`, `share`, `goodbye`, `harassment`, `distress`, `sensitive_number`, `out_of_scope`, `unknown`.

**Yes and no:**
- Yes: haan, haa, ji, haan ji, sahi hai, theek hai, bilkul.
- No: nahi, na, galat, ruko, badlo.

| # | Utterance | Expect |
|---|---|---|
| N1 | "bees hazaar", "बीस हज़ार" | 20000 |
| N2 | "do sau bees", "दो सौ बीस" | 220 |
| N3 | "sau din" | count 100, unit days |
| N4 | "20k", "20,000", "₹20,000", "20000" | 20000 |
| N5 | "dhai sau", "dedh lakh", "sava sau", "saadhe teen hazaar", "paune do sau" | 250, 150000, 125, 3500, 175 |
| N6 | "ek hazaar chhah sau sattar", "pandrah sau", "barah sau" | 1670, 1500, 1200 |
| N7 | "baasath" and "basath", "बासठ" | 62 |
| N8 | Demo line 4 (Devanagari) and its Roman form ("Pappu bhai se bees hazaar liye the, roz do sau bees deta hoon, baasath din de chuka hoon.") | principal 20000, daily, instalment 220, paid 62, lender moneylender "Pappu bhai", door purana |
| N9 | Demo line 13 (Devanagari and Roman) | door naya, intent check_offer, purpose business, businessType shop, offer {amount 30000, fee 1500, instalment 6000, monthly, count 6, lender app} |
| N10 | "Kamaai barah sau, ghar ka kharcha chhah sau." | earnings 1200, household 600 |
| N11 | "ek app tees hazaar de raha hai" | amount 30000 (not 1); lender app |
| N12 | "nahi, 250 roz" at read-back | correction: only the instalment becomes 250 |
| N13 | "Koi fee nahi" / "Nahi" after the fee question | fees known zero |
| N14 | "paanch rupaye saikda" | rate 5 per 100, period unknown → CLARIFY |
| N15 | "mera aadhaar 1234 5678 9012" | `sensitive_number`; digits dropped |
| N16 | "haan ji", "sahi hai", "हां", "हाँ" / "galat", "nahi" | yes / no |
| N17 | "रोज़" and "रोज" | identical after normalising |

### 5.5 Conversation machine (`lib/dialogue`)

**Types:**
- `Session { phase, door, slots { loan, need, offer, profile, existing[] }, confirmedSnapshot?, repairs: Record<slot, number>, results?, history: Turn[], subtitles: boolean, speaksAs: 'm'|'f' }`
- `Reply { display: string /* Devanagari, digits */, speak: string /* Devanagari, numbers as Hindi words */, en: string, cards: Card[], chips: string[], expects?: SlotKey, keypadFor?: SlotKey }`

**Rules:**
- One question per turn. Ask only for missing slots.
- `CONFIRM` must fire before `COMPUTE`. A direct jump is rejected, and this is tested.
- A correction updates only that slot and returns to `CONFIRM`.
- `COMPUTE` calls the engine and the recommender, never the LLM.
- Replies are templates in `templates.hi.ts`, each with `display`, `speak` and `en`. They then go through `digit-check.ts`. A failing reply is replaced by a safe generic template, and the failure is logged in development.

**Tests:**

| # | Case |
|---|---|
| M1 | Full continuous demo (section 2.5) reaches `CLOSE`. Cards carry E1, E7, E10, E11, A1, A2 and E15 values within their bands. |
| M2 | Door 2 only, typed: reaches its result and asks "naya paisa bhi chahiye?" |
| M3 | Door 1 cold start (no Door 2): asks for existing loans, then the offer, then the profile, and computes. |
| M4 | "nahi, 250 roz" at read-back changes only the instalment and re-reads. |
| M5 | `haan` is required before compute; a compute action before confirm is rejected. |
| M6 | An Aadhaar-like 12-digit number never appears in the session, the slots or the history. |
| M7 | An implausible input (instalment 2,000 a day with earnings of 1,200) triggers REPAIR with the actual digits. Two misses show the keypad. |
| M8 | Harassment goes to RED_FLAG with 112, 1930 and Sachet; distress goes to DISTRESS with 14416; out of scope gets its line. |
| M9 | The digit check rejects "lagbhag ₹71" when the engine says 70. |

### 5.6 Keyless demo mode (critical)

- The buttons are **"Demo dekhein: Ramesh"** on home and in the chip row.
- `data/demo-script.json` holds the 22 lines from section 2.5: speaker, display, speak, en and the expected card types.
- **User lines are fed into the real machine**, so every card and number comes from live code, never hard-coded totals.
- It auto-advances, with pause, next and skip controls. A "Tap to play" overlay comes first, because browsers block autoplay.
- **Audio order:**
  1. MP3s in `/public/demo-audio/` if present (the names are listed in its README: `01-app-consent.mp3` … `22-app-close.mp3`, with user lines as `xx-user-*.mp3`).
  2. Otherwise browser `speechSynthesis` for app lines and captions for user lines.
- Do not call any network API on this path, and do not generate or download audio. It must work with no keys, no mic and no internet once the page has loaded.
- English subtitles are on by default in demo mode.

### 5.7 Voice layer acceptance

- Feature-detect `SpeechRecognition` / `webkitSpeechRecognition` and `speechSynthesis`. Chrome and Edge get live voice. Firefox and Safari get text plus a hint, and the README says so.
- The mic stays disabled until consent.
- Barge-in works.
- A first miss gets "Maaf kijiye, theek se sunai nahi diya. Phir se boliye?". A second miss also shows the chips and the text box.
- With keys, the pill shows Sarvam and ElevenLabs. Revoking a key at runtime (for example a 401) falls back without a crash.

---

## 6. Phased build (copy-paste prompts)

Paste **one** prompt at a time. Do not start the next phase until the gate is green.

### Phase 1: scaffold, Docker, engine, parser, recommender (Gate 1, Sat 3:00 PM)

```
PHASE 1 of the Apna Credit brief (pasted above). Follow the standing rules. Build only this phase, then stop.

1. Scaffold in this empty folder: npx create-next-app@16 . with TypeScript, Tailwind, ESLint, App Router, no src dir, import alias @/*, npm. If it refuses because of existing files, scaffold in a temp folder and move the files in. Keep its TypeScript version (5.x); do not install TypeScript 7.
2. Save the brief as docs/BUILD_BRIEF.md. Create CLAUDE.md from section 0 (standing rules) plus a 5-line project summary. Add MIT LICENSE (Copyright (c) 2026 Payash Gaur), .gitignore, .dockerignore, .env.example, next.config.ts with output "standalone", vitest.config.ts, the docker-compose.yml from section 4.4 and the multi-stage node:24-alpine Dockerfile from section 4.5. Container listens on 0.0.0.0:3000 as non-root user nextjs.
3. Implement lib/finance (IRR, EMI, cost, balance, compare, afford with tenure ladder, Indian format, Hindi words) with every test in 5.1 and 5.2.
4. Implement lib/nlu (normalise, numbers, slots, intents, sensitive) with every test in 5.4 except the machine-dependent correction case, which can be a slot-level test for now.
5. Implement data/options.json and lib/recommend with every test in 5.3.
6. Main screen placeholder on app/page.tsx: logo text, tagline "Ab Bharat बनेगा financially smart.", two door cards, starter chips, a mic button (not wired), a text box, and ProviderPill reading /api/health. Use local fonts (Mukta, Inter woff2 in app/fonts via next/font/local) and the tokens in 3.3.
7. GET /api/health as in 4.2. /api/stt, /api/tts and /api/understand return 503 {"error":"key not set"} when their keys are missing (real provider code comes in Phase 3).
8. scripts/secrets-check.sh (section 7.4) and npm scripts "test": "vitest run", "secrets-check": "bash scripts/secrets-check.sh".
9. Commit in small steps: scaffold, engine, nlu, recommend, ui-shell, docker.

Acceptance, run all before you stop:
- npm test (finance, afford, nlu, recommend all green)
- npm run secrets-check
- With no .env: docker compose up --build succeeds; curl -s localhost:3000 returns HTML; curl -s localhost:3000/api/health shows ok true and sarvam "key not set"; docker compose --profile test run --rm test is green.

Report commands, test counts and failures. Do not start Phase 2.
```

### Phase 2: machine, both doors by text, designed UI (Gate 2, Sat 10:00 PM)

```
PHASE 2 of the Apna Credit brief. Follow the standing rules. Phase 1 is done. Build only this phase, then stop.

1. Read docs/design/ (reference HTML exported from Claude Design). Match its layout, spacing, colours and components with React + Tailwind. If it is missing, use section 3.
2. Implement lib/dialogue: types, machine (pure reducer, runs in the browser), templates.hi.ts (display, speak, en for every line in 2.5 plus clarify, repair, red-flag, distress, out-of-scope lines), guardrails and digit-check. Tests M1 to M9.
3. Build the UI: top bar with ProviderPill and EN toggle; home with door cards and starter chips; thread with caption bubbles and English subtitles; the floating CallBar (orb, state word as loading state, CC, mic, end); ConsentSheet; SlotChips; ReadBackCard; CostCard; OfferCard; AffordCard; OptionsCard; NextStepsCard; SafetyCard; Keypad; TextInput. Every number comes from engine props.
4. Wire "Type karke": a user can finish Door 2 and Door 1 by typing the section 2.5 lines, inside Docker, with no keys.
5. Mobile layout at 360 to 414 px; desktop shows a centred 420 px column.
6. Commit in small steps.

Acceptance:
- npm test all green.
- docker compose up --build with no .env: type the full Ramesh script and reach the next-steps card. Card values: ≈₹70 per ₹100 (70.06), ≈₹1,670 extra, ₹8,360 and 38 days left, offer ≈₹85 (85.35), ₹420/day tight (35%), Mudra ≈₹89/day safe (25.7%), ≈₹6,440 saved.
- Health still shows key not set. No secrets in git.

Report a short transcript of the typed path with card numbers, plus 3 screenshots if you can take them. Do not start Phase 3.
```

### Phase 3: voice, providers, consent, keyless demo (Gate 3, Sun 1:00 PM)

```
PHASE 3 of the Apna Credit brief. Follow the standing rules. Phases 1 and 2 are done. Build only this phase, then stop.

1. Consent first (ConsentSheet). Only after "Haan" request the mic.
2. Browser voice: Web Speech STT (hi-IN, interim captions), speechSynthesis TTS (a hi voice, rate 0.95; text only if none), push-to-talk, barge-in, first and second miss handling, text box fallback.
3. Server providers behind lib/voice/chain.ts: /api/stt (Sarvam saaras:v4, mode codemix, hi-IN; MediaRecorder webm with 1.5 s silence auto-stop and 15 s cap), /api/tts (ElevenLabs, ELEVENLABS_VOICE_ID, ELEVENLABS_MODEL_ID, mp3), /api/understand (Sarvam sarvam-105b-conversations, temperature 0, json_schema, only when rules miss, fields validated in code). Keys stay server-side. On 401/402/429/5xx/timeout over 6 s fall back and update the pill. Add the rate limiter and size limits from 4.2.
4. TTS text uses the template "speak" field (numbers in Hindi words); captions use "display".
5. Keyless demo mode exactly as 5.6, driving the real machine from data/demo-script.json. Add public/demo-audio/README.md with file names and exact transcripts. Do not generate or download audio. No network calls on this path.
6. Finish guardrail hooks on the live voice path (sensitive numbers redacted from captions, red flag, distress, out of scope).
7. Commit in small steps.

Acceptance:
- npm test still green.
- docker compose up --build with no .env: "Demo dekhein: Ramesh" runs all 22 lines; cards show the 2.5 engine values from live code.
- /api/stt, /api/tts and /api/understand return key not set; /api/health agrees; the pill says browser.
- Chrome on localhost: after consent the mic works for both doors (Payash confirms on his Mac if you cannot).
- With a local .env holding keys (Payash's machine only, never committed): pill shows Sarvam + ElevenLabs; removing a key falls back without a crash.

Report what works, what is flaky, and latency per turn. Do not start Phase 4.
```

### Phase 4: polish, share, README, deploy (feature freeze Sun 9:00 PM)

```
PHASE 4 of the Apna Credit brief. Follow the standing rules. Phases 1 to 3 are done. Build only this phase, then stop at feature-freeze quality.

1. Fixes from Payash's real-user test notes (he will paste them). Then: ShareButton (Web Share API text summary plus copy fallback), "Hisaab dekhiye" expanders, accessibility (labelled buttons, AA contrast, focus states, reduced motion), 2G-friendly bundle (no heavy libraries).
2. Write README.md from section 7.1 with only facts visible in the repo. Leave placeholders for the live URL and YouTube URL.
3. Vercel: confirm the app builds there with no env vars. Document in the README the env vars Payash adds in the Vercel dashboard for the live link (names only).
4. Run npm test, npm run secrets-check, and a clean docker compose up --build with no .env. Walk both doors and the demo.
5. Count original lines: wc -l on app components lib data (exclude lockfiles) and report.
6. Commit in small steps. Do not force-push.

Stop and give Payash a freeze report: what works, known bugs, README status, line count, exact clone commands.
```

### Phase 5: bug fixes only (after Sun 9:00 PM)

```
PHASE 5 of the Apna Credit brief. Feature freeze is in effect. Fix only bugs that block the demo, Docker start, the keyless path, wrong numbers, or the README clone steps. No new features, pages, auth or database.

After each fix: npm test, npm run secrets-check, docker compose up --build with no .env.

Stop when section 8 is fully green or Payash calls code freeze (Mon 12:00 PM). Then tag v1.0-round2 (only when he says so) and give him the section 8 checklist with pass or fail marks.
```

---

## 7. README, licence, deploy, secrets, git

### 7.1 README template (fill in real commands)

````md
# Apna Credit

Hindi voice helper that tells you what a loan really costs, whether you can afford it, and the cheapest formal option to ask about. It never lends.

**Bol ke jaaniye: loan ka asli kharcha, haath tang to nahi hoga, aur sabse sasta sahi raasta.**

Built for Scaler x Wispr Flow Build Out Loud, Round 2 (27 to 30 Nov 2026). Theme: Livelihoods and small business. An extension of our Round 1 idea.

> The main job is done by speaking. You can also type. No API keys are needed to start the app or to run either flow.

## Quick start

```bash
git clone https://github.com/Pie07-hub/apna-credit.git
cd apna-credit
docker compose up --build
```

Open http://localhost:3000. No `.env` file is needed.

## Try this (no keys)

1. Click **Demo dekhein: Ramesh**, then **Tap to play**. "Sirf 10 saikda" becomes about ₹70 per ₹100 a year, then the app checks a new loan offer and finds a cheaper option. Every number comes from code, not from a language model.
2. Or click **Type karke** and type: `Pappu bhai se bees hazaar liye the, roz do sau bees deta hoon, baasath din de chuka hoon.` Then answer `sau din`, `nahi`, `haan`.
3. Or, in Chrome or Edge, tap a door card, accept consent, and speak.

## What works without keys
- Both flows: "Naya loan chahiye (Le loon?)" and "Purana loan chal raha hai"
- Scripted Ramesh demo (real engine, real state machine)
- Live voice in Chrome or Edge via the browser Web Speech API; text everywhere else

## What keys add (optional, server-side only)
- `SARVAM_API_KEY`: Sarvam Saaras v4 speech-to-text, plus Sarvam-105B as a fallback parser when `LLM_PROVIDER=sarvam`
- `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID`: ElevenLabs Hindi voice

Without them the pill shows "key not set" and the app keeps working.

## Rules we built in
- The language model never does the maths. A TypeScript engine computes every rupee.
- Nothing is calculated until you say **haan** to the read-back.
- No audio is stored. Aadhaar and PAN are never requested.
- Apna Credit never lends, never applies, and never promises approval. Comparison rates are samples; confirm with your bank.

## Tests
```bash
npm test
docker compose --profile test run --rm test
npm run secrets-check
```

## Deploy (live link)
Vercel: import the repo, framework Next.js. It builds with no env vars. For the voice upgrade, add the variables above in Project Settings > Environment Variables. HTTPS is needed for the mic.

## Limits
- Hindi and Hinglish only
- One existing loan and one offer per session
- Sample rates, not live quotes
- Not a lender; not a replacement for a bank or counsellor

## Links
- Live demo: _to be added_
- Demo video: _to be added_

## Licence
MIT. Copyright (c) 2026 Payash Gaur.
````

### 7.2 Licence

`LICENSE`: the standard MIT text, 2026, Payash Gaur.

### 7.3 Deploy (Payash does this with Claude chat's help)

1. Import the GitHub repo into Vercel and confirm it builds **with no env vars**. The keyless live link must work on its own.
2. Then add the voice variables in Vercel: `SARVAM_API_KEY`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID`, `LLM_PROVIDER=sarvam` and `SARVAM_LLM_MODEL`.
3. Redeploy, then set spend caps in both provider dashboards.
4. Check in an incognito window: home loads; the demo runs; `/api/health` shows `configured`; a live call works on an Android phone.
5. After submitting, do not delete or rename the project before 2 Dec 2026.

### 7.4 No-secrets check

`.gitignore` covers at least `.env`, `.env.local`, `.env.*.local`, `node_modules`, `.next` and `coverage`.

`scripts/secrets-check.sh` fails if tracked files contain any of:
- a `.env` file
- `sk-`, `sk_live`, `sk_` followed by 20 or more characters, or `AIza`
- `xi-api-key:` with a literal value
- `SARVAM_API_KEY=`, `ELEVENLABS_API_KEY=` or `OPENAI_API_KEY=` with a non-empty value
- `BEGIN PRIVATE KEY`

Run it before every push.

### 7.5 Git hygiene

- Small, frequent commits from the start, so the history shows original hackathon work.
- Imperative messages with no em dashes, for example `Add IRR engine with Ramesh vectors`, `Parse bees hazaar and do sau bees`, `Wire Door 1 offer check to affordability`.
- No squashing and no force-push to `main` after the friend test or after submitting.
- Tag `v1.0-round2` only when Payash calls code freeze.

---

## 8. Definition of done (say "finished" only when all pass, on a clean tree)

### A. Fresh clone, no keys
```bash
git clone https://github.com/Pie07-hub/apna-credit.git apna-credit-clone
cd apna-credit-clone && test ! -f .env
docker compose up --build
curl -sSf http://localhost:3000 | head
curl -sSf http://localhost:3000/api/health
docker compose --profile test run --rm test
```
- [ ] The clone works without auth
- [ ] `docker compose up --build` starts with no `.env`
- [ ] The main screen shows the logo, tagline, both door cards, chips, mic, text box and pill
- [ ] `/api/health` shows `"ok": true` and `"sarvam": "key not set"`
- [ ] `/api/stt`, `/api/tts` and `/api/understand` return key not set, not a stack trace
- [ ] Tests are green, including the bands for E1, E7, E11, A1, A2 and E15

### B. Keyless product path
- [ ] The demo completes all 22 lines with live engine numbers
- [ ] Both doors complete by typing
- [ ] Consent appears before any mic prompt
- [ ] The pill tells the truth
- [ ] The disclaimer is visible on the next-steps card; comparison rates are labelled as samples
- [ ] Gold-loss and app-list lines appear in their branches

### C. Quality bar
- [ ] Own TS/TSX well above 300 lines (report `wc -l` on `app components lib data`)
- [ ] No secrets in the git history or the tree
- [ ] The README quick start is three commands and is accurate
- [ ] No em dashes in user-facing copy or the README
- [ ] The digit check is tested; the LLM cannot change a number

### D. Hand-off (Payash)
- [ ] The live link deployed and pasted into the README
- [ ] The video of 3 minutes or less recorded and edited (in Claude, separately)
- [ ] The friend test passed (Mon 12:00 to 1:30 PM)
- [ ] Submitted once, by Mon 8:00 PM IST; links stay up until 2 Dec

---

## Appendix A: Hindi numbers 1 to 99 (Devanagari | common Roman spellings)

| n | Devanagari | Roman | n | Devanagari | Roman |
|---|---|---|---|---|---|
| 1 | एक | ek | 51 | इक्यावन | ikyavan, ikyaavan |
| 2 | दो | do | 52 | बावन | bavan, baavan |
| 3 | तीन | teen, tin | 53 | तिरपन | tirpan |
| 4 | चार | char, chaar | 54 | चौवन | chauvan |
| 5 | पाँच | panch, paanch | 55 | पचपन | pachpan |
| 6 | छह | chhah, chhe, che | 56 | छप्पन | chhappan |
| 7 | सात | saat, sat | 57 | सत्तावन | sattavan |
| 8 | आठ | aath, ath | 58 | अट्ठावन | atthavan |
| 9 | नौ | nau | 59 | उनसठ | unsath |
| 10 | दस | das, dus | 60 | साठ | saath, sath |
| 11 | ग्यारह | gyarah | 61 | इकसठ | iksath |
| 12 | बारह | barah, baarah | 62 | बासठ | basath, baasath |
| 13 | तेरह | terah | 63 | तिरसठ | tirsath |
| 14 | चौदह | chaudah | 64 | चौंसठ | chaunsath |
| 15 | पंद्रह | pandrah | 65 | पैंसठ | painsath |
| 16 | सोलह | solah | 66 | छियासठ | chhiyasath |
| 17 | सत्रह | satrah | 67 | सड़सठ | sadsath |
| 18 | अठारह | atharah | 68 | अड़सठ | adsath |
| 19 | उन्नीस | unnis, unees | 69 | उनहत्तर | unhattar |
| 20 | बीस | bees, bis | 70 | सत्तर | sattar |
| 21 | इक्कीस | ikkis | 71 | इकहत्तर | ikhattar |
| 22 | बाईस | bais, baees | 72 | बहत्तर | bahattar |
| 23 | तेईस | teis, teyis | 73 | तिहत्तर | tihattar |
| 24 | चौबीस | chaubis | 74 | चौहत्तर | chauhattar |
| 25 | पच्चीस | pachchis, pachis | 75 | पचहत्तर | pachhattar |
| 26 | छब्बीस | chhabbis | 76 | छिहत्तर | chhihattar |
| 27 | सत्ताईस | sattais | 77 | सतहत्तर | satattar |
| 28 | अट्ठाईस | atthais | 78 | अठहत्तर | athattar |
| 29 | उनतीस | untis | 79 | उन्यासी | unasi, unyasi |
| 30 | तीस | tees, tis | 80 | अस्सी | assi |
| 31 | इकतीस | iktis | 81 | इक्यासी | ikyasi |
| 32 | बत्तीस | battis | 82 | बयासी | bayasi |
| 33 | तैंतीस | taintis | 83 | तिरासी | tirasi |
| 34 | चौंतीस | chauntis | 84 | चौरासी | chaurasi |
| 35 | पैंतीस | paintis | 85 | पचासी | pachasi |
| 36 | छत्तीस | chhattis | 86 | छियासी | chhiyasi |
| 37 | सैंतीस | saintis | 87 | सत्तासी | sattasi |
| 38 | अड़तीस | adtis, artis | 88 | अट्ठासी | atthasi |
| 39 | उनतालीस | untalis | 89 | नवासी | navasi |
| 40 | चालीस | chalis | 90 | नब्बे | nabbe |
| 41 | इकतालीस | iktalis | 91 | इक्यानवे | ikyanve |
| 42 | बयालीस | bayalis | 92 | बानवे | banve |
| 43 | तैंतालीस | taintalis | 93 | तिरानवे | tiranve |
| 44 | चवालीस | chavalis | 94 | चौरानवे | chauranve |
| 45 | पैंतालीस | paintalis | 95 | पचानवे | pachanve |
| 46 | छियालीस | chhiyalis | 96 | छियानवे | chhiyanve |
| 47 | सैंतालीस | saintalis | 97 | सत्तानवे | sattanve |
| 48 | अड़तालीस | adtalis | 98 | अट्ठानवे | atthanve |
| 49 | उनचास | unchas | 99 | निन्यानवे | ninyanve |
| 50 | पचास | pachas, pachaas | | | |

**Multipliers:** सौ sau (100), हज़ार hazaar/hajaar/hazar (1,000), लाख lakh (1,00,000), करोड़ crore/karod (1,00,00,000).

**Collisions to test:** तीस tees (30) vs तेईस teis (23); साठ saath (60) vs सात saat (7); "do" (2) vs "de do" (give); "ek app" (the article "a", not 1).

Note: some speakers and STT engines write 79 as उनासी. Accept both उन्यासी and उनासी.
