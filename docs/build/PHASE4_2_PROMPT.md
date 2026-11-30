# Phase 4.2: critical fixes from Payash's retest (Mon 30 Nov, 1:40 PM)

These come from Payash's retest. A friend will test this build on a phone through the Vercel link at about 3:30 PM, and we submit by 5 PM. Fix in the order below, and keep tests, tsc and lint green. **Commit and push after each item**: Vercel redeploys on every push to main.

**What already works, so don't touch it:** the "नमस्ते" clarity, the Home card openings, and the barge-in mechanics in general.

**Principle:** on every turn, check for global intents **before** filling slots. If anything was misheard, Sakshi apologises and asks again. She never insists, and she never drops into text-only mode.

---

## C1. The "₹1" bug (critical)

**Observed.** The user said "मुझे एक पुराने loan के बारे में बात करनी है". Sarvam transcribed it as "मुझे **1** पुराने loan…". Sakshi replied "जी हाँ, ज़रूर। **₹1, समझ गई।** किस्त कितनी देते हैं…". When the user asked "₹1 मतलब?", she ignored it and kept going.

1. **"एक" / "1" used as an article is not an amount.** A bare 1, or "एक", followed by a noun ("1 पुराने loan", "एक बात", "एक सवाल", "1 loan") is an article. Only take an amount when the number has a unit or a money word (हज़ार, लाख, ₹, रुपये, सौ), or when it directly answers an amount question.
2. **Plausibility on every slot.**
   - principal: ₹500 to ₹50 lakh
   - instalment: below the principal
   - count: 1 to 1,500
   - earnings and household spend: ₹50 a day to ₹10 lakh a month
   - Anything outside these: confirm it ("₹1 सुना, सही है?") rather than store it.
3. **Corrections and confusion are a global intent.** Phrases like "मतलब?", "क्या मतलब", "ऐसा नहीं कहा", "गलत है", "मैंने ये नहीं बोला", "नहीं, वो नहीं" → "माफ़ कीजिए, शायद मैंने गलत सुना।" Then drop the last captured value and ask for it again.
4. Add a test for each of these, including the exact Sarvam output "मुझे 1 पुराने loan के बारे में बात करनी है।".

## C2. Switching paths mid-call, including on barge-in (critical)

**Observed.** The user said "I want a new loan", then interrupted with "नहीं, नहीं, मुझे पुराने के बारे में बात करनी है". Sakshi kept asking "कितने पैसे चाहिए?" two or three times, then fell back to text.

1. `switch_door` is a global intent, checked first on every turn and on every barge-in. Examples: "नहीं, पुराने के बारे में", "नया नहीं", "पुराना loan", "दूसरी बात करनी है". The LLM fallback can also return it.
2. On a switch: "जी, ठीक है, पुराने loan की बात करते हैं।", then ask that door's first question. Drop the slots that only belonged to the old door.
3. After a barge-in, treat the user's words as a fresh turn, so global intents come first. Only then parse them against the pending question.
4. Add tests for the exact sequence above.

## C3. Never get stuck in text mode (critical)

**Observed** (screenshot). The pill showed "आवाज़ में दिक्कत", the call bar showed "लिखकर जवाब दीजिए", and from then on Sakshi only asked for typed answers. Voice-first is the whole product.

1. **Find the root cause first and report it.** Was it a Sarvam error, a 429 rate limit, a timeout, mic permission, or a conflict between the barge-in detector and the recorder sharing the mic stream (new since A2.7)? Log the reason in development.
2. **Recovery rule.** After a voice failure, retry by voice automatically (reopen the mic) on the next turn. The text box may appear as an extra option after 2 failures in a row, but the mic stays primary and live. Voice resumes on the next successful turn. Never switch the call into text-only mode.
3. **Misunderstandings are not voice failures.** Repeated "समझ नहीं पाई" must never open text mode. Use a simpler rephrase plus chips instead (A2.2).
4. **Safari and iPhone.** Make sure recording uses a MIME type Safari supports (for example `audio/mp4` when `audio/webm` isn't available) and that the type sent to Sarvam is correct and accepted. The friend may be on an iPhone. Test it in Safari, using responsive mode or an iOS simulator if you can.

## C4. The assets question: explain why, capture both, answer "why?"

**Observed.** The user said gold and FD both; only FD was captured ("FD लगभग कितने की होगी?"). Then "ये क्यों पूछ रही हो?" got "समझ नहीं पाई".

1. **Lead with the reason:** "अगर आपके पास सोना, FD या ज़मीन-मकान है, तो उसे गिरवी रखकर bank से बहुत सस्ते ब्याज पर loan मिल सकता है। क्या आपके पास इनमें से कुछ है?"
2. **Capture every item named.** "सोना और FD", "gold और FD दोनों", "FD भी है और सोना भी": all of them, not just the last. Then ask the value follow-ups one at a time: gold first, then FD.
3. **`why_question` is a global intent.** Examples: "क्यों पूछ रही हो?", "ये क्यों?", "इसका क्या करोगी?". Give every profile question a one-line `why` in the templates, say it, then ask the same question again. For example, earnings: "ताकि नई किस्त आपकी कमाई से आराम से निकल सके।"

## C5. Barge-in: not during the greeting

Payash wants the opening greeting (intro, or the Home card opening) to always play in full. Ignore voice barge-in during that first line only. Tapping the sphere still works there. Every line after the greeting stays interruptible, as it is now.

## C6. Hide the provider pill from users

Remove the Home pill "आवाज़: Sarvam + ElevenLabs" from production builds. Keep it visible only in development (`next dev`), because it helps us test. The in-call status pill stays, but its wording must not drive users into text (see C3).

## C7. Saved results on the phone, "मेरे हिसाब" (time box 45 min, do last)

Payash asked for conversation history. There is no login (we removed OTP), so build it on the device only:

1. At the end of a call that produced a result, ask: "ये हिसाब इसी phone पर सेव कर दूँ, ताकि बाद में देख सकें?" Chips: "हाँ, सेव करें", "नहीं".
2. On yes, save only the **result summary** in `localStorage`: date, door, the loan numbers, the yearly cost, the recommendation and the saving. **Never save audio or transcripts.**
3. Add a "मेरे हिसाब" entry on Home. It shows a list of saved results, each with a delete button, plus "सब मिटाएँ". The list is empty by default.
4. If the time box runs out, skip C7 and say so in the summary.

## C8. Conversation stress suite (rigour)

Add about 25 scripted conversations as tests. Run them through the dialogue machine with realistic Sarvam-style text: digits for "एक", Hinglish, fillers ("अ", "मतलब"), corrections, interruptions, door switches, small talk mid-flow, "why?" questions and multi-asset answers. Include every bug from Payash's three test rounds.

Each conversation must reach the correct result, and must **never**:
- store an implausible value
- repeat the identical question twice in a row
- open text-only mode
- end on a question that isn't waiting for an answer

---

**When done:** push. Send Payash a short summary:
- the cause behind C3
- before/after examples for C1, C2 and C4
- whether C7 shipped
- the stress-suite count

Then continue with Part B's B2, B3, B3a, the OFL font notice, a "Third-party" README section, committing `docs/build/VIDEO_SCRIPT.md`, and B6 (freeze report; tag `v1.0-round2` locally, don't push the tag).
