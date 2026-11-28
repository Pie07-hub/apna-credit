@AGENTS.md

# Apna Credit

Hindi-first voice helper for small shopkeepers and vendors: it tells the user what a loan really costs, whether they can afford it, and the cheapest formal option to ask a bank about. It never lends.
One core flow ("Loan check") with two doors: Door 1 "Naya loan chahiye" (Le loon?) and Door 2 "Purana loan chal raha hai".
Stack: Next.js 16 App Router, React 19, TypeScript 5, Tailwind CSS 4, Vitest, Node 24, one Docker service. No database, no login.
`lib/finance`, `lib/nlu`, `lib/recommend` and `lib/dialogue` are pure TypeScript with zero runtime deps and no Next.js imports.
Full spec: `docs/BUILD_BRIEF.md`. Gate checks: `npm test`, `npm run secrets-check`, `docker compose up --build` with no `.env`.

## Standing rules (always in force)

1. **The LLM talks, code calculates.** Every rupee, rate and percentage on screen or in speech comes from `lib/finance`. Templates, or the optional LLM, only place engine fields into sentences. A digit post-check rejects any reply containing a number not in the engine output or the confirmed slots, then falls back to the template.
2. **Nothing computes until a clear "haan"** (or the Haan button). Read back every money number first, and ask one question at a time.
3. **The app never lends, never sells, never applies and never promises approval.** Banned: "pakka milega", "guaranteed", "approve ho jayega", "main loan dilwa dunga". Use: "mil sakta hai", "poochiye", "faisla aapka". Never recommend a private lender or an app; informal and app loans appear only as "sirf tulna ke liye".
4. **Zero keys must work.** `docker compose up --build` with no `.env` starts and shows the main screen. Both doors complete by text, browser voice and demo mode. Without keys, API routes return HTTP 503 `{"error":"key not set"}` and the UI degrades instead of crashing.
5. **Privacy.** No audio stored anywhere. Transcripts live in browser memory for the session only. Mic permission only after consent. Never ask for or keep Aadhaar, PAN, bank account, OTP or card numbers.
6. **Sample rates only.** Every rate that is not the user's own is a sample: "Sample rate, bank se pakka karein", spoken with "lagbhag". Rates live in `data/options.json` with `last_checked` and `source_status`.
7. **Hindi first.** Input: Hindi, Hinglish, Roman Hindi, Devanagari and digits, mixed. Output: spoken Hindi; Devanagari captions with digit amounts (₹8,360); an English subtitle toggle.
8. **Speak the way users count.** Cost is "har sau rupaye pe saal ka lagbhag ₹70". Instalments per day ("roz lagbhag ₹89"). Affordability is "har ₹100 kamaai mein se ₹35". Say "pratishat" only if asked; cards may show "(≈70% saalana)" in small text.
9. **Show numbers as text, use voice for coaching.** Every spoken number also appears on a card. At most three short sentences per turn, respectful "aap" and "ji", no shame language.
10. **The basics are never optional:** starter prompts, a loading state, a consent step, a preloaded demo, a backup when live voice fails (text box plus demo), and no key ever reaches the browser.

## House rules

- No em dashes in user-facing copy, README, comments or commit messages.
- Do not invent traction, users, partners, lender rates or testimonials.
- Small, frequent, imperative commits. Never commit secrets; run `npm run secrets-check` before pushing.
- Never use `NEXT_PUBLIC_*` for anything key-related.
