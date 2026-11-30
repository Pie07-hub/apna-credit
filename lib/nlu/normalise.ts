// Normalise Hindi, Hinglish, Roman Hindi and Devanagari before parsing (brief 5.4).
// The same function is applied to every lookup table, so spellings meet in the middle.

const DEVA_DIGITS = "०१२३४५६७८९";
const DEVANAGARI = /[ऀ-ॿ]/;
const NUKTA = /़/g;
const CHANDRABINDU = /ँ/g;

/** Devanagari digits to ASCII digits. */
export function asciiDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)));
}

/** Normalise one word: lowercase; drop the nukta and treat chandrabindu as anusvara; collapse Roman spellings. */
export function normWord(word: string): string {
  let w = word.toLowerCase();
  if (DEVANAGARI.test(w)) {
    w = w.normalize("NFD").replace(NUKTA, "").replace(CHANDRABINDU, "ं").normalize("NFC");
    return w;
  }
  return w
    .replace(/a{2,}/g, "a")
    .replace(/e{2,}/g, "i")
    .replace(/o{2,}/g, "u")
    .replace(/i{2,}/g, "i")
    .replace(/u{2,}/g, "u")
    .replace(/z/g, "j")
    .replace(/w/g, "v");
}

const CURRENCY = new Set(
  ["₹", "rs", "rs.", "inr", "rupaye", "rupaiye", "rupiya", "rupaiya", "rupees", "rupee", "rupay", "rupye", "rupe", "रुपये", "रुपए", "रुपया", "रुपैया", "रूपये", "रु", "रु."].map(
    (w) => normWord(w),
  ),
);

export interface Token {
  /** The word as typed or heard (punctuation removed). */
  raw: string;
  /** Normalised form used for every lookup. */
  norm: string;
  /** True when punctuation (comma, full stop, danda) followed this word. Number phrases end here. */
  brk?: boolean;
  /** A currency word or ₹ was right before or after this word ("₹1", "1 रुपये"). */
  money?: boolean;
}

/** Split text into normalised tokens. Currency words are dropped; "20,000" becomes "20000". */
export function tokenize(text: string): Token[] {
  let s = asciiDigits(text);
  s = s.replace(/(\d),(?=\d)/g, "$1"); // 20,000 -> 20000 (also 1,50,000)
  s = s.replace(/₹/g, " ₹ ");
  s = s.replace(/%/g, " pratishat ");
  s = s.replace(/(\d)\.(\d)/g, "$1\u0000$2"); // protect decimals
  s = s.replace(/[।|,.!?;:]+/g, " \u0001 "); // sentence breaks, kept as a flag on the previous token
  s = s.replace(/["“”‘’'()\[\]{}\/\\—–-]+/g, " ");
  s = s.replace(/\u0000/g, ".");
  // "220roz" or "rs220" style joins
  s = s.replace(/(\d)([a-zA-Zऀ-ॿ]{2,})/g, (m, d: string, w: string) => (/^k$/i.test(w) ? m : `${d} ${w}`));
  s = s.replace(/\b(rs|inr)(\d)/gi, "$1 $2");
  const tokens: Token[] = [];
  let moneyNext = false;
  for (const raw of s.split(/\s+/)) {
    if (!raw) continue;
    if (raw === "\u0001") {
      if (tokens.length) tokens[tokens.length - 1].brk = true;
      moneyNext = false;
      continue;
    }
    const norm = normWord(raw);
    if (CURRENCY.has(norm)) {
      const last = tokens.at(-1);
      if (last && !last.brk) last.money = true;
      moneyNext = true;
      continue;
    }
    tokens.push(moneyNext ? { raw, norm, money: true } : { raw, norm });
    moneyNext = false;
  }
  return tokens;
}

/** Whole-text normal form: tokens joined by single spaces. */
export function normalise(text: string): string {
  return tokenize(text)
    .map((t) => t.norm)
    .join(" ");
}

/** A set of normalised words, for cue lookups. */
export function lexicon(...words: string[]): Set<string> {
  return new Set(words.map(normWord));
}

/** Normalised phrase (several words) for substring matching against normalise(text). */
export function phrase(p: string): string {
  return p
    .split(/\s+/)
    .map(normWord)
    .join(" ");
}

/** True when the normalised text contains any of the phrases as whole words. */
export function hasPhrase(normText: string, phrases: string[]): boolean {
  const padded = ` ${normText} `;
  return phrases.some((p) => padded.includes(` ${phrase(p)} `));
}
