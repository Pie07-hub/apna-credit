# Design v3 notes (read after DESIGN_V2_NOTES.md; where they disagree, v3 wins)

## 1. What changed from v2
- **No credit score screen** and no PAN or bureau step. Our users mostly have informal loans, which a bureau doesn't see. Delete anything Score-related: `data/demo-profile.json` keeps only the name.
- **No separate "before the call" screen.** Its content (how it works plus consent) moved into the first onboarding screen. Tapping a starter card or the **कॉल** button goes straight into the call view. The browser asks for mic permission on that first tap, which is fine because consent was already given on Welcome.
- **Onboarding is now:** Welcome (with "ऐसे काम करता है" and consent) → Mobile + OTP (demo) → Home.
- **Home** has a greeting (**"नमस्ते रमेश जी," / "आज आपकी क्या मदद करें?"**), the same 4 starters, and a new **सरकारी लोन योजनाएँ** (government loan schemes) carousel.
- **New voice visual (the "sphere")** replaces the ring of dots everywhere. It is a glossy violet sphere with a marigold ₹ inside, surrounded by 3 thin concentric rings.

## 2. Screens (files in this folder)
| # | File | Notes |
|---|---|---|
| 1 | Welcome.dc.html | Sphere, headline, the "ऐसे काम करता है" card (1 कॉल बटन दबाइए, 2 लोन की बात बताइए, 3 असली खर्च और सस्ता रास्ता पाइए), consent line, **शुरू करें**, "पहले डेमो देखें" |
| 2 | Login.dc.html | Demo OTP as in v2, no step dots. **आगे बढ़ें** and the skip link both go to Home. |
| 3 | Main.dc.html | Greeting, 4 starters (2x2), schemes carousel (cards 214px wide, scrolls sideways), chat bar |
| 4 | SchemeDetail.dc.html | Scheme chips (all 6) plus a bottom sheet for the selected scheme: amount tiers, interest, where to apply, documents, **मुझे मिल सकता है? पूछें**, and a **पोर्टल** link |
| — | Listening / ReadBack / Door2Result / chat screens | Unchanged from v2, except the sphere replaces the orb |
| 15 | DesktopHome.dc.html | Greeting, starters, a schemes row of 3 cards, and a rail item **सरकारी योजनाएँ** (replaces मेरा स्कोर) |

## 3. The sphere (component `VoiceSphere`, replaces Orb)
- **Sphere:** 58% of the component size. Fill it with `radial-gradient(circle at 32% 28%, #C9B8F8 0%, #8E6BE8 26%, #6C46D6 52%, #4C2AAE 78%, #2E0A56 100%)`.
  - Add a soft white highlight at top-left for gloss.
  - Put a marigold `#F7C55A` ₹ (Inter 800) in the centre, at 42% of the sphere's size.
- **Rings:** 3 concentric rings at 100%, 84% and 70% of the size, each 1.5px, with very light fills.

| State | Look |
|---|---|
| idle | violet rings at 10/16/24% opacity; a slow 6s "breathing" scale of 1 to 1.03 |
| listening | marigold rings plus a 4px marigold halo on the sphere. The rings ripple outward every 1.6s, and the ring scale follows mic level if easy. |
| speaking | violet glow pulse on the sphere and stronger violet rings |
| thinking | the middle ring is dashed and rotates; this is the loading state |

Respect `prefers-reduced-motion` (no movement, colours only). Use pure CSS, no library.

| Where | Size |
|---|---|
| Welcome | 150 |
| Home | 84, beside the greeting |
| Call view | 170 |
| Call header | 48 |
| Laptop | 120 |

## 4. Greeting
- The name comes from the demo login (`रमेश`). If the user skipped login, show "नमस्ते जी,".
- The headline uses a violet gradient text: "आज आपकी क्या मदद करें?"

## 5. Government schemes: `data/schemes.json`
Show the first 3 on Home and all 6 on the schemes screen. These are facts in our own words. Mark each one `source_status: "verify"` with `last_checked: "2026-11-28"`. Always show: "शर्तें बदलती रहती हैं, सरकारी पोर्टल पर जाँचें।"

| id | name_hi | for_hi | line_hi | Key facts for the detail sheet | Official URL |
|---|---|---|---|---|---|
| pm_mudra | पीएम मुद्रा योजना | दुकान और छोटे काम | बिना गारंटी लोन, ₹20 लाख तक, चार श्रेणियों में | शिशु ₹50,000 तक · किशोर ₹50,000 से ₹5 लाख · तरुण ₹5 से ₹10 लाख · तरुण प्लस ₹10 से ₹20 लाख (पिछला तरुण लोन समय पर चुकाया हो). No collateral. Interest set by the bank. Apply at your bank or the JanSamarth portal. | https://www.mudra.org.in |
| pm_svanidhi | पीएम स्वनिधि | ठेला, रेहड़ी वाले | छोटा लोन, समय पर भरें तो अगला बड़ा, ब्याज सब्सिडी | Tranches ₹15,000, ₹25,000, ₹50,000; 7% a year interest subsidy on timely repayment; cashback on digital payments | https://pmsvanidhi.mohua.gov.in |
| pm_vishwakarma | पीएम विश्वकर्मा | कारीगर, शिल्पकार | ₹3 लाख तक, 5% ब्याज, साथ में ट्रेनिंग | Up to ₹3 lakh in two tranches at a concessional 5%; collateral-free; skill training and a toolkit incentive | https://pmvishwakarma.gov.in |
| pmegp | पीएमईजीपी | नया काम शुरू करने वाले | प्रोजेक्ट लागत पर 15 से 35% सब्सिडी | Credit-linked subsidy for a new manufacturing or service unit, run by KVIC | https://www.kviconline.gov.in/pmegpeportal |
| stand_up_india | स्टैंड-अप इंडिया | SC/ST और महिला उद्यमी | ₹10 लाख से ₹1 करोड़, नया उद्यम | A bank loan for a new (greenfield) enterprise | https://www.standupmitra.in |
| cgtmse | सीजीटीएमएसई | छोटे उद्यम | सरकारी गारंटी, बिना कोलैटरल लोन | A government guarantee that lets banks lend to micro and small enterprises without collateral | https://www.cgtmse.in |

**"मुझे मिल सकता है? पूछें"** starts the call in Door 1 (naya), with purpose business and the scheme id in the session. The machine handles it like a normal Door 1. The recommender already covers Mudra and SVANidhi; for the other schemes, the next-steps card shows that scheme's portal link and says "बैंक या पोर्टल पर पात्रता पूछिए". The app never promises eligibility.

## 6. Unchanged
The call view, chat view, cards, tokens, the demo, fallbacks and the safety card stay exactly as in v2.
