# Design v2 notes (overrides brief section 3 where they differ)

Source: the Claude Design canvas "Apna Credit: app screens (Round 2)", exported here as `*.dc.html`. Read their markup for layout, spacing, colour and copy. Do not serve these files. They load a canvas runtime (`support.js`) that is not in this repo. Every number in them is a placeholder that must come from the engine.

## 1. What changed from v1
- **Colour:** Frivo violet replaces the old dark indigo everywhere. Marigold, the verdict colours and the warm ink stay.
- **Look:** premium and calm, modelled on the best voice products. There is a soft lavender-to-paper background, an animated orb of dots, plain agent text (no bubble), rich inline cards, and a full-screen call view.
- **Onboarding before Home (demo only):** Welcome, then Mobile + OTP, then Credit score, then Home.
- **Two views of one conversation:**
  - **In call** (voice first): orb, slot "constellation", live caption, call controls (Chat / End call / Mute). The current card (read-back or result) takes the stage.
  - **Chat** (the same session as a thread): agent text with an avatar, user voice bubbles labelled "आवाज़", inline cards, and a "बोलना रोकें" pill. The bottom shows the mini call bar while a call is live; otherwise it shows the chat bar (input plus a round **कॉल** button).
  - The **चैट** button switches from the call view to the chat view. The **कॉल** button starts or returns to the call.
- **Laptop layout (≥1024px):** a left rail (बातचीत, नया लोन, पुराना लोन, मेरा स्कोर, डेमो, login chip) and a centred column (orb, gradient headline, 4 suggestion cards in one row, input bar plus Call button). Judges will open localhost on a laptop, so this layout matters.

## 2. Screen list (files in this folder)
| # | File | View | Notes |
|---|---|---|---|
| 1 | Welcome.dc.html | Onboarding | Orb, headline, 3 value lines, **शुरू करें**, "डेमो देखें: रमेश" |
| 2 | Login.dc.html | Onboarding | Mobile number, 6-box OTP prefilled `123456`, DEMO note, skip link to Home |
| 3 | Score.dc.html | Onboarding | Gauge 712 "अच्छा" (DEMO), 3 factors, insight: informal loans don't show in the score |
| 4 | Main.dc.html | Home (mobile) | Orb, gradient headline, 2x2 suggestion cards, provider pill, chat bar |
| 5 | Consent.dc.html | Before the call | "इस कॉल में" 1-2-3, consent line, mic chip, **लिखकर करें** / **कॉल शुरू करें** |
| 6 | Listening.dc.html | In call | Constellation: confirmed slots as chips tied to the orb; missing ones dashed in marigold |
| 7 | ReadBack.dc.html | In call | Agent line, read-back card with dotted leaders, **हाँ, सही है** / **बदलो** |
| 8 | Door2Result.dc.html | In call | Cost card: ₹70 per ₹100 a year, bars, ≈₹1,670 extra, ₹8,360 / 38 days left |
| 9 | Demo.dc.html | In call | Persona strip, EN subtitles on, demo controls |
| 10 | Fallback.dc.html | Chat | Missed hearing, chips, text field, numeric keypad |
| 11 | OfferVerdict.dc.html | Chat | Offer card ₹85, afford card "हाथ थोड़ा तंग" ₹420 / ₹35 / ₹180 |
| 12 | Options.dc.html | Chat | Mudra Shishu "सबसे सही" ≈₹89/day safe; SVANidhi not eligible; comparison rows; ≈₹6,440 saving |
| 13 | NextSteps.dc.html | Chat | Docs checklist, where, time, disclaimer, share/copy, chat bar |
| 14 | Safety.dc.html | Chat | 112, 1930, Sachet |
| 15 | DesktopHome.dc.html | Laptop | Left rail and centred column |
| — | Orb, CallControls, ChatBar, CallBar, Components | Components | States and tokens |

## 3. Tokens (v2)
| Token | Value |
|---|---|
| brand (actions, links, call button) | `#6C46D6` |
| brand-hover / pressed | `#5C36C6` / `#4C2AAE` |
| brand-light | `#7B5AE0` |
| brand-deep (orb gradient end, dark text accents) | `#2E0A56` |
| brand-tint | `#F0EBFC` |
| brand-border | `#DCD3F7` |
| gradient-brand (orb, logo tile, call button) | `linear-gradient(160deg, #7B5AE0 0%, #6C46D6 42%, #2E0A56 100%)` |
| background | `linear-gradient(180deg, #EDE6FC 0%, #F6F1FB 40%, #FBF7F0 100%)` |
| surface / border | `#FFFFFF` / `#E8E4F4` |
| ink / ink-2 / ink-3 | `#1C1A17` / `#5B5549` / `#6F6689` |
| marigold / soft | `#F2A516` / `#FDF1D6` |
| safe | `#15803D` on `#E8F5EC` |
| tight | `#B45309` on `#FEF3E2` |
| risky / cost | `#B91C1C` on `#FDECEC` |
| end call | `#DC3B2F` |
| shadow | tinted with violet ink, for example `0 4px 16px rgba(46,10,86,.08)`; never black |

Fonts stay as committed: Mukta (Devanagari and Latin) and Inter (digits, tabular).

## 4. Orb
A ring of 10 overlapping dots in violet shades with one marigold dot, on a soft radial halo, over a faint dotted field (Home and Welcome).

| State | Animation |
|---|---|
| idle | slow rotation |
| listening | marigold halo and a gentle pulse |
| speaking | violet glow pulse |
| thinking | dots orbit faster; this is the loading state |

Respect `prefers-reduced-motion`. Build it in CSS, with no canvas library.

## 5. Demo onboarding rules (keyless, no network)
- **Login:** the number field is prefilled `98765 43210` and the OTP prefilled `123456`. Verify locally, send no SMS and call no API. Keep the number in memory only.
  - "बिना लॉगिन, सीधे डेमो में जाएँ" skips to Home.
  - Copy on screen: "OTP सिर्फ़ यहाँ स्क्रीन पर डालिए। बातचीत में OTP कभी न बोलें।"
- **Score:** read it from `data/demo-profile.json`, and label it DEMO everywhere. Make no bureau call and name no bureau partner. Fine print says a real score would come with consent from an RBI-regulated credit bureau.
  - `{ "name": "रमेश", "score": 712, "band": "अच्छा", "factors": [["समय पर किस्तें","अच्छा"],["चल रहे बैंक लोन","0"],["सबसे पुराना खाता","3 साल"]] }`
- **Standing rule 5 still holds in the conversation.** The voice and chat flow never accept Aadhaar, PAN, OTP or card numbers. The guardrail still redacts them. The only OTP is the on-screen demo login.
- The score is context only and does not change any engine number.
- Persist nothing except, optionally, "onboarding done" in `localStorage`, so a reload goes to Home.
- Add a small "Start over" link on Home's menu so judges can see onboarding again.

## 6. Flow wiring
**Order of screens:** Welcome, Login, Score, Home, then Consent (for a door card or the call button). Consent leads to the call view; **लिखकर करें** leads to the chat view with the text field focused. The demo card or link leads to demo mode in the call view, with EN subtitles on.

**Call view:**
- The orb sits top centre.
- Slot chips appear as a constellation while capturing.
- The read-back and result cards replace the constellation on the stage.
- A live caption sits above the controls.
- Quick replies appear as pills, for example "हाँ, नया पैसा भी चाहिए".

**Chat view:** the same turns as a thread. Agent text is plain, with an avatar. Cards appear inline.

**Desktop:** the same views inside the centred column, at a max width of about 820px.
