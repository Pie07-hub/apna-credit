# Phase 4.4: last fixes before lock (Mon 30 Nov, 5:15 PM)

These are the friend test and Payash's live calls from 4:30 to 5:00 PM, from the Vercel logs (user side only, Sarvam text). This is the **final round**. Fix, test and push straight to main when green, without waiting for a go-ahead. Then move the `v1.0-round2` tag to the new head and push the tag. Time box: **40 minutes.**

## The critical bug (screenshot at 4:52 PM)

The result card said **"साक्षी जी का लोन"**: लिए **₹2,000**, लौटाएँगे ₹1,26,000, **≈4200% a year**, "आप लगभग ₹1,23,800 ज़्यादा दे रहे हैं". The user had borrowed **₹1,00,000**. A wrong number like that, said with confidence, destroys trust.

**Call D, as Sarvam transcribed it:**
1. "हाँ।"
2. "क्या हाल चाल हैं साक्षी जी? कैसी हैं आप?"
3. "मैं अभी ठीक हूँ साक्षी जी, मुझे एक पुराने loan के बारे में बात करनी है आपसे।"
4. "मैंने"  ← cut off after one word
5. "मैंने ₹1,00,000 लिए थे CLAD platform से, Cred से।"
6. "महीने की ₹7000 की किस्त है और 18 महीने तक देनी है।"
7. "हाँ, मेरे से इन्होंने processing fee के नाम पे ₹2000 लिए थे।"
8. "₹7000."
9. "₹7,000."
10. "हाँ जी बोलिए क्या कह रहे हैं आप?"
11. "हाँ, एक FD पड़ी हुई है।"

Replay it first and confirm the causes. Likely causes:

1. **The fee answer overwrote the principal.** Turn 7 contains "लिए थे", so ₹2,000 went into principal. Fix: the pending question decides where the value goes. An amount given in answer to the fees question goes to fees, whatever verbs appear. A new principal must **never** silently replace an earlier one. Ask instead: "पहले ₹1,00,000 बताया था, अब ₹2,000 सुना। कौन सा सही है?"
2. **Her own name became the lender.** "साक्षी जी" (Sarvam sometimes writes "सैकड़ा जी") is the user addressing her. It can never be a lender name. Take a lender only from patterns like "X से लिए / X से लिया / X का loan". Here the lender is "Cred" (Sarvam heard "CLAD platform से, Cred से").
3. **A sanity gate before any verdict.** If the yearly cost is above 300%, or total repaid ÷ principal is above 4, don't show the result. Say instead: "ये हिसाब बहुत ज़्यादा आ रहा है। एक बार नंबर पक्का कर लें?" Then re-run the read-back with the numbers highlighted. Never display or speak an absurd percentage.
4. **A bare number during or after the read-back (turns 8 and 9).** If the user says a number instead of yes or बदलो, work out which slot it fits. ₹7000 matches the instalment, so it's a confirmation of that. If it fits no slot, ask "₹7,000 किस चीज़ का, किस्त या लिए हुए पैसे?". Never ignore it and never loop.
5. **A one-word fragment ("मैंने").** A turn that is only a pronoun or filler (मैंने, मैं, वो, तो, अ) is incomplete. Keep listening, or say "जी, बताइए…", and don't count it as a miss.

## Two more from the friend's call and Payash's call

6. **Intent plus a greeting in one sentence (friend, Call G).** "मुझे एक पुराने loan का हिसाब समझना है। Hello साक्षी।" made him repeat "पुराने loan का हिसाब।". When an utterance has both a door intent and small talk, the intent wins. A short acknowledgement may come first: "जी नमस्ते! पुराने loan का हिसाब देखते हैं…". Also check "₹30,000 लिए थे, हर हफ़्ते ₹1,000 देता हूँ।": both values must be captured as weekly, and then she asks for the count.
7. **A personal-purpose loan (Payash, Call F).** "₹2,00,000 चाहिए और शादी है मेरी बेटी की।", with no assets, a past bank loan and a score above 750. At the end he had to ask: "तो सबसे सही रास्ता क्या है ये 2,00,000 रुपये पाने का?". Make sure the result for a personal need clearly names the best route first: a bank personal loan at the sample rate, with the EMI and the affordability check. Business schemes like Mudra must not be offered for a wedding. A direct question like "सबसे सही रास्ता क्या है?" gets that answer again in one or two lines.

## Done means

- Calls D, F and G replay to a correct result. Call D gives **₹1,00,000 from Cred, ₹7,000 a month for 18 months, ₹2,000 fee**.
- Add D, F and G to the stress suite. All tests, tsc and lint pass.
- Push to main and confirm with the Vercel tools that the deployment is Ready in bom1. Move the tag `v1.0-round2` to the new head and push the tag.
- Send a 6-line report: what was wrong in D, what changed, and the Call D result as it reads now.
