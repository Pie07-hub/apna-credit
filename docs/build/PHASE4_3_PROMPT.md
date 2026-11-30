# Phase 4.3: understanding gaps from the live test calls (Mon 30 Nov, 3:10–3:20 PM)

These are Payash's live calls on https://apna-credit.vercel.app. With `LOG_TRANSCRIPTS=true`, Vercel logged only the user side, in Sarvam's exact text. Sakshi's replies weren't logged. Payash's verdict: it works, but "in some places it still feels less intelligent".

**Rules for this round.** Work locally and **do not push until Payash says so**, because a friend is testing the live site right now. Keep tests, tsc and lint green. Don't change any Hindi copy that isn't named here. Time box: **35 minutes.**

## Step 1. Replay the three calls and find where each went wrong

Replay each sequence through the dialogue machine twice: rules only, and with the LLM fallback mocked to return what Sarvam would plausibly return. For each call, write Sakshi's reply after every turn, and flag every turn where she misunderstood, repeated herself, ignored a question, or moved on with a wrong value.

**Call A: old loan, then a new loan**
1. "हाँ।" (consent)
2. "मुझे एक पुराने loan का हिसाब समझना है।"
3. "मैंने लगभग ₹20,000 लिए थे पप्पू भाई से।"
4. "मैं रोज़ का 220 रुपया उन्हें देता हूँ।"
5. "मुझे उन्हें 100 दिन तक पैसे देने हैं पप्पू भाई को।"
6. "नहीं, ऐसा तो कोई fees नहीं कटी थी और कोई extra पैसा नहीं लिया था उन्होंने मुझसे।"
7. (tap: हाँ, सही है)
8. "हाँ, आप पूछ सकते हो मुझसे।"
9. "हाँ मेरे पास ये सोना पड़ा हुआ है थोड़ा।"
10. "मेरे पास एक FD भी है, उससे क्या हो सकता है?"
11. "FD के बारे में बता सकते हो मुझे FD वाले loan के बारे में?"  ← he had to ask again
12. "हाँजी बिल्कुल।"
13. "अ मान लो मुझे 50,000 रुपये चाहिए दुकान के लिए।"
14. "जी।"
15. "नहीं नहीं, ऐसा कुछ नहीं है।"
16. "30,000 रुपये कमाई है और।"  ← cut off mid-sentence; the call ended about 90 s later

**Call B: small talk, then a new loan**
1. "Hello hello."
2. "कैसे हो? कैसे हो साक्षी जी? आप कैसे हो?"
3. "बहुत बढ़िया साक्षी जी, मैं भी बहुत बढ़िया हूँ। मुझे एक नया loan चाहिए, मुझे उसके बारे में आपसे जानकारी चाहिए थी।"
4. "लगभग ₹50,000 चाहिए और दुकान के लिए चाहिए मुझे।"
5. "हाँ।"  ← probably answering the offer question, by mistake or out of politeness
6. "क्या आप दोबारा बोल सकते हैं?"
7. "कोई offer नहीं है मेरे पास।"
8. "अरे नहीं, यह offer बोल तो रहा हूँ।"  ← frustration; about 60 s later he restarted

**Call C: new loan, short**
1. "एक नया loan चाहिए था साक्षी जी।"
2. "50,000 चाहिए रुपये चाहिए और दुकान पे काम के लिए चाहिए।"
3. "नहीं।"
4. "बताओ कैसे मिलेगा?"

## Step 2. Fix what the replay shows

These are the likely causes. Confirm each one with the replay before fixing it.

1. **Taking back an earlier answer (Call B, 5→7).** If the user negates the premise of the current question ("कोई offer नहीं है", "ऐसा कोई loan नहीं है", "मैंने गलत बोला, नहीं है"), set that yes/no slot to no and drop its dependent slots. Say "जी, समझ गई, कोई offer नहीं है।" and move on to the next question. This is a global intent, checked before slot filling.
2. **"Repeat please" (Call B, 6).** "क्या आप दोबारा बोल सकते हैं?", "फिर से बोलिए" and "दोबारा बताइए" repeat her last question in full. Make sure the full sentence is matched, not only the short form.
3. **A later turn adds an asset and asks a question (Call A, 10).** "मेरे पास एक FD भी है, उससे क्या हो सकता है?" must do both: **add** FD to the assets already captured (gold stays), and answer the FD-loan question from our data before asking the next value. "उससे क्या हो सकता है / इसका क्या फायदा" about an asset counts as a product question.
4. **Cut off mid-sentence (Call A, 16).** "30,000 रुपये कमाई है और।" ended on "और", so the user was still talking.
   - Raise the end-of-speech silence wait when the last word is a conjunction or filler (और, तो, कि, मतलब, अ, फिर). Use about 1.5 s instead of the normal wait.
   - If a cut-off turn still arrives, keep the value and say "जी, और…?" to let them finish. Don't move on.
   - An amount with no period still gets "महीने की या रोज़ की?".
   - Find out why the call ended about 90 s later and report it.
5. **Stronger understanding for long sentences.** Payash still feels Sakshi is "less intelligent". Route a turn to the Sarvam LLM fallback **also** when any of these is true, even if the rules found something:
   - the turn has more than about 6 words
   - it has a question word (क्या, क्यों, कैसे, कितना, कौन)
   - it has a negation that the rules didn't consume
   - it mentions a slot other than the pending one

   Merge the results: the rules' values win on numbers; the LLM wins on intent, corrections and extra slots. Keep the 6-second cap. If the LLM times out, use the rules' result without waiting.

## Step 3. Tests and report

- Add Calls A, B and C to the stress suite as they actually happened. Each must reach a sensible result with no identical repeat and no ignored question.
- Report: the replay table (turn → what she said → what was wrong), what you fixed, and anything you couldn't fix inside the time box.
- **Then wait. Do not push until Payash says "push".**
