# Phase 4: fixes from Payash's test calls, then freeze for submission

Payash made two test calls on Sun 29 Nov evening. The ElevenLabs plan is renewed and the repo is public. Part A fixes what he found. Part B freezes the build for submission (deadline Mon 30 Nov).

Work in small commits. Keep tests, `tsc --noEmit` and lint green after every commit. Push to `origin/main` when each part is done, and never force push.

## Ground rules (unchanged)

- Never open, print or copy `.env` or `.env.local`. Check keys only through `/api/health`, which reports booleans.
- Keys stay server-side. The app must build and run with no keys at all (browser speech fallback).
- No audio stored. Transcripts stay off by default. Never ask for Aadhaar, PAN, OTP, card or account numbers.
- Never invent rates. Every rate is a sample value in a data file with a source URL and `last_checked`, and the UI keeps "सैंपल रेट, बैंक से पक्का करें".
- `lib/dialogue` stays a pure reducer. Every behaviour change gets a test.
- Sakshi's Hindi is natural spoken Hindi with feminine forms (समझ गई, बता रही हूँ). Short lines: at most two sentences plus the question, except the verdict.
- Keep the opening and greeting exactly as they are. Payash is happy with them.
- Demo mode (`data/demo-script.json`) must still play end to end. Update it wherever a line changes.

---

## Part A: conversation fixes

### A1. Speaking pace: slightly slower, never sluggish

Observed: Sakshi speaks a bit faster than a normal person. Fix it gently. Too slow will sound lethargic.

1. Use ElevenLabs `voice_settings.speed` (range 0.7 to 1.2, default 1.0). Add env `ELEVENLABS_SPEED`, default `0.94`, and clamp it in code to 0.88–1.0.
2. Don't send a partial `voice_settings`, because that can reset the voice's other stored settings. Fetch the voice's stored settings once (`GET /v1/voices/{voice_id}/settings`), cache them in memory and send them merged with `speed`. If the fetch fails, send `speed` alone and log it once in development.
3. Add breathing room without slowing the words further. If replies are spoken sentence by sentence, insert a gap of about 200 ms between sentences. Never add a gap before the first sentence, so first-audio latency doesn't change. Make sure the templates use `।` and commas, so the model pauses naturally.
4. Browser speech fallback: set `utterance.rate = 0.95`.
5. Add `ELEVENLABS_SPEED=0.94` to `.env.example` with a comment: "0.92 = a little slower, 0.97 = a little faster. Keep it between 0.9 and 1.0."

Acceptance: `toFirstAudioMs` for the greeting stays within about 100 ms of the current value.

### A2. Polite acknowledgement before the first question

Observed: he said "मुझे एक पुराने loan के बारे में बात करनी है" and Sakshi went straight to "कितने पैसे लिए थे?". The question was right but felt abrupt for a real customer.

When the user picks a path (by voice or chip), Sakshi does four things in order: acknowledge, say in one line what she'll do, invite a full sentence, then ask the first question.

- Old loan: "जी हाँ, ज़रूर। पुराने loan का असली खर्च मिलकर निकालते हैं। आप चाहें तो पूरा एक साथ बता दीजिए, किससे कितना लिया और किस्त कितनी है। पहले बताइए, कितने पैसे लिए थे?"
- New loan: "जी, ज़रूर। आपके लिए सबसे सस्ता और सुरक्षित रास्ता ढूँढते हैं। बताइए, कितने पैसे चाहिए, और किस काम के लिए?"
- Schemes: "जी हाँ। सरकारी योजनाओं में अक्सर सबसे सस्ता loan मिलता है। बताइए, आप क्या काम करते हैं?" (or the current first scheme question, prefixed the same way)

If the opening sentence already contains numbers ("पप्पू भाई से 20 हज़ार लिए..."), skip the invitation and acknowledge the numbers instead.

Between answers, vary the short acknowledgements: "जी", "अच्छा", "समझ गई", "ठीक है". Never use the same one twice in a row, and don't add one to every turn. Pick them deterministically from the turn index, so tests stay stable.

### A3. Read-back: say that the numbers are on screen and how to confirm

Observed: when the confirmation numbers appear, it's confusing. The user doesn't realise they should check the screen and press a button.

1. Keep the spoken summary, because some users can't read well. Then point to the screen. Example: "तो आपने ₹20,000 लिए, रोज़ ₹220, 100 दिन के लिए, कोई फ़ीस नहीं। आपने जो बताया, उसके हिसाब से यही जानकारी screen पर लिखी है। एक बार देख लीजिए। सही है तो 'हाँ, सही है' दबाइए या बोल दीजिए, कुछ बदलना हो तो 'बदलो' बोलिए।"
2. On the read-back card, add the heading "आपकी बताई जानकारी" and the hint "सही है? नीचे बटन दबाइए या बोलिए।". Pulse the card border once (skip this under reduced motion). Make both confirm chips at least 48 px tall, with "हाँ, सही है" filled as the primary action.
3. From the second read-back in the same call, drop the screen-instruction sentence, because the user has learned it by then.

### A4. Ending: offer more help, don't jump into a new loan

Observed: at the end Sakshi abruptly asked "कितने पैसे चाहिए, और किस काम के लिए?".

1. Find the real cause first and write a failing test for it. The likely cause: the bridge question "क्या नया पैसा भी चाहिए?" treats an unclear reply ("ठीक है", "हाँ जी", "अच्छा") as yes.
2. After the verdict and coaching, replace the bridge with an open offer: "बताइए, मैं आपकी और क्या मदद कर सकती हूँ? नया loan, मुद्रा जैसी सरकारी योजनाएँ, या bank loan, किसी के बारे में भी पूछ सकते हैं।" Chips: "नया लोन चाहिए", "सरकारी योजनाएँ", "बस, धन्यवाद".
3. Go into the new-loan questions only when the user clearly asks for a new loan. A bare "हाँ / ठीक है / अच्छा" at this point gets "जी, किस बारे में जानना है?" with the same chips.
4. "बस / धन्यवाद / नहीं / इतना ही" gets a warm goodbye, then the call ends without reopening the mic: "धन्यवाद! अगली बार loan लेने से पहले एक बार पूछ लीजिएगा। अपना ख़्याल रखिए।"
5. Sakshi never ends on a question unless she is waiting for an answer.

### A5. Stronger analysis: a short, adaptive set of questions

Payash wants Sakshi to understand the person before recommending anything: past loans, income, expenses, credit score, and assets that unlock a cheaper secured loan. This has to be a middle ground that doesn't overwhelm.

The new-loan path already asks earnings, household spend, running loans and gold (`lib/dialogue`, `lib/finance/afford.ts`, `lib/recommend`, `data/options.json`). Extend those; don't duplicate them.

**The questions**

Before the profile block, Sakshi says: "सही सलाह के लिए 4-5 छोटे सवाल पूछूँगी। किसी का जवाब नहीं देना हो तो 'छोड़िए' बोल दीजिए।" Every profile question has a "छोड़िए / पता नहीं" chip and accepts a spoken skip.

Ask only what changes the answer, and skip anything already known:

1. Running loans (existing ask): which loan, and the instalment.
2. Earnings and household spend (existing combined ask). Accept daily or monthly answers and convert.
3. Assets, as one multi-choice question that replaces the gold-only one: "क्या आपके पास इनमें से कुछ है: सोना या गहने, बैंक में FD, या अपनी ज़मीन-मकान?" Chips: सोना, FD, ज़मीन/मकान, कुछ नहीं.
   - For gold or FD, ask one optional follow-up: "लगभग कितने का होगा?" A rough value is fine.
4. Credit history: "पहले कभी bank, NBFC या सरकारी योजना से loan लिया है?" Chips: "हाँ, समय पर चुकाया", "हाँ, देर हुई थी", "कभी नहीं". If a running loan is from a bank or NBFC, ask only the on-time part.
5. Credit score, only if they have borrowed formally: "अपना CIBIL score पता है?" Chips: "750 से ऊपर", "650 से 750", "650 से कम", "पता नहीं". Never ask for PAN or the exact number. Skip this if a secured option fully covers the need.

Limits:
- At most 5 profile questions per call.
- A new-loan call should reach a recommendation within about 3 minutes of talk.
- Answers live in session memory only. Never log the values.

**The recommendation (pure functions, fully unit-tested)**

Affordability: spare money per day = earnings − household spend − running instalments (as a daily equivalent). Reuse the existing rule in `afford.ts`. Say the check in rupees: "नई किस्त ₹X रोज़ होगी, आपकी बचत से आराम से निकल जाएगी" or "...थोड़ी मुश्किल होगी".

Rank the options, cheapest safe option first. Each one shows its yearly cost (IRR engine), the instalment and a one-line reason:

1. **FD → loan or overdraft against the FD.** Up to about 90% of the FD, at roughly 1–2% above the FD rate. Add `fd_loan_bank` to `data/options.json` as a sample value with its source.
2. **Gold → bank gold loan.** Up to 85% of the gold's value for loans up to ₹2.5 lakh, 80% from ₹2.5 to ₹5 lakh, and 75% above that (RBI gold and silver lending directions, 2025). Say the risk plainly: the gold can be auctioned if the loan isn't repaid.
3. **Matching government schemes** from `data/schemes.json` and `data/options.json`, such as Mudra Shishu or Kishore, SVANidhi for vendors and PMEGP for a new unit. These need no collateral.
4. **Bank or NBFC unsecured loan.** Realistic with a good repayment history or score.
5. **Informal or app loans.** Shown only as "avoid", with their real yearly cost.

How credit history changes the advice (in wording only, with no invented cutoffs):
- Never borrowed: start small with Mudra Shishu or SVANidhi to build a history.
- Repaid late: put the secured options first.
- Score 750 or above: a bank unsecured loan is realistic.

Property: mention a loan against property only if the need is above ₹5 lakh. Otherwise say it isn't needed.

Old-loan path: after the verdict, and before suggesting a cheaper switch, ask only the assets question (one question). Then show the cheapest refinance option (FD, gold or Mudra) and what it saves, in rupees.

**Time box.** If this isn't green within 2 hours, ship the light version instead: the assets question, the credit-history question and secured-first ranking. List what was deferred in the freeze report.

**Sources** (put these in the data file):
- RBI (Lending Against Gold and Silver Collateral) Directions, 2025: https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12859
- SBI loan against FD (1% above the deposit rate, up to 90%): https://sbi.co.in/web/yono/loan-against-fixed-deposit

### A6. Development-only "Copy transcript" button

Test calls currently can't be reviewed afterwards, because nothing is stored. In development builds only, add a "Copy transcript" button to the बातचीत view. It copies the redacted transcript plus per-turn timings (provider, ms) to the clipboard. Nothing is written to disk or the server, and the button doesn't exist in production builds.

### A7. Replay tests for every observation

- "मुझे एक पुराने loan के बारे में बात करनी है" → acknowledgement + invitation + the principal question.
- The first read-back contains the screen instruction; the second in the same call doesn't.
- After the verdict, "ठीक है" → "जी, किस बारे में जानना है?", not the amount question. "बस, धन्यवाद" → goodbye, and the call ends.
- A user with gold and an FD who needs ₹50,000 → the FD loan ranks first, then gold.
- A vendor who has never borrowed → the SVANidhi or Mudra Shishu route.
- The question cap holds, and skipping works for every profile question.
- `ELEVENLABS_SPEED` is clamped, merged settings are sent, and the fallback rate is 0.95.
- Demo mode plays end to end.

---

## Part B: freeze for submission

### B1. README (replace the create-next-app text)

- One paragraph on what Apna Credit is, with the line "Apna Credit never lends money."
- A 60-second quick start: `git clone`, `docker compose up --build`, open http://localhost:3000. Explain that it works with no keys (browser speech) and that keys switch on Sarvam and ElevenLabs.
- An env vars table: name, required?, default, what it does. Use placeholders only, never real values. Cover `SARVAM_API_KEY`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID`, `ELEVENLABS_SPEED`, `LLM_PROVIDER`, `SARVAM_LLM_MODEL`, `DEMO_MODE`, `LOG_TRANSCRIPTS`, plus any others the code reads.
- How to run the tests.
- A small mermaid diagram of the voice chain and its fallbacks.
- Privacy: no audio stored, transcripts off, no ID numbers asked.
- Data sources and their `last_checked` dates. Say that rates are samples.

### B2. Vercel readiness (don't deploy)

- `next build` passes with no env vars set.
- Keys are read only on the server, at request time.
- Grep the client bundle for key names and prefixes and confirm none appear.
- `/api/health` returns provider presence as booleans only.

Payash deploys with me after the freeze report.

### B3. Polish and accessibility

- Tap targets at least 44 px, visible focus rings, `aria-label` on every call control.
- `lang="hi"` on Hindi text, reduced motion respected, text contrast at least 4.5:1.
- Zero console errors during a full call.

### B4. Fresh-clone check

Clone into a temp folder. Run `docker compose up --build` with no `.env`. Hit `/api/health`, then walk the keyless call path. Report what happened, then delete the temp folder.

### B5. Gates

Run tests, `tsc --noEmit` and lint. Run a secrets scan over the full git history (gitleaks if installed, else grep for key patterns). Confirm every `.env*` file except `.env.example` is ignored.

### B6. Freeze report

Include:
- Commits since `71d9179`, the test count, and line counts by area.
- Before/after examples of every changed line from Part A, in Hindi.
- Anything deferred, known issues, and the final env var list.
- What Payash must do next.

Then create the tag `v1.0-round2` locally, but don't push it yet.

Commit this file as `docs/build/PHASE4_PROMPT.md` with the first commit.
