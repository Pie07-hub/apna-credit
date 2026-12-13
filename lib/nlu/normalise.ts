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

// Phase 5.2 F1: speech-to-text sometimes glues two words into one ("सेपाँच", "पचासभरता", "थासमूह",
// "सौफ़ीस", "लिएथे"). A Devanagari token that is not itself a known word is split when every part is
// one: a number word, a word in any of the parser's lexicons, or a short joining word. "सौदा" and
// "एकदम" stay whole because "दा" and "दम" are not known words.
const NUMBER_WORDS = new Set<string>();
const KNOWN_WORDS = new Set<string>();
const GLUE_WORDS = ["से", "का", "की", "के", "को", "में", "था", "थी", "थे", "है", "हैं", "तक", "हूँ", "हूं", "लिए", "लिये", "देना", "भरना", "जी", "भाई", "सेठ", "ऐप"];

export function registerNumberWords(words: Iterable<string>) {
  for (const w of words) NUMBER_WORDS.add(normWord(w));
}

const GLUE_SET = new Set(GLUE_WORDS.map(normWord));
/** Letters (consonants and full vowels), not signs: "ना" has one, "पचास" three. */
const letters = (w: string) => (w.match(/[\u0904-\u0939\u0958-\u0961]/g) ?? []).length;
/** A part may be a one-letter word only if it is a joining word, so "जीना" never splits as "जी" + "ना". */
const known = (w: string) => {
  const n = normWord(w);
  if (letters(w) < 2 && !GLUE_SET.has(n) && !NUMBER_WORDS.has(n)) return false;
  return NUMBER_WORDS.has(n) || KNOWN_WORDS.has(n) || GLUE_SET.has(n);
};
const wholeKnown = (w: string) => KNOWN_WORDS.has(normWord(w)) || NUMBER_WORDS.has(normWord(w));

/** "सेपाँच" -> ["से", "पाँच"], "एकलाखपचास" -> ["एक", "लाख", "पचास"]; anything else as it is. */
function splitGlued(raw: string, depth = 0): string[] {
  if (raw.length < 4 || !/^[ऀ-ॿ]+$/.test(raw) || wholeKnown(raw)) return [raw];
  // Never split inside a vowel sign or virama: a part must start with a full letter.
  for (let i = 2; i <= raw.length - 2; i++) {
    const head = raw.slice(0, i);
    const tail = raw.slice(i);
    if (/^[\u093E-\u094D\u0951-\u0957\u0962\u0963\u0901-\u0903\u093C]/.test(tail)) continue;
    if (!known(head)) continue;
    if (known(tail)) return [head, tail];
    if (depth < 2) {
      const rest = splitGlued(tail, depth + 1);
      if (rest.length > 1) return [head, ...rest];
    }
  }
  return [raw];
}

export interface Token {
  /** The word as typed or heard (punctuation removed). */
  raw: string;
  /** Normalised form used for every lookup. */
  norm: string;
  /** True when punctuation (comma, full stop, danda) followed this word. Number phrases end here. */
  brk?: boolean;
  /** A currency word or ₹ was right before or after this word ("₹1", "1 रुपये"). */
  money?: boolean;
  /** A currency word came right after this word ("220 रुपये"). A number ends there. */
  cur?: boolean;
}

/** Split text into normalised tokens. Currency words are dropped; "20,000" becomes "20000". */
export function tokenize(text: string): Token[] {
  let s = asciiDigits(text);
  s = s.replace(/(\d),(?=\d)/g, "$1"); // 20,000 -> 20000 (also 1,50,000)
  s = s.replace(/₹/g, " ₹ ");
  // Finale A3: "5L" / "5 L" is 5 lakh; "zero" / "शून्य" is 0 (a fee of nothing).
  s = s.replace(/(\d)\s?[lL](?![a-zA-Z])/g, "$1 lakh");
  s = s.replace(/(?<![\p{L}\p{M}])(zero|shunya|shoonya|शून्य|ज़ीरो|जीरो)(?![\p{L}\p{M}])/giu, " 0 ");
  s = s.replace(/%/g, " pratishat ");
  s = s.replace(/(\d)\.(\d)/g, "$1\u0000$2"); // protect decimals
  s = s.replace(/[।|,.!?;:]+/g, " \u0001 "); // sentence breaks, kept as a flag on the previous token
  // A minus sign is never a negative amount: "-20000" is 20000.
  s = s.replace(/["“”‘’'()\[\]{}\/\\—–\u2212-]+/g, " ");
  s = s.replace(/\u0000/g, ".");
  // "220roz" or "rs220" style joins
  s = s.replace(/(\d)([a-zA-Zऀ-ॿ]{2,})/g, (m, d: string, w: string) => (/^k$/i.test(w) ? m : `${d} ${w}`));
  s = s.replace(/\b(rs|inr)(\d)/gi, "$1 $2");
  const tokens: Token[] = [];
  let moneyNext = false;
  for (const raw of s.split(/\s+/).flatMap((w) => splitGlued(w))) {
    if (!raw) continue;
    if (raw === "\u0001") {
      if (tokens.length) tokens[tokens.length - 1].brk = true;
      moneyNext = false;
      continue;
    }
    const norm = normWord(raw);
    if (CURRENCY.has(norm)) {
      const last = tokens.at(-1);
      if (last && !last.brk) {
        last.money = true;
        if (norm !== normWord("₹")) last.cur = true;
      }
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
  const set = new Set(words.map(normWord));
  for (const w of set) KNOWN_WORDS.add(w);
  return set;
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
