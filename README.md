# Apna Credit

Apna Credit is a Hindi-first voice helper for small shopkeepers and street vendors. You talk to Sakshi, its AI loan expert, the way you would on a phone call. She works out what a loan really costs per ₹100 a year, whether the instalments fit your daily earnings, and the cheapest safe formal option to ask a bank about, such as a loan against an FD, a bank gold loan or a Mudra or SVANidhi loan. **Apna Credit never lends money.** It never applies on your behalf and never promises approval.

**बोलकर जानिए: loan का असली खर्च, हाथ तंग तो नहीं होगा, और सबसे सस्ता सही रास्ता।**

Built for Scaler x Wispr Flow Build Out Loud, Round 2 (27 to 30 Nov 2026). Theme: livelihoods and small business.

## Quick start (about 60 seconds)

```bash
git clone https://github.com/Pie07-hub/apna-credit.git
cd apna-credit
docker compose up --build
```

Open http://localhost:3000. No `.env` file is needed.

- **With no keys** the whole app works on browser speech: Chrome or Edge listen through the Web Speech API (hi-IN) and speak with a Hindi browser voice. Other browsers can type.
- **With keys** (server side only) Sarvam Saaras v4 listens and ElevenLabs speaks as Sakshi. If a provider fails during a call, the app falls back to the browser and keeps listening by voice.
- Under `npm run dev`, a pill on Home shows which voice providers are live. Production builds hide it.

Without Docker: `npm ci && npm run dev` (Node 24).

## Try this

1. **Demo, no mic:** tap "डेमो वीडियो देखें". Ramesh's loan from Pappu bhai sounds like "दस सैकड़ा" but costs about ₹70 per ₹100 a year; then an app's offer is checked and a cheaper Mudra Shishu loan is found. Every number comes from the engine, not from a language model.
2. **Your own call:** tap the call button, allow the mic, and say "मुझे एक पुराने loan के बारे में बात करनी है", then "पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ, बासठ दिन दे चुका हूँ".
3. **Talk over her:** with headphones, start speaking while Sakshi talks and she stops to listen. Tapping the sphere always stops her.

## Environment variables

All optional. Copy `.env.example` to `.env.local` (never commit it). Keys are read only on the server, at request time; none reaches the browser.

| Name | Required? | Default | What it does |
|---|---|---|---|
| `SARVAM_API_KEY` | No | (empty) | Sarvam Saaras v4 speech-to-text, and the Sarvam LLM helper when `LLM_PROVIDER=sarvam` |
| `LLM_PROVIDER` | No | `none` | `sarvam` turns on the optional understanding helper (`/api/understand`), used only when the rules miss |
| `SARVAM_LLM_MODEL` | No | `sarvam-105b-conversations` | Model for the helper. It only classifies and extracts; it never writes Sakshi's words |
| `ELEVENLABS_API_KEY` | No | (empty) | ElevenLabs text-to-speech. Give the key the `voices_read` permission so the voice's own settings are kept |
| `ELEVENLABS_VOICE_ID` | No | (empty) | The ElevenLabs voice for Sakshi |
| `ELEVENLABS_MODEL_ID` | No | `eleven_flash_v2_5` | ElevenLabs model |
| `ELEVENLABS_SPEED` | No | `0.94` | Speaking speed, clamped to 0.88 to 1.0 |
| `BARGE_IN` | No | `true` | Interrupt Sakshi by talking over her (best with headphones). `false` leaves only the tap |
| `DEMO_MODE` | No | `true` | Reported by `/api/health` |
| `LOG_TRANSCRIPTS` | No | `false` | `true` logs speech-to-text results on the server, for local debugging only |
| `LOG_TIMINGS` | No | `true` | One `[timing]` line per turn in the server log: latency numbers and the question's name only, never words |
| `TTS_DAILY_CHARS_PER_IP` | No | `15000` | Voice credit guard: live TTS characters per IP per UTC day before `/api/tts` answers 429 and the browser voice takes over. Cached lines do not count |
| `RAMESH_VOICE_ID` | No | (empty) | Only for `npm run voice:prerender -- --demo`: renders Ramesh's demo lines too |

`/api/health` reports only whether each provider is configured, never a key.

## Stage mode and the voice cache

- **Stage mode:** open the app with `?stage=1` (remembered on that device; `?stage=0` turns it off). The mic opens by itself 300 ms after Sakshi finishes, so the hall speaker's tail is not picked up. Talking over Sakshi does not interrupt her (a tap does), captions are 1.4x larger and English subtitles start on. For a very loud hall, `?ptt=1` brings back tap to talk ("बोलने के लिए दबाइए"), remembered on the device; `?ptt=0` turns it off.
- **Voice cache:** `npm run voice:prerender` renders every fixed line in Sakshi's ElevenLabs voice into `public/voice/` (committed). The app plays those files instead of calling `/api/tts`, but only while the live voice, model and speed match the render (`/api/health` shows `voiceCache`). It prints the size first and stops above 12,000 characters unless given `--yes`. `-- --demo` renders the Demo screen's lines into `public/audio/`.

## Tests

```bash
npm test                                      # Vitest: engine, parser, conversation, routes
npx tsc --noEmit                              # types
npm run lint                                  # ESLint
npm run secrets-check                         # no keys in tracked files
docker compose --profile test run --rm test   # the same tests inside Docker
```

The tests replay real test calls (for example "हाँ, मेरे पास है दोनों।" or a question about Mudra in the middle of the earnings question) and the full 34-line demo.

## How the voice works

```mermaid
flowchart LR
  U((User)) -->|speech| STT{Speech to text}
  STT -->|key set| SV[Sarvam Saaras v4]
  STT -->|no key or failure| WS[Browser Web Speech hi-IN]
  STT -->|no mic| TX[Text box and chips]
  SV --> R[Rules: lib/nlu and lib/dialogue]
  WS --> R
  TX --> R
  R -->|rules missed| LLM[Sarvam LLM helper: classify and extract, validated]
  LLM --> R
  R --> E[Engine: lib/finance and lib/recommend]
  E --> T[Templates: every word Sakshi says]
  T --> TTS{Text to speech}
  TTS -->|key set| EL[ElevenLabs]
  TTS -->|no key or failure| BS[Browser speechSynthesis]
  TTS -->|no Hindi voice| CAP[Captions only]
```

- The conversation runs in the browser as a pure reducer. Server routes exist only to keep keys secret.
- A provider that answers 401, 402, 403, 429 or 5xx, or takes over 6 seconds, is dropped for the rest of the call and the next one takes over.
- Every number Sakshi says is checked against the engine's output before it is spoken.

## Privacy

- No audio is stored anywhere. A recording is sent once for transcription and dropped.
- Transcripts stay in the browser for the current call only. Server logging of transcripts is off by default.
- Sakshi never asks for Aadhaar, PAN, OTP, card or bank account numbers. If one is said, it is removed from captions and the session.

## Data sources

Every rate is a **sample** for comparison, not a quote: "सैंपल रेट, बैंक से पक्का करें". Sources and check dates live in `data/options.json` and `data/schemes.json`.

| Option | Sample rate (per ₹100 a year) | Source | Last checked |
|---|---|---|---|
| Loan against FD | 7.25 (SBI deposit rate 6.25 + 1) | [SBI loan against FD](https://sbi.co.in/web/yono/loan-against-fixed-deposit) | 2026-11-29 |
| Mudra Shishu, Kishore | 9 to 12 | [Mudra](https://www.mudra.org.in/) | 2026-11-28 |
| PM SVANidhi | 12, with 7 interest subsidy on timely repayment | [PM SVANidhi](https://pmsvanidhi.mohua.gov.in/) | 2026-11-28 |
| Bank gold loan | 9 to 10; loan-to-value 85 / 80 / 75 percent by size | [RBI gold and silver lending directions, 2025](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12859) | 2026-11-29 |
| Bank or NBFC unsecured | 10 to 15 | [SBI personal loan rates](https://sbi.co.in/web/interest-rates/interest-rates/loan-schemes-interest-rates/personal-loans-schemes) | 2026-11-29 |
| Government schemes (8) | Limits and facts only | Official scheme portals, listed per scheme | 2026-11-29 |

## Limits

- Hindi and Hinglish only.
- One running loan and one offer per conversation.
- Sample rates, not live quotes.
- Not a lender, and not a replacement for a bank or a credit counsellor.

## Third-party

Apna Credit's own code is MIT. It uses these third-party pieces:

| What | Version | Licence | Use |
|---|---|---|---|
| Mukta font (Ek Type) | Latin and Devanagari, 400 / 600 / 700 | SIL OFL 1.1, `app/fonts/OFL-Mukta.txt` | Hindi and Latin text, bundled locally |
| Inter font (The Inter Project Authors) | Latin, 400 / 600 / 700 | SIL OFL 1.1, `app/fonts/OFL-Inter.txt` | Numbers and Latin UI text, bundled locally |
| Next.js | 16.4.6 | MIT | App framework and API routes |
| React, React DOM | 19.3.0 | MIT | UI |
| server-only | 0.0.1 | MIT | Keeps key-reading modules off the client |
| Tailwind CSS | 4.3.3 | MIT | Styling (build time) |
| TypeScript | 5.9 | Apache-2.0 | Types (build time) |
| Vitest | 5.1 | MIT | Tests (dev only) |
| tsx | 4 | MIT | Runs `scripts/prerender-voice.ts` (dev only) |
| ESLint, eslint-config-next | 9 / 16.4.6 | MIT | Lint (dev only) |

The fonts are bundled so the Docker build never needs a font CDN; see `NOTICE`.

Optional services, used only when their keys are set on the server: [Sarvam AI](https://www.sarvam.ai/) (Saaras v4 speech-to-text and the understanding helper) and [ElevenLabs](https://elevenlabs.io/) (text-to-speech). Their use is under each provider's own terms. Rates and scheme facts come from the public pages listed under Data sources.

## Licence

MIT. Copyright (c) 2026 Payash Gaur. See `LICENSE`, and `NOTICE` for the bundled fonts.
