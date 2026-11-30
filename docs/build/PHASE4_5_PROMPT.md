# Phase 4.5: two last fixes from the 5:44 PM live call (time box 20 minutes)

The build is otherwise locked. Change only what is below. Work on main, run the gates, push when green without waiting, move the `v1.0-round2` tag to the new head, push the tag, and send a 5-line report.

## The call (Vercel logs, 12:13 to 12:16 UTC)

```
नमस्कार साक्षी जी, आप कैसे हैं?
मैं भी बिल्कुल ठीक हूँ। मैं आपसे एक पुराने loan के बारे में जानकारी चाहता हूँ।
मैंने ₹1,00,000 लिए थे Cred platform से।
मैं ₹7000 महीने की किश्त देता हूँ।
मुझे 18 महीने तक किस्त देनी है।
हाँ, इन लोगों ने ₹2000 processing fee के नाम से काटे थे।
हाँ, यह सही है, बिल्कुल सही है।
हाँ जी बिल्कुल।
हाँ।
100 होगा जी मेरे पास।        <- answer to the assets question (STT misheard "सोना")
```

Numbers were right. The card then said **"होगा जी का लोन"**.

## F1. The lender name (critical)

Two bugs in `detectLender` (`lib/nlu/slots.ts`):

1. **"Cred platform से" lost Cred.** "platform" is in `NOT_SE_NAME`, so the loop skipped it, and "Cred" is not directly before "से". Fix: when the word before "से" is platform / app / ऐप / एप / application / company / कंपनी / वाले / वालों, take the word before that as the name. "KreditBee app से लिया" gives KreditBee.
2. **"होगा जी" became the lender.** The honorific rule takes any word before "जी", in any turn, at any stage. Fix all three:
   - The honorific rule only names a lender when the turn is about borrowing: "X जी से", "X जी का loan/लोन/कर्ज़", or a borrowing verb (लिए, लिया, उधार, loan) in the same turn.
   - A verb, filler or courtesy word is never a name: होगा, होगी, है, था, थी, थे, ठीक, बिल्कुल, सही, अच्छा, धन्यवाद, शुक्रिया, नमस्ते, नमस्कार, बस, हाँ, हां, नहीं, अरे, अच्छा.
   - **Stage lock:** the lender name (and every loan number) is only read while the call is collecting the loan's terms. Once the read-back is confirmed and the result is shown, nothing said later (assets, profile, why-questions, small talk, goodbye) can change the lender name or any loan value. The card must not re-render with a new name.

## F2. "सुनने में ₹29 सैकड़ा" is confusing (card and speech)

`flatPer100Term` is total interest ÷ cash received × 100 over the **whole loan**, not a year. On the card the strike line made ₹29 look like ₹20, and "सैकड़ा" usually means per month in informal lending. Say the period and use %.

- **Card** (`components/cards/Cost.tsx`, line 2 of the header): `सुनने में: {count} {UNIT_HI[frequency]} में {wholeRate}%`, struck through as now. Examples: "सुनने में: 18 महीने में 29%", "सुनने में: 100 दिन में 10%". Subtitle: "Sounds like 29% over 18 months". Keep the right side (₹33 हर ₹100 / साल · ≈33.5%) as is.
- **Speech** (`door2Cost` in `lib/dialogue/templates.hi.ts`): replace "सुनने में {X} सैकड़ा लगता है, पर साल के हिसाब से…" with:
  "सुनने में ये {count} {unit} में लगभग {X} प्रतिशत लगता है, पर साल के हिसाब से ये हर सौ रुपये पे लगभग {rate} है, क्योंकि आप हर किस्त में पैसा लौटाते जाते हैं, पर ब्याज पूरी रकम का दे रहे हैं।"
  English: "It sounds like {X}% over {count} {unit}, but per year it's about {rate} on every ₹100, because you keep repaying while paying interest on the full amount."
- Never call this figure सालाना. Do not change any maths.

## Tests (add to the stress suite)

1. Replay the call above turn by turn: card says **"Cred का लोन"**, ₹98,000 / ₹1,26,000 / ₹28,000, "सुनने में: 18 महीने में 29%", and the name is still Cred after "100 होगा जी मेरे पास".
2. "मैंने ₹1,00,000 लिए थे Cred platform से" gives Cred. "KreditBee app से लिया था" gives KreditBee.
3. Never a lender: "होगा जी", "ठीक है जी", "हाँ जी बिल्कुल", "बस, धन्यवाद जी", "नमस्कार साक्षी जी".
4. Still a lender: "शर्मा जी से बीस हज़ार लिए" gives Sharma ji. "पप्पू भाई से बीस हज़ार लिए" gives पप्पू भाई.
5. The demo script end to end: "मुझे एक पुराने loan के बारे में बात करनी है" → "पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस देने हैं, सौ दिन" → "नहीं, कोई fees नहीं" → confirm → "रुकिए, gold loan के बारे में बताइए" → "बस, धन्यवाद जी". Card: "पप्पू भाई का लोन", "सुनने में: 100 दिन में 10%", about ₹70 हर ₹100 / साल. Lender unchanged at the end.

Gates: all tests, tsc, lint. Then push, move and push the tag, and confirm the Vercel deploy is Ready.
