// Noise and empty turns (Phase 5.1 C). Pure.
// A capture that is empty, only punctuation or only hesitation sounds is not a turn: it changes nothing
// and gets no reprompt. Real short answers (हाँ, ना, जी, ठीक, ok, एक, दो and every number) are never noise.

const FILLER_WORDS = new Set([
  "हम्म", "हम", "हूँ", "हूं", "हुँ", "हुं", "अं", "अँ", "उम्म", "उम", "आ", "अ", "ऊं", "ऊँ", "एं",
  "hmm", "hm", "hmmm", "umm", "um", "uh", "uhh", "ah", "aa", "mm", "mmm", "hmm.",
]);

const REAL_SHORT = new Set([
  "हाँ", "हां", "हा", "ना", "नहीं", "नही", "जी", "ठीक", "ok", "okay", "ओके", "एक", "दो", "तीन", "चार", "पाँच", "पांच",
  "छह", "सात", "आठ", "नौ", "दस", "सौ", "haan", "han", "ha", "na", "nahi", "ji", "theek", "thik", "yes", "no",
]);

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[।॥.,!?;:'"…\-–—()[\]{}]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/** Empty, only punctuation, or only hesitation sounds. */
export function isNoiseText(text: string): boolean {
  const ws = words(text);
  if (!ws.length) return true;
  return ws.every((w) => FILLER_WORDS.has(w) && !REAL_SHORT.has(w));
}

/** हाँ, ना, जी, ठीक, ok, small number words or any digit. */
export function isRealShortAnswer(text: string): boolean {
  if (/\d/.test(text)) return true;
  const ws = words(text);
  return ws.length > 0 && ws.length <= 3 && ws.some((w) => REAL_SHORT.has(w));
}

/** Minimum speech in a recording for it to count as a turn, unless it reads as a real short answer. */
export const MIN_TURN_SPEECH_MS = 250;

/** Not a turn: noise text, or under 250 ms of speech that is not a real short answer. */
export function notATurn(text: string, speechMs?: number): boolean {
  if (isNoiseText(text)) return true;
  if (speechMs !== undefined && speechMs < MIN_TURN_SPEECH_MS) return !isRealShortAnswer(text);
  return false;
}
