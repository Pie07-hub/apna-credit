# Phase 4.1: fixes from Payash's Monday test, then Part B freeze

Part A is approved. These fixes come from Payash's three test calls on Mon 30 Nov. The transcripts are quoted in each section. After these, run Part B from `docs/build/PHASE4_PROMPT.md` unchanged, plus B3a below.

Timing: we submit by 5 PM today. Do A2.1 to A2.6 first (target 75 minutes), then A2.7 barge-in (target 45 minutes). Then push, send the summary, and carry on with the safe Part B steps (see the end of this file) while Payash tests.

The ground rules from `PHASE4_PROMPT.md` still apply. Keep the opening greeting text exactly as it is, and the speaking pace as it is (Payash says it's now right).

**Principle for everything below: the LLM understands, the templates speak.** Sarvam may classify what the user meant and extract values. Everything Sakshi says, including every fact, comes from our templates and data files, never from free-form LLM text.

---

## A2.1 Ask permission for the profile, then one question at a time

**Observed.** Sakshi said the preamble and a double question in one breath: "सही सलाह के लिए चार-पाँच छोटे सवाल पूछूँगी। किसी का जवाब नहीं देना हो तो 'छोड़िए' बोल दीजिए। कमाई कितनी है, माल का खर्च निकालकर, और घर का खर्च कितना? रोज़ का या महीने का, जो याद हो।" Payash says that bombards the user and will raise drop-offs.

1. First ask permission, and wait for the answer: "सही सलाह के लिए क्या मैं आपसे चार-पाँच छोटे सवाल पूछ सकती हूँ? किसी का जवाब नहीं देना हो तो 'छोड़िए' बोल दीजिए।" Chips: "हाँ, पूछिए", "अभी नहीं".
2. On yes, ask exactly one question per turn, and briefly acknowledge each answer before the next one. Split earnings and household spend into two separate questions (`askEarnings`, then `askHousehold`). Retire the combined `askProfile` from the live flow.
3. On "अभी नहीं", give the best general options from what is already known. Then add: "जब चाहें, सवालों के बाद मैं और सटीक बता सकती हूँ।"

## A2.2 Understand natural answers (the biggest fix)

**Observed.**
- "नहीं, अभी तक तो मैंने कहीं पे नहीं check करा।" was not taken as no, and the offer question was repeated.
- "हाँ, मेरे पास है दोनों।" and "दोनों है मेरे पास।" both got "माफ़ कीजिए, मैं समझ नहीं पाई" twice.
- "मेरे महीने की कमाई लगभग ₹30,000 है और 15,000 घर का खर्च है।" lost the 15,000. Then "महीने का है" got "समझ नहीं पाई".

Do the following:

1. **Answer types.** Give every question an expected answer type: `yes_no`, `amount`, `amount_with_period`, `period_only`, `multi_select(options)`, `frequency`, `count` or `free_text`. Rules and the LLM fallback both parse against that type.
2. **Yes/no.** Accept full sentences.
   - No: नहीं, नही, ना, nahi, no, कोई नहीं, किसी ने नहीं, अभी तक नहीं, कुछ नहीं, नहीं लिया, and so on.
   - Yes: हाँ, हां, जी, जी हाँ, हाँ जी, yes, बिल्कुल, है, लिया है, and so on.
   - If the reply contains both, use the clause that answers the question. If it is still unclear, ask once: "मतलब हाँ, या नहीं?"
3. **Multi-select.**
   - "दोनों": if two options were named in this turn or the previous one, take those. Otherwise ask "कौन से दो, सोना, FD, या ज़मीन-मकान?" with chips.
   - "सब / तीनों" means all. "कुछ नहीं / नहीं है" means none.
   - Speech-to-text variants count: सोना/गोल्ड/gold/गहने, FD/एफडी/fixed deposit, ज़मीन/जमीन/मकान/प्लॉट/property.
4. **Pending values.** A number heard without its period stays pending. A reply of only "महीने का" or "रोज़ का" attaches to that number. Never ask for a number the user already gave. If one sentence has two amounts with labels ("कमाई… 30,000… 15,000 घर का खर्च"), capture both.
5. **LLM fallback with context.** When the rules miss, send Sarvam the question asked, its expected type, the user's last two turns and the pending slots. Ask for structured JSON. Validate it against the type before using it.
6. **No dead-end reprompts.**
   - If anything was understood, say what was understood and ask only for the missing piece. Example: "₹30,000 महीने की कमाई समझ गई। घर का खर्च कितना है?"
   - Never repeat the identical question twice in a row. On the second attempt, rephrase it more simply and show chips. On the third, offer "छोड़िए" or typing.
   - Use "माफ़ कीजिए, मैं समझ नहीं पाई" only when nothing at all was understood.

## A2.3 Small talk and polite guardrails

**Observed.** "आप कैसे हो, साक्षी जी?" got "माफ़ कीजिए, मैं समझ नहीं पाई" plus the door question, repeatedly. People will talk to her like a person, so she must handle basic courtesy warmly. She must also decline anything outside her job, firmly and kindly.

1. **Small-talk intents** (rules first, LLM classification as the fallback):

   | User says | Sakshi replies |
   |---|---|
   | "आप कैसे हो / कैसी हैं" | "मैं ठीक हूँ, धन्यवाद! आप बताइए, कैसे हैं? और आज मैं आपकी किस प्रकार सहायता कर सकती हूँ?" |
   | नमस्ते / हैलो | Greets back, then offers help |
   | धन्यवाद / शुक्रिया | Short warm reply |
   | "आप कौन हैं / क्या कर सकती हैं" | One line about herself, then the two doors |
   | "आवाज़ आ रही है? / हैलो?" | "जी, मैं सुन रही हूँ।" |
   | "फिर से बोलिए" | Repeats her last line |
   | "धीरे बोलिए" | Lowers speed by 0.04 for the rest of the call (floor 0.88), then confirms |
   | "एक मिनट रुकिए" | "जी, आराम से। जब तैयार हों, बोलिए।" and keeps waiting |

   Keep the existing "are you human" answer.
2. **Off-topic** (cricket, weather, politics, health, jobs, anything not about loans or money): one polite line, then back to the task. "मैं loan और पैसों से जुड़ी बातों में मदद करती हूँ। बताइए, किसी loan के बारे में बात करें?"
3. **Never:** stock or investment tips, political opinions, medical or legal advice, promises of approval, or any request for ID numbers. Abusive language gets one calm line and a redirect.
4. After any small talk or off-topic reply, return to the exact question that was pending, without restarting the flow.

## A2.4 Answer product questions, then resume

**Observed.** "मुद्रा loan के बारे में कुछ और बताइए" jumped straight into scheme intake ("आप क्या काम करते हैं?") without explaining Mudra. Then "gold loan और FD के बारे में पता है आपको?" and "gold loan के बारे में आप मुझे बता सकते हैं?" were ignored, and the earnings question was repeated.

1. Add a `product_question` intent with topics: Mudra (Shishu/Kishore/Tarun/Tarun Plus), SVANidhi, Vishwakarma, PMEGP, Stand-Up India, gold loan, loan against FD, bank or NBFC personal loan, credit score, and what APR or the yearly cost means.
2. The answer is 2–3 short sentences built **only** from `data/schemes.json`, `data/options.json` and existing templates: limits, collateral, typical sample rate, where to apply, and one risk if there is one (for example, gold can be auctioned if unpaid). End with an offer: "आपके लिए इसका हिसाब लगाऊँ?" or "आपके लिए सही है या नहीं, देखें?"
3. If it is asked mid-question, answer it and then return to the pending question: "अब आपके लिए हिसाब लगाते हैं। [pending question]".
4. If a topic isn't in our data: "इसकी पक्की जानकारी अभी मेरे पास नहीं है, बैंक या सरकारी पोर्टल पर पूछ लीजिए।" Never invent.

## A2.5 Copy changes (use exactly)

1. **Fees question.** Payash says "पहले से कटा हुआ पैसा" is confusing.
   - `askLoanFees`: "क्या इस loan के लिए कोई extra charge या fees कटी थी?"
   - `askOfferFees`: "क्या इस loan के लिए कोई extra charge या fees लगेगी?"
2. **Home starter cards.** These replace the intro and first question for calls started from a card, so there is no double "नमस्ते". After the user answers, parse their free answer and ask the follow-ups as usual.
   - `openPurana`: "नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप किसी पुराने loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ?"
   - `openNaya`: "नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप नए loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ?"
3. **Old-loan path.** In Payash's call, after the verdict Sakshi went straight to "अगली बार… मुद्रा लोन पूछिए" without asking the assets question, so the A5 design didn't run. Make the old-loan path ask the single assets question (with permission, as in A2.1) before suggesting the cheaper switch.

## A2.6 Make "नमस्ते" clear

**Observed.** The first word of the greeting, "नमस्ते", sounds hazy. The rest is fine.

1. First rule out clipping. Check whether the start of the first sentence is lost to `AudioContext` resume, the analyser or a fade-in. If so, start playback only once the context is running, and add about 150 ms of leading silence to the first sentence of a reply.
2. If the word itself is slurred, pre-render the fixed opening lines (intro, `openPurana`, `openNaya`) once with the same voice and speed, as static files in `public/audio/`. Play those directly, which also speeds up the first turn, and keep live TTS as the fallback if a file is missing. This costs a few ElevenLabs credits once.
3. Report which cause it was.

## A2.7 Barge-in: interrupting Sakshi mid-sentence (must work)

**Observed.** Payash tested **with headphones**. When he talked while Sakshi was speaking, she finished her whole reply before listening. His earlier Loan Saathi build stopped and listened when cut off, and he wants that here. Echo isn't the cause: the mic simply isn't listening while she speaks. This has to work with headphones.

1. While she speaks, run a light voice-activity detector on the already-open mic stream (echo cancellation stays on). Trigger only when user speech stays above threshold for at least 250 ms, and ignore the first 400 ms of each sentence.
2. On trigger:
   - stop audio within about 80 ms (quick fade)
   - drop the queued sentences and cancel pending TTS requests
   - switch to listening, keeping about 300 ms of pre-roll so the first word isn't lost
   - mark her cut line with "…" in the transcript
   - keep the pending question and parse the user's words against it
3. Tapping the sphere also interrupts her. This must always work, including on laptop speakers.
4. Put voice barge-in behind a flag (`BARGE_IN`, default on). It must work with headphones. If laptop speakers make her interrupt herself, keep it on anyway and note it in the report: the demo and the user tests use headphones.
5. Write tests for the state transitions (speaking → interrupted → listening) and for the detector's threshold logic as a pure function.

## A2.8 Replay tests from Payash's transcripts

Add these user turns as tests, each with the expected result:

| User says | Expected |
|---|---|
| "आप कैसे हो, साक्षी जी?" | Small-talk reply, then the help question |
| "नहीं, अभी तक तो मैंने कहीं पे नहीं check करा।" (to the offer question) | Taken as no |
| "हाँ, मेरे पास है दोनों।" (to the assets question) | Asks "कौन से दो?" with chips, not "समझ नहीं पाई" |
| "मेरे महीने की कमाई लगभग ₹30,000 है और 15,000 घर का खर्च है।" | Both values captured as monthly |
| "महीने का है" after an amount without a period | Attaches to the pending amount |
| "मुझे आप ज़रा मुद्रा loan के बारे में कुछ और बताइए बातें।" | Explains Mudra, then offers to check |
| "gold loan के बारे में आप मुझे बता सकते हैं?" while the earnings question is pending | Explains gold loans, then returns to earnings |
| Permission step | The profile starts only after "हाँ, पूछिए", one question per turn |
| Starter cards | Exact new openings, with no double greeting |

Update the demo script wherever a line changed, and keep demo mode playing end to end.

**Then:** push, and send Payash a short summary: before/after for each fix, the cause of the "नमस्ते" haze, and the barge-in status.

**While Payash tests, do only these Part B steps.** None of them may touch app code, because he is testing on the dev server:
- B1, the README
- B4, the fresh-clone check, in a separate temp folder on another port
- B5, the gates

Wait for his go-ahead before B2, B3, B3a, any fixes from his test, and B6 (freeze report and tag).

---

## B3a (add to Part B's accessibility step)

Chrome's Issues panel shows 81 × "A form field element should have an id or name attribute". Give every `input`, `textarea` and `select` a unique `id` and a `name`, and a label or `aria-label`. Re-check that the panel shows 0 of these.
