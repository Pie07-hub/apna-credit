# Apna Credit design v4.1 (final for build)

Read this first. Where it disagrees with DESIGN_V2_NOTES.md or DESIGN_V3_NOTES.md, **v4 wins**. Tokens, card designs and copy rules from v2 still apply.

## v4.1 changes (read first)

### A. The agent is साक्षी (Sakshi), an AI loan expert
- **UI name:** "साक्षी" with a small "AI" tag. The subtitle reads "लोन एक्सपर्ट · अपना क्रेडिट". The app's brand stays Apna Credit.
- **Opening line, when the call starts from the Home call button** (new screen CallStart.dc.html):
  - Line: "नमस्ते! मैं साक्षी बात कर रही हूँ, आपकी AI लोन एक्सपर्ट। बताइए, आपकी किस प्रकार सहायता कर सकती हूँ?"
  - Then 3 quick replies: नया लोन / पुराना लोन / सरकारी योजना.
- **Opening line, when the call starts from a starter or a scheme:** the same intro, followed by that door's first question in the same turn. For example:
  - Door 1: "…नया लोन चाहिए? बताइए, कितने पैसे और किस काम के लिए?"
  - Door 2: "…पुराने लोन का हिसाब देखते हैं। किससे लिया था, और कितना?"
- **Every agent line uses feminine first person:** कर सकती हूँ, समझ गई, बताती हूँ.
  - State words are सुन रही है… / सोच रही है… / बोल रही है…; when idle, the call bar says "माइक दबाकर बोलिए".
  - Update templates.hi.ts, the demo script and their tests together.
- **She never claims to be human.** If asked "क्या आप इंसान हैं?" or similar, she replies: "नहीं, मैं साक्षी हूँ, अपना क्रेडिट की AI लोन एक्सपर्ट। हिसाब पक्का है, और फ़ैसला आपका।" Add this as a guardrail with a test.
- **Voice:**
  - One warm, natural female Hindi voice on ElevenLabs (eleven_flash_v2_5), used everywhere, the demo included.
  - Browser fallback: prefer an hi-IN female voice when one exists.
- **What makes her feel like an expert:** speed and certainty, not pretending.
  - Targets: first audio within about 1.5 s of the user stopping on the rules path; speak sentence by sentence (start TTS on the first sentence); show the thinking state only if the wait exceeds 300 ms.
  - Short sentences, numbers said the way people say them, and no filler.

### B. Voice sphere: final look
`docs/design/voice-sphere/HANDOFF.md` is the spec, and `src/` is the code to use: a liquid glass WebGL sphere with no ₹ and no rings. It replaces §9 below and everything in v3 §3. Where it's used:

| Where | Size | Background | Live? |
|---|---|---|---|
| Welcome | 150 | page | yes |
| Call start / Listening / Demo | 170 | page | yes |
| Call bar (now **white**, see C) | 48 | #FFFFFF | yes |
| ReadBack / Door2Result header | 48 | page | still image |
| Transcript header avatar | 40 | #FBFAFE | still image |
| Agent message avatar | 30 / 22 | #FFFFFF | still image |

- **Home and laptop have no sphere.** Payash removed it from the greeting; the HANDOFF size table's 84 and 120 don't apply.
- **WebGL limit:** keep at most 3 live spheres. Small avatars must not be WebGL. Use the pre-rendered PNGs in `public/voice-sphere/still-{state}-{white|lavender}.png` (192 px, rendered from the same engine) through a tiny `SphereStill` component.

### C. Call bar
- White card: 1px #E8E4F4 border, soft violet shadow.
- Left to right: sphere 48, "साक्षी AI" over the state word, then the CC outline button, the mic button and the red end button.
- Mic button: violet with a white icon; marigold with a dark icon while listening.

### D. Screen numbers now
1 Welcome · 2 Home · 3 Schemes · 4 Call start (new) · 5 Listening · 6 ReadBack · 7 Door2Result · 8 Demo · 9 Fallback · 10 to 13 Transcript · 14 Laptop.

- The Home call button, the starters and the scheme "पूछें" button all open the call through Call start.
- The Fallback status pill now says "आवाज़ में दिक्कत" (no vendor name for users). The laptop provider pill can still name the vendor.

### E. Affordability verdict: no traffic light
On the afford card (OfferVerdict.dc.html), the 3-light traffic signal is gone. In its place:
- A 46px round badge: ✓ green for आराम से, ! amber for थोड़ा तंग, ✕ red for मुश्किल. Next to it, the verdict line.
- Below that, a 3-step strip (आराम से / थोड़ा तंग / मुश्किल). The current step is filled and outlined in its colour, and the other two are grey.

The same icon set is used in every verdict pill (see Components).

## 0. The one rule
**Voice first.** The user talks to Apna Credit on a call. Typing only appears when voice fails. The transcript view is the same call written down; it is not a separate chat flow.

## 1. Screens and flow
| # | File | What it is |
|---|---|---|
| 1 | Welcome.dc.html | Sphere, headline, the "ऐसे काम करता है" card, privacy line, **शुरू करें** → Home, "पहले डेमो देखें और सीखें" → Demo |
| 2 | Main.dc.html | Home: greeting, 4 starters, government schemes carousel, big call button |
| 3 | SchemeDetail.dc.html | All 8 schemes as a sideways-scrolling chip row, plus a bottom sheet for the selected one |
| 4 | Listening.dc.html | In call: big sphere, status, waveform, CC captions, call controls. Nothing else. |
| 5 | ReadBack.dc.html | In call: read-back card, हाँ सही है / बदलो |
| 6 | Door2Result.dc.html | In call: the cost card (the wow) |
| 7 | Demo.dc.html | Auto-play demo, in the call view style |
| 8 | Fallback.dc.html | Voice failed: type box, quick replies, number keypad |
| 9 | OfferVerdict.dc.html | Transcript view: Le loon? verdict |
| 10 | Options.dc.html | Transcript view: cheapest right path |
| 11 | NextSteps.dc.html | Transcript view: next steps |
| 12 | Safety.dc.html | Transcript view: safety card |
| 13 | DesktopHome.dc.html | Laptop layout of Home |

**Flow:** Welcome → Home. Show Welcome once per browser tab (sessionStorage).

**Removed:**
- Login/OTP, Score and Consent screens.
- ChatBar, and any typing box on Home or in the transcript view.
- The "slot chips orbiting the sphere" on the call screen.

## 2. Home (Main.dc.html)
- **Greeting:** "नमस्ते {name} जी," above the headline **"बताइए, आज आपकी क्या सहायता कर सकते हैं?"** (violet gradient text). There's no sphere next to the greeting.
  - Since there's no login, the name is whatever the user told the agent earlier in this tab. Without a name, show "नमस्ते जी,". Demo mode sets the name to रमेश.
- **Starters:** a 2×2 grid. Each card has an icon chip and a label.

  | Label | Icon | Action |
  |---|---|---|
  | नए लोन की जानकारी चाहिए? | ₹ coin, marigold chip | Starts the call at Door 1 |
  | पुराने लोन के बारे में समझना है। | History clock | Starts the call at Door 2 |
  | सरकारी लोन योजनाओं के बारे में जानें। | Government building | Opens the schemes screen |
  | डेमो वीडियो देखें। | Video frame with play | Opens Demo |

- **Schemes carousel:**
  - Shows the first 3 schemes from data/schemes.json, each card with its own icon (shop, cart, tools).
  - "सब देखें ›" opens the schemes screen.
- **Call button:** a CallButton centred at the bottom.
  - Tapping it starts a call with no door chosen; the agent asks which door.
  - The label bubble above it swaps every 3s between **"कॉल शुरू करें"** and **"एक्सपर्ट से जुड़ें"** (fade or slide). With reduced motion, the label stays as "कॉल शुरू करें".

## 3. CallButton (new component, CallButton.dc.html)
- **Big variant (Home and laptop):**
  - A white label bubble with a small tail.
  - Below it, an 82px circle: radial violet gradient, white phone icon, and 2 soft rings around it.
  - Rings breathe slowly. No motion with reduced motion.
- **Compact variant (transcript view, after the call):** a label bubble on the left ("फिर से कॉल करें") and a 66px circle on the right.

## 4. In call
- **Listening:** follow the screen exactly.
  - Sphere 240px, state listening. The status line ("अपना क्रेडिट सुन रहा है…" or "…बोल रहा है…") sits above the waveform.
  - A CC tag, the Hindi caption (20px), and the English caption (14px) when EN is on.
  - **Delete the "answers orbiting the circle as chips" built in step 1.** The details gathered so far appear only on the read-back card.
- **Call controls:**
  - Left button: "बातचीत" with a speech-bubble icon. It opens the transcript view while the call stays live, and the mini CallBar shows at the bottom.
  - Middle: end call. Right: mute.
- **Typing:** only on the Fallback screen. It appears when STT fails twice, the mic is denied, or no voice provider works.

## 5. Transcript view (screens 9 to 12)
- The header reads **"कॉल की बातचीत"**, with the subtitle **"जो बोला गया, वही यहाँ लिखा है"**.
- Agent lines are plain text; user lines are bubbles tagged "आवाज़"; cards sit inline.
- **While the call is live:** the mini CallBar sits at the bottom.
- **After the call ends:** the compact CallButton "फिर से कॉल करें" replaces it.
- **No text input here.**

## 6. Demo (screen 7)
- Plays the 22-line Ramesh script automatically in the call view style: sphere (speaking), CC captions, progress "लाइन 11 / 22", pause, next line, and "सीधे नतीजे पर जाएँ". **"डेमो बंद करें"** goes back to Home.
- It needs no mic and no keys.
- Every number comes from the live engine. Use pre-generated audio if it's present, otherwise browser TTS, otherwise silent captions.

## 7. Government schemes (screen 3 + data/schemes.json)
- data/schemes.json holds all 8 schemes. Facts were checked on 2026-11-29 against official sources (listed per scheme).
- **Order:** Mudra, SVANidhi, Vishwakarma, PMEGP, Stand-Up India, CGTMSE, Vidyalaxmi, PMAY-U 2.0.
- **Sheet layout:**
  - Icon and name, with the "for whom" tag.
  - "कितना मिल सकता है" table (`tiers`).
  - Info tiles: ब्याज / कौन देता है, or the facts as short rows.
  - The apply line, then the disclaimer "शर्तें बदलती रहती हैं, सरकारी पोर्टल पर जाँचें।"
  - Buttons: **"मुझे मिल सकता है? पूछें"** and **"पोर्टल ↗"** (opens `portal_url` in a new tab).
- **"पूछें":**
  - Starts the call in Door 1 with `schemeId` in the session. The agent asks the usual Door 1 questions.
  - The next-steps card names the scheme's portal and says "बैंक या पोर्टल पर पात्रता पूछिए".
  - **Never promise eligibility.**

## 8. Laptop (DesktopHome.dc.html)
- **Left rail:** बातचीत, नया लोन, पुराना लोन, सरकारी योजनाएँ, डेमो वीडियो, with the same icons as Home. No login chip.
- **Centre:** greeting, headline, 4 starter cards in one row, 3 scheme cards, big CallButton.

## 9. Voice sphere (superseded by v4.1 B)
- Keep it in one component (`VoiceSphere`) so its look can be swapped without touching any screen. Payash is sending a new orbital design soon.
- States: idle, listening, speaking, thinking. Visuals are as in v3 until the new file lands.
