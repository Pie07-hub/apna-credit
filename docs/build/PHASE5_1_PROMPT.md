# Phase 5.1: speed and stage mode (finale, 13 Dec)

Apna Credit is in the Scaler × Wispr Flow finale. Sakshi will run live on stage in a noisy hall, and judges may try it on their own phones. The core flows are correct. This phase makes every turn feel fast, makes the app safe with a stage mic and speaker, and stops noise being read as an answer.

**Time box:** 3 hours. Work on main. Run the gates, push when green without waiting, create and push the tag `v1.1-finale-5.1` (leave `v1.0-round2` where it is), check that the Vercel deploy is Ready in bom1, and send a short report.

**Rules that still hold**
- Never open, print or copy `.env.local`. Never log a key.
- The app must start and run with no keys.
- Never log what users say. The new timing logs below hold numbers and ask types only.
- The maths stays in code. Don't change any calculation, template wording or flow except where this file says so.
- Every Phase 4.x behaviour must still pass: the 30-call stress suite, replays of Calls A to G and the Phase 4.5 lender tests.

## A. Speed

**Target, measured on the live site:** from the user's last word to Sakshi's first audio, 1.5 s or less after a short answer (a number, yes/no, a choice) and 2.5 s or less after a long turn. Today it's about 3 to 4 seconds.

### A1. Measure first
- Per turn, record: `endWait` (silence wait before the turn ended), `stt`, `understand` (0 if skipped), `ttsFirstByte` (0 on a cache hit), `lead`, and `total` from the last speech sample to the first audio.
- In development, show the timings in the Copy transcript output, plus the median per answer type.
- In production, log one line per turn: `[timing] ask=<ask> type=<answerType> endWait=… stt=… understand=… tts=… total=… cache=<hit|miss> filler=<0|1>`. Numbers and ask names only, never text. Put it behind `LOG_TIMINGS` (default `true`) and add it to `.env.example` and the README table.

### A2. Adaptive end of turn
- `SILENCE_MS` depends on the expected answer type (`answerType(session.ask)`):

  | Answer type | Silence wait |
  |---|---|
  | `yes_no` | 700 ms |
  | `amount`, `count`, `frequency`, `period_only`, `multi_select` | 900 ms |
  | `amount_with_period` | 1100 ms |
  | `free_text`, and no question pending | 1200 ms |

- Apply it to both capture paths (Sarvam recording and browser Web Speech). Keep `OPEN_SILENCE_MS` (3000 ms) when the words so far end on और / तो / कि / मतलब / अ / फिर.
- **Late merge:** if the user starts speaking again before Sakshi's reply audio has started, cancel the in-flight reply and treat both parts as one turn (concatenate the text, or record a second chunk and send both). Shorter waits must never cut a slow speaker off mid-number. Test: "मैंने… (1.5 s pause) …पचास हज़ार लिए थे" gives ₹50,000, not a miss.

### A3. Instant acknowledgment
- If the reply's first audio isn't ready 700 ms after the turn ends, play a short cached filler: "जी।", "अच्छा।", or "जी, एक सेकंड।" (the last only when `understand` is running). Never the same filler twice in a row. Never on the greeting, after a confirm tap, or when the reply is already ready.
- Fillers must not trigger the barge-in detector and must not appear in captions or the transcript.

### A4. Pre-rendered voice for fixed lines (speed and credits)
- Add `scripts/prerender-voice.ts` (an npm script `voice:prerender`). It:
  1. Collects every fixed sentence. That means the speech chunks (`speechChunks`) of every `line()` in `lib/dialogue/templates.hi.ts` with no interpolated value, plus the fillers above and the line "जी, मैं सुन रही हूँ। बोलिए।".
  2. Prints the sentence count and total characters, then **stops unless total ≤ 12,000 or `--yes` is passed**.
  3. Calls ElevenLabs with exactly the voice, model, settings and speed `/api/tts` uses, at the default speed only.
  4. Writes `public/voice/<sha1(speak|voiceId|modelId|speed)>.mp3` and `public/voice/manifest.json`.

  It reads keys from `.env.local` without printing them. Run it once and commit the files. Keep the folder under 5 MB, using `mp3_44100_64` for these files.
- **Speaker:** before calling `/api/tts`, look the sentence up in the manifest. On a hit, play the static file through the same `<audio>` element and playback analyser, so the sphere still moves. Use the cache only when the TTS provider is ElevenLabs, so voices never mix. Skip it when "धीरे बोलिए" has slowed the voice.
- **Demo screen backup:** extend the script with `--demo` to render Sakshi's lines from `public/audio/README.md` into `public/audio/`, in her voice.
  - Ramesh's lines are optional. Render them only if `RAMESH_VOICE_ID` is set in `.env.local`. Otherwise skip them.
  - Change the Demo screen rule: today it plays files only when all 34 are present. Instead, play every line that has a file, and show any line without one as captions only, with no browser voice. Sakshi's lines must never use the browser voice when her files exist.

  The in-app demo must then play Sakshi's real voice with no keys and no provider calls.

### A5. Faster second opinion
- `wantsSecondOpinion` stays false when the rules filled exactly the asked slot with a plausible value and the turn has no negation, correction, door-switch or why words. Long turns that the rules read cleanly no longer wait for the LLM.
- When it does run: 2,500 ms cap for the second opinion (the rules' reading stands on timeout) and 4,000 ms for a rules miss. Start the filler (A3) while it runs.

### A6. Warm start
- Add a cheap `GET ?warm=1` (204, no provider call) to `/api/stt`, `/api/tts` and `/api/understand`.
- The Home screen calls the three once on load and again when the call button is pressed, so the first turn never pays a cold start.
- The greeting plays from the static cache.

## B. Stage mode

- `?stage=1` turns it on and remembers it in localStorage. `?stage=0` turns it off. A small "मंच" badge shows on the call screen while it's on.
- **Tap to talk:**
  - The mic never opens by itself after Sakshi speaks. The big mic button shows "बोलने के लिए दबाइए".
  - One tap opens the mic. The turn ends on the adaptive silence wait (A2) or a second tap.
  - Voice barge-in is off. A tap on the sphere or the stop control interrupts her.
- **Bigger text:** captions 1.4× larger and English subtitles on by default, for projectors and non-Hindi judges.
- Everything else is the same as normal mode: flows, cards, numbers.
- Normal mode is unchanged: hands-free, with voice barge-in.

## C. Noise and empty turns

- **Not a turn:** a capture that comes back empty, is only punctuation, is only fillers (हम्म, हूँ as a filler, अं, उम्म, आ, hmm, umm, uh), or has under 250 ms of speech. It changes nothing in the session and gets no reprompt. Re-listen once, silently.
- A second empty turn in a row gets "जी, मैं सुन रही हूँ। बोलिए।" (cached).
- Real short answers are never dropped: हाँ, हां, ना, नहीं, जी, ठीक, ok, एक, दो and every number.
- "मतलब हाँ, या नहीं?" may follow only real words that aren't a yes or a no. Never an empty or noise turn.
- **Regression:** the 30 Nov demo glitch, where she said "मतलब हाँ, या नहीं?" right after the profile permission question with no user words, must not happen.

## D. Voice credit guard

- `/api/tts` keeps a best-effort, in-memory count of characters per IP per UTC day. Over `TTS_DAILY_CHARS_PER_IP` (default 15,000) it returns 429 `{ error: "budget" }`.
- The browser then switches that call to the browser voice quietly. No error screen.
- Static cache hits don't count.
- `/api/health` reports `voiceCache: <number of cached lines>`.

## E. Tests and ship

- **New tests:**
  - Silence wait per answer type
  - Late merge
  - Empty and filler turns (and real short answers kept)
  - Manifest lookup, hit and miss
  - The stage flag: no auto-listen, no voice barge-in
  - The budget 429 falling back to the browser voice
  - Warm routes
  - Fillers never in captions
- **Gates:** all tests, tsc, lint, `npm run build`, a keyless start (`/api/health` shows "key not set" and the home screen renders).
- **Report, 8 lines:**
  - What changed
  - The number of cached lines and the folder size
  - Credits the prerender used
  - Measured server-side `stt`, `understand` and `tts` medians from a local run, if available
  - The new tag and deploy status
  - Anything you couldn't do
