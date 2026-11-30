# Freeze report: v1.0-round2

Frozen on Mon 30 Nov 2026 for Scaler x Wispr Flow Build Out Loud, Round 2. Live: https://apna-credit.vercel.app (Function Region bom1, Mumbai).

## Numbers

- **Commits since `71d9179`:** 29, including this report. Phase 4 (A1 to A5), Phase 4.1 (A2.1 to A2.8, B1, B4, B5), Phase 4.2 (C1 to C8) and Part B (B2, B3, B3a, notices).
- **Diff since `71d9179`:** 65 files changed before this report, +5,137 and -594 lines.
- **Tests:** 364 in 20 files, all passing. `tsc --noEmit`, `npm run lint` and `npm run secrets-check` are clean. `next build` passes with no env.

### Lines by area (tracked source, tests counted separately)

| Area | Source lines | Test lines |
|---|---|---|
| `lib/finance` (engine) | 618 | 302 |
| `lib/nlu` (parser) | 993 | 367 |
| `lib/recommend` (ranking, refinance) | 389 | 214 |
| `lib/dialogue` (conversation reducer, templates) | 3,515 | 1,489 |
| `lib/voice` (provider chain, VAD, LLM helper) | 497 | 237 |
| `lib/voice-sphere` (sphere engine) | 624 | 0 |
| `lib/server` (env, providers, rate limit) | 279 | 196 |
| `lib/schemes` | 51 | covered in `lib/dialogue` tests |
| `app` (routes, layout, CSS) | 484 | 0 |
| `components` (UI, voice loop) | 4,674 | covered by browser walk-throughs |
| `data` (options, schemes, demo script) | 926 | checked by tests |

## Checks done for the freeze

- **B2, Vercel readiness:** `next build` passes with no env. Keys are read only in `server-only` modules at request time. The client bundle has no key names and no auth header names, and client code reads only `NODE_ENV`. `/api/health` reports configured or not set, never a value.
- **B3, accessibility:** an automated audit ran on Welcome, Home, मेरे हिसाब, Schemes, the live call, the read-back, the result, the transcript and Demo.
  - `lang="hi"` is set, and there are no console errors.
  - Every control has an accessible name and a visible focus ring.
  - Reduced motion is honoured.
  - Every tap target is at least 44px.
  - Text contrast is 4.5:1 or better: the `ink-4` grey was darkened to #6b6457.
- **B3a, form fields:** production has two text fields, the Fallback box and the new assist box. Each has a unique `id`, a `name` and a label. The 81 Issues-panel warnings came from the dev-only `/dev/sphere` lab, which returns 404 in production.
- **B4, fresh clone (Phase 4.1):** a keyless Docker run on another port worked, and Docker tests passed.
- **B5, gates (Phase 4.1):** the history pattern scan is clean, and only `.env.example` is tracked.
- **Phase 4.2:**
  - A 26-call stress suite passes with four invariants on every turn.
  - A browser walk-through checked C1, C2, C3 and C7.
  - A real Sarvam round trip worked for both `audio/mp4` (Safari and iPhone) and webm.

## Every changed line Sakshi says, before and after

Generated from `lib/dialogue/templates.hi.ts` at `71d9179` and now. Rows marked (new) are lines added since then. The opening greeting and the speaking pace are unchanged.

| Template | Before | After |
|---|---|---|
| `SCREEN_HI` | (new) | आपने जो बताया, उसके हिसाब से यही जानकारी screen पर लिखी है। एक बार देख लीजिए। सही है तो 'हाँ, सही है' दबाइए या बोल दीजिए, कुछ बदलना हो तो 'बदलो' बोलिए। |
| `aboutMe` | (new) | मैं साक्षी हूँ, अपना क्रेडिट की AI लोन एक्सपर्ट। मैं loan का असली खर्च समझाती हूँ, और सबसे सस्ता सही रास्ता बताती हूँ। |
| `ackHeard` | (new) | )}, समझ गई।`, `Sure. ${partsEn.join( / ${yes} ${parts.join(", ")}, समझ गई। |
| `ackNaya` | (new) | जी, ज़रूर। आपके लिए सबसे सस्ता और सुरक्षित रास्ता ढूँढते हैं। |
| `ackPurana` | (new) | जी हाँ, ज़रूर। पुराने loan का असली खर्च मिलकर निकालते हैं। आप चाहें तो पूरा एक साथ बता दीजिए, किससे कितना लिया और किस्त कितनी है। |
| `ackSchemes` | (new) | जी हाँ। सरकारी योजनाओं में अक्सर सबसे सस्ता loan मिलता है। |
| `ackWord` | (new) | जी। / अच्छा। / समझ गई। / ठीक है। |
| `anythingElse` | और कुछ पूछना है? शेयर करना हो तो नीचे बटन है। | (removed) |
| `askAssetValue` | (new) | FD लगभग कितने की होगी? / सोना लगभग कितने का होगा? |
| `askAssets` | (new) | अगर आपके पास सोना, FD या ज़मीन-मकान है, तो उसे गिरवी रखकर bank से बहुत सस्ते ब्याज पर loan मिल सकता है। क्या आपके पास इनमें से कुछ है? |
| `askEarnings` | रोज़ की कमाई कितनी है, माल का खर्च निकालकर? | कमाई कितनी है, माल का खर्च निकालकर? रोज़ की या महीने की। |
| `askGold` | क्या आपके पास सोना या गहने हैं? | (removed) |
| `askHistory` | (new) | पहले कभी bank, NBFC या सरकारी योजना से loan लिया है? |
| `askHousehold` | घर का रोज़ का खर्च कितना है? | घर का खर्च कितना है? रोज़ का या महीने का। |
| `askLoanFees` | कोई फ़ाइल चार्ज, या पहले से कटा हुआ पैसा था? | क्या इस loan के लिए कोई extra charge या fees कटी थी? |
| `askOfferFees` | कोई फ़ीस, या पहले से कटने वाला पैसा है? | क्या इस loan के लिए कोई extra charge या fees लगेगी? |
| `askOnTime` | (new) | वो किस्त समय पर भर रहे हैं? |
| `askPeriod` | (new) | ${what} रोज़ का है, या महीने का? |
| `askPermission` | (new) | सही सलाह के लिए क्या मैं आपसे चार-पाँच छोटे सवाल पूछ सकती हूँ? किसी का जवाब नहीं देना हो तो 'छोड़िए' बोल दीजिए। |
| `askProfile` | सही सलाह के लिए, रोज़ की कमाई (माल का खर्च निकालकर) और घर का रोज़ का खर्च बताइए? | कमाई कितनी है, माल का खर्च निकालकर, और घर का खर्च कितना? रोज़ का या महीने का, जो याद हो। |
| `askSave` | (new) | ये हिसाब इसी phone पर सेव कर दूँ, ताकि बाद में देख सकें? |
| `askScore` | (new) | अपना CIBIL score पता है? |
| `askWork` | (new) | बताइए, आप क्या काम करते हैं? |
| `askedRefinance` | (new) | इसे पूरा करना ही ठीक है। |
| `assetValue` | (new) | ताकि पता चले कि इसके बदले कितना loan मिल सकता है। |
| `assets` | (new) | क्योंकि सोना, FD या ज़मीन-मकान गिरवी रखकर bank से बहुत सस्ता loan मिल सकता है। |
| `backToIt` | (new) | अब आपके लिए हिसाब लगाते हैं। |
| `bridge` | क्या नया पैसा भी चाहिए? | (removed) |
| `buildHistory` | (new) | पहली बार है, तो छोटी रकम से शुरू करके अपना record बनाइए। |
| `calm` | (new) | मैं आपकी मदद के लिए हूँ। चलिए, आपके सवाल पर लौटते हैं। |
| `canSkip` | (new) | आप 'छोड़िए' बोलकर आगे बढ़ सकते हैं, या नीचे से चुन लीजिए। |
| `checkHeard` | (new) | ${heard} किस्तें सुना, सही है? / ${rupees(heard)} सुना, सही है? |
| `confirmDoor1` | फिर ${o.count} ${UNIT_HI[f]} तक ${FREQ_HI[f]} ${rupees(o.instalment)}। / तो: ${fromHi}${rupees(o.principal)}, ${rupees(o.fees)} फ़ीस कटकर हाथ में ${rupees(o.principal - o.fees)}, ${tail} / तो: ${fromHi}${rupees(o.principal)}, ${feeHi}, ${tail} / तो: ${rupees(amount)} चाहिए, ${business ? "काम" : "घर के काम"} के लिए। /  रोज़ की कमाई ${rupees(p.dailyEarnings!)}, घर का खर्च ${rupees(p.dailyHouseholdSpend!)} /  और  / , और ${slots.existing.map(existingHi).join(" और ")} / ${hi}। सही है? | फिर ${o.count} ${UNIT_HI[f]} तक ${FREQ_HI[f]} ${rupees(o.instalment)} / तो ${fromHi}${rupees(o.principal)} का ऑफ़र, ${rupees(o.fees)} फ़ीस कटकर हाथ में ${rupees(o.principal - o.fees)}, ${tail} / तो ${fromHi}${rupees(o.principal)} का ऑफ़र, ${feeHi}, ${tail} / तो आपको ${business ? "काम" : "घर के काम"} के लिए ${rupees(amount)} चाहिए / रोज़ की कमाई ${rupees(p.dailyEarnings)} / घर का रोज़ खर्च ${rupees(p.dailyHouseholdSpend)} / FD लगभग ${rupees(a.fdValue)} / सोना लगभग ${rupees(a.goldValue)} / । ${listHi(money)} |
| `confirmDoor2` | चुकीं / , ${loan.paid} ${UNIT_HI[f]} दे ${g(speaksAs, "चुके", "चुकीं")} / तो: ${fromHi}${rupees(loan.principal!)} लिए, ${FREQ_HI[f]} ${rupees(loan.instalment!)}, ${loan.count} ${UNIT_HI[f]}, ${feeHi}${paidHi}। सही है? | चुकी / , और ${loan.paid} ${UNIT_HI[f]} दे ${g(speaksAs, "चुके", "चुकी")} हैं / तो आपने ${fromHi}${rupees(loan.principal!)} लिए, ${FREQ_HI[f]} ${rupees(loan.instalment!)}, ${loan.count} ${UNIT_HI[f]} के लिए, ${feeHi}${paidHi} |
| `confirmTail` | (new) | ${hi}। ${SCREEN_HI} / ${hi}। सही है? |
| `door1Top` | , और इन्हीं ${saving.months} महीनों में भी लगभग ${rupees(roundDerivedTotal(saving.saving))} बचेंगे / ${top.months} महीने की किस्त रखें तो रोज़ लगभग ${daily}${vHi}${saveHi}। |  और इन्हीं ${saving.months} महीनों में भी लगभग ${rupees(roundDerivedTotal(saving.saving))} बचेंगे। / ${top.months} महीने रखें तो नई किस्त लगभग ${daily} रोज़ होगी${vHi}।${saveHi} |
| `door2Coach` | बैंक का मुद्रा लोन लेकर इसे जल्दी ख़त्म करने के बारे में बैंक से पूछिए। / इसे पूरा कीजिए, और अगली बार ${vendor ? "बैंक से पीएम स्वनिधि लोन पूछिए" : "माल के लिए बैंक का मुद्रा लोन पूछिए"}। / इस लोन के ${b.remainingCount} ${UNIT_HI[b.frequency]} और ${rupees(b.remainingAmount)} बाकी हैं: ${coachHi} | इस लोन के ${b.remainingCount} ${UNIT_HI[b.frequency]} और ${rupees(b.remainingAmount)} बाकी हैं। / अगली बार ${vendor ? "बैंक से पीएम स्वनिधि लोन पूछिए" : "माल के लिए बैंक का मुद्रा लोन पूछिए"}। |
| `door2Refinance` | (new) | अभी इसे बदलने से बचत नहीं होगी, इसे पूरा कीजिए। / लेंडर / FD पर लोन / बैंक का गोल्ड लोन / बैंक का मुद्रा शिशु लोन / बैंक का मुद्रा किशोर लोन / सबसे सस्ता रास्ता ${hi} है। अगर ${who} बाकी असल ${rupees(roundDerivedTotal(x.payoff))} लेकर लोन बंद करें, तो लगभग ${rupees(roundDerivedTotal(x.saving))} बचेंगे। |
| `earnings` | (new) | ताकि नई किस्त आपकी कमाई से आराम से निकल सके। |
| `existing` | (new) | ताकि चल रही किस्तें जोड़कर देखें कि हाथ तंग तो नहीं होगा। |
| `fineThanks` | (new) | मैं ठीक हूँ, धन्यवाद! |
| `fineThanksHelp` | (new) | मैं ठीक हूँ, धन्यवाद! आप बताइए, कैसे हैं? और आज मैं आपकी किस प्रकार सहायता कर सकती हूँ? |
| `general` | (new) | ताकि आपको सही हिसाब बता सकूँ। |
| `goldLoss` | ध्यान रहे, किस्त न भरी तो गहने जा सकते हैं। | ध्यान रहे, किस्त न भरी तो सोना नीलाम हो सकता है। |
| `goodbye` | धन्यवाद! अपना ख़्याल रखिए। | धन्यवाद! अगली बार loan लेने से पहले एक बार पूछ लीजिएगा। अपना ख़्याल रखिए। |
| `greetBack` | (new) | नमस्ते जी! |
| `heardParts` | (new) | ${l.lenderName} से  / ${fromHi}${rupees(o.principal)} का ऑफ़र / ${rupees(slots.need.amount)} की ज़रूरत |
| `history` | (new) | क्योंकि पहले समय पर चुकाया loan, bank से सस्ता loan पाने में मदद करता है। |
| `household` | (new) | ताकि घर का खर्च निकालकर देखें कि किस्त के लिए कितना बचता है। |
| `laterMoreExact` | (new) | जब चाहें, सवालों के बाद मैं और सटीक बता सकती हूँ। |
| `leadNaya` | (new) | बताइए, |
| `leadPurana` | (new) | पहले बताइए, |
| `listening` | (new) | जी, मैं सुन रही हूँ। |
| `loan` | (new) | ताकि इस loan का असली खर्च निकाल सकूँ। |
| `meanYesNo` | (new) | मतलब हाँ, या नहीं? |
| `misheard` | (new) | माफ़ कीजिए, शायद मैंने गलत सुना। |
| `need` | (new) | ताकि उतने पैसे के लिए सबसे सस्ता रास्ता ढूँढ सकूँ। |
| `nextTimeSaving` | (new) | अगली बार ये पैसा ${hi} से लें, तो इसी रकम पर लगभग ${rupees(amount)} कम ब्याज लगेगा। |
| `notInData` | (new) | इसकी पक्की जानकारी अभी मेरे पास नहीं है, बैंक या सरकारी पोर्टल पर पूछ लीजिए। |
| `offTopic` | (new) | मैं loan और पैसों से जुड़ी बातों में मदद करती हूँ। |
| `offer` | (new) | ताकि उस offer का असली खर्च निकालकर तुलना कर सकूँ। |
| `offerCalc` | (new) | आपके लिए इसका हिसाब लगाऊँ? |
| `offerCheck` | (new) | आपके लिए सही loan देखें? |
| `openNaya` | नया लोन चाहिए? बताइए, कितने पैसे और किस काम के लिए? | नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप नए loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ? |
| `openOffer` | (new) | बताइए, मैं आपकी और क्या मदद कर सकती हूँ? नया loan, मुद्रा जैसी सरकारी योजनाएँ, या bank loan, किसी के बारे में भी पूछ सकते हैं। |
| `openPurana` | पुराने लोन का हिसाब देखते हैं। किससे लिया था, और कितना? | नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप किसी पुराने loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ? |
| `outOfScope` | मैं सिर्फ़ लोन और ब्याज का हिसाब समझाती हूँ। | मैं loan और पैसों से जुड़ी बातों में मदद करती हूँ। |
| `permission` | (new) | ताकि आपके लिए सबसे सस्ता और सही रास्ता बता सकूँ। |
| `pmegp` | (new) | नया काम शुरू कर रहे हैं, तो PMEGP योजना के बारे में भी पूछिए। |
| `preamble` | (new) | सही सलाह के लिए चार-पाँच छोटे सवाल पूछूँगी। किसी का जवाब नहीं देना हो तो 'छोड़िए' बोल दीजिए। |
| `propertyNotNeeded` | (new) | इतनी रकम के लिए ज़मीन-मकान गिरवी रखने की ज़रूरत नहीं। |
| `propertyOption` | (new) | ज़मीन-मकान के बदले loan भी पूछ सकते हैं, पर उसमें घर दाँव पर लगता है। |
| `risky` | (new) | जो आपकी बचत पर भारी पड़ेगी |
| `safe` | (new) | आपकी बचत से आराम से निकल जाएगी |
| `saved` | (new) | सेव कर दिया। Home पर 'मेरे हिसाब' में मिलेगा। |
| `score` | (new) | क्योंकि अच्छे CIBIL score पर bank बिना गिरवी के भी loan दे सकता है। |
| `securedFirst` | (new) | पिछली बार देर हुई थी, इसलिए गिरवी वाले रास्ते पहले रखे हैं। |
| `slower` | (new) | जी, अब थोड़ा धीरे बोलती हूँ। |
| `switchTo` | (new) | जी, ठीक है, पुराने loan की बात करते हैं। / जी, ठीक है, नए loan की बात करते हैं। |
| `talkLoan` | (new) | बताइए, किसी loan के बारे में बात करें? |
| `thanksYes` | (new) | जी, धन्यवाद। |
| `tight` | (new) | आपकी बचत से थोड़ी मुश्किल होगी |
| `unsecuredOk` | (new) | आपका score अच्छा है, तो bank का बिना गारंटी loan भी पूछ सकते हैं। |
| `waiting` | (new) | जी, आराम से। जब तैयार हों, बोलिए। |
| `welcome` | (new) | जी, आपका स्वागत है। |
| `whatAbout` | (new) | जी, किस बारे में जानना है? |
| `whichAssets` | (new) | कौन से दो, सोना, FD, या ज़मीन-मकान? / कौन सा, सोना, FD, या ज़मीन-मकान? |
| `work` | (new) | क्योंकि कुछ सरकारी योजनाएँ खास काम वालों के लिए हैं। |

## Deferred

- A test on a physical iPhone. Only desktop WebKit was tested: MediaRecorder supports `audio/mp4` and webm.
- A gitleaks run (not installed). A regex scan of all commits was used instead.
- Contrast on gradient backgrounds was skipped by the audit. Solid backgrounds pass.
- Saved results with a login. "मेरे हिसाब" is on the device only, by design.
- Recorded demo MP3s in `public/audio`. The demo uses the browser voice when they are missing.

## Known issues

- **Barge-in by voice needs headphones.** With speakers, echo cancellation may not hide Sakshi's own voice from the detector. Tapping the sphere or "बोलना रोकें" always works.
- **The save offer is tied to goodbye.** It only comes after a goodbye, so ending a call with the red button skips it.
- **Rate limits are in memory, per server instance:** 30 a minute for STT and the LLM helper, 120 for TTS. Provider spend caps are the real limit.
- **Odd values are checked, not refused.** If a user confirms an implausible value, it is kept.
- **The LLM helper runs only when the rules miss.** If Sarvam's LLM is slow, that turn waits up to 6 s before Sakshi asks again.

## Environment variables

All optional. Set them in Vercel under Project, Settings, Environment Variables (Production). Never use `NEXT_PUBLIC_`.

| Name | Default | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | empty | Sarvam Saaras v4 speech-to-text, and the LLM helper |
| `LLM_PROVIDER` | `none` | `sarvam` turns on `/api/understand` |
| `SARVAM_LLM_MODEL` | `sarvam-105b-conversations` | Model for the helper |
| `ELEVENLABS_API_KEY` | empty | ElevenLabs text-to-speech (give it `voices_read`) |
| `ELEVENLABS_VOICE_ID` | empty | Sakshi's voice |
| `ELEVENLABS_MODEL_ID` | `eleven_flash_v2_5` | ElevenLabs model |
| `ELEVENLABS_SPEED` | `0.94` | Speaking speed, 0.88 to 1.0 |
| `BARGE_IN` | `true` | Voice interruption; `false` leaves only the tap |
| `DEMO_MODE` | `true` | Reported by `/api/health` |
| `LOG_TRANSCRIPTS` | `false` | Server logging of speech-to-text, for local debugging only |

## What Payash must do next

1. Phone test at 3:30 on https://apna-credit.vercel.app, ideally on an iPhone and an Android. Use headphones for barge-in.
2. Record the demo video from `docs/build/VIDEO_SCRIPT.md`. Use the in-app Demo screen as the backup take.
3. Add the friend's quote to shot 8 and put the live URL in the video description.
4. Decide whether to push the local tag: `git push origin v1.0-round2`. It was created locally only.
5. Submit by 5 PM: the GitHub repo, the live URL, the YouTube link and the deck.
6. After judging, rotate the Sarvam and ElevenLabs keys, or set spend caps, since the site is public.
