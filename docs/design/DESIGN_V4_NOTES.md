# Apna Credit design v4 (final for build)

Read this first. Where it disagrees with DESIGN_V2_NOTES.md or DESIGN_V3_NOTES.md, **v4 wins**. Tokens, card designs and copy rules from v2 still apply.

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

## 9. Voice sphere
- Keep it in one component (`VoiceSphere`) so its look can be swapped without touching any screen. Payash is sending a new orbital design soon.
- States: idle, listening, speaking, thinking. Visuals are as in v3 until the new file lands.
