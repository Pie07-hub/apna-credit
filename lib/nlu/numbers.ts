// Deterministic number parsing for Hindi, Roman Hindi and digits. The LLM never parses numbers.
// Handles: 20000, 20k, bees hazaar, do sau bees, pandrah sau, dedh lakh, sava sau, saadhe teen hazaar,
// paune do sau, ek hazaar chhah sau sattar, and Devanagari forms of all of these.

import { HINDI_NUMBERS, MULTIPLIERS } from "../finance/hindi-words";
import { lexicon, normWord, tokenize, type Token } from "./normalise";

const SMALL = new Map<string, number>();
for (const h of HINDI_NUMBERS) for (const w of [...h.deva, ...h.roman]) SMALL.set(normWord(w), h.n);

const MULT = new Map<string, number>();
for (const m of Object.values(MULTIPLIERS)) for (const w of [...m.deva, ...m.roman]) MULT.set(normWord(w), m.value);

/** Fraction words that are a value on their own (dedh = 1.5, dhai = 2.5). */
const FRACTION_BASE = new Map<string, number>([
  ...["dedh", "derh", "डेढ़", "डेढ"].map((w) => [normWord(w), 1.5] as [string, number]),
  ...["dhai", "dhaai", "adhai", "ढाई", "अढ़ाई"].map((w) => [normWord(w), 2.5] as [string, number]),
]);

/** Fraction words that adjust the next number: sava X = X + 0.25, saadhe X = X + 0.5, paune X = X - 0.25. */
const FRACTION_ADJ = new Map<string, number>([
  ...["sava", "savaa", "sawa", "सवा"].map((w) => [normWord(w), 0.25] as [string, number]),
  ...["saadhe", "sadhe", "saade", "sade", "साढ़े", "साढे"].map((w) => [normWord(w), 0.5] as [string, number]),
  ...["paune", "pone", "पौने"].map((w) => [normWord(w), -0.25] as [string, number]),
]);

/** Words after which a bare "ek" is a real count: "ek din", "ek mahina". */
const UNIT_AFTER_EK = lexicon(
  "din", "दिन", "hafta", "hafte", "हफ्ता", "हफ्ते", "mahina", "mahine", "महीना", "महीने", "saal", "sal", "साल", "kist", "किस्त",
);
/** Verbs before "do" that make it "give", not 2: "de do", "bata do". */
const VERB_BEFORE_DO = lexicon("de", "le", "kar", "bata", "dikha", "samjha", "bhej", "दे", "ले", "कर", "बता", "दिखा", "समझा", "भेज");

export interface NumberSpan {
  value: number;
  /** First token index. */
  start: number;
  /** One past the last token index. */
  end: number;
  source: "digits" | "words";
}

type Kind =
  | { k: "num"; v: number; digits: boolean }
  | { k: "mult"; v: number }
  | { k: "adj"; v: number }
  | { k: "none" };

const DIGIT_RE = /^(\d+(?:\.\d+)?)(k)?$/i;

function classify(norm: string): Kind {
  const d = DIGIT_RE.exec(norm);
  if (d) return { k: "num", v: parseFloat(d[1]) * (d[2] ? 1000 : 1), digits: true };
  const small = SMALL.get(norm);
  if (small !== undefined) return { k: "num", v: small, digits: false };
  const base = FRACTION_BASE.get(norm);
  if (base !== undefined) return { k: "num", v: base, digits: false };
  const m = MULT.get(norm);
  if (m !== undefined) return { k: "mult", v: m };
  const adj = FRACTION_ADJ.get(norm);
  if (adj !== undefined) return { k: "adj", v: adj };
  return { k: "none" };
}

/** Find every number phrase in the tokens, with its token span. */
export function findNumbers(tokens: Token[]): NumberSpan[] {
  const spans: NumberSpan[] = [];
  let active = false;
  let start = 0;
  let total = 0;
  let current = 0;
  let pendingAdj: number | null = null;
  let last: "num" | "mult" | "adj" | null = null;
  let lastMult = 0;
  let smallestBigMult = Infinity;
  let anyDigits = false;
  /** Token index where `current` started, so a phrase can be split there. */
  let curStart = 0;

  const reset = () => {
    active = false;
    total = 0;
    current = 0;
    pendingAdj = null;
    last = null;
    lastMult = 0;
    smallestBigMult = Infinity;
    anyDigits = false;
  };
  const flush = (end: number) => {
    if (active && !(last === "adj" && current === 0 && total === 0)) {
      spans.push({ value: total + current, start, end, source: anyDigits ? "digits" : "words" });
    }
    reset();
  };
  const begin = (i: number) => {
    reset();
    active = true;
    start = i;
  };

  const restart = (i: number) => {
    flush(i);
    begin(i);
  };

  tokens.forEach((tok, i) => {
    const c = classify(tok.norm);
    if (c.k === "none") {
      flush(i);
      return;
    }
    if (c.k === "num") {
      const canJoin =
        active &&
        (last === "adj" ||
          (last === "mult" && (current === 0 || (lastMult === 100 && c.v < 100))));
      if (!canJoin) restart(i);
      if (current === 0) curStart = i;
      if (pendingAdj !== null) {
        current = c.v + pendingAdj;
        pendingAdj = null;
      } else {
        current += c.v;
      }
      if (c.digits) anyDigits = true;
      last = "num";
    } else if (c.k === "adj") {
      if (!(active && last === "mult" && current === 0)) restart(i);
      curStart = i;
      pendingAdj = c.v;
      last = "adj";
    } else {
      multiplier(c.v, i);
    }
    if (tok.brk) flush(i + 1);
  });
  flush(tokens.length);

  function multiplier(m: number, i: number) {
    if (!active) {
      begin(i);
      curStart = i;
    }
    if (pendingAdj !== null) {
      current = 1 + pendingAdj;
      pendingAdj = null;
    }
    if (m === 100) {
      if (last === "mult" && lastMult === 100) restart(i);
      if (total > 0 && current >= 10) {
        // "chhah hazaar pandrah sau" is 6,000 then 1,500, not 7,500: the hundreds digit is 1 to 9.
        spans.push({ value: total, start, end: curStart, source: anyDigits ? "digits" : "words" });
        start = curStart;
        total = 0;
        smallestBigMult = Infinity;
      }
      current = (current || 1) * 100;
    } else {
      if (m >= smallestBigMult) restart(i);
      total += (current || 1) * m;
      current = 0;
      smallestBigMult = m;
    }
    lastMult = m;
    last = "mult";
  }

  // "ek app" is the article "a", not 1. "de do" is "give", not 2.
  // Sarvam writes the article as a digit: "मुझे 1 पुराने loan के बारे में" is not ₹1 (Phase 4.2 C1).
  return spans.filter((s) => {
    if (s.end - s.start !== 1) return true;
    const tok = tokens[s.start];
    const next = tokens[s.end]?.norm;
    if (s.source === "digits") {
      if (s.value !== 1 || tok.money) return true;
      return next === undefined || tok.brk === true || UNIT_AFTER_EK.has(next);
    }
    const w = tok.norm;
    if (w === normWord("ek") || w === normWord("एक")) {
      return tok.money === true || (next !== undefined && UNIT_AFTER_EK.has(next));
    }
    if (w === normWord("do") || w === normWord("दो")) {
      const prev = tokens[s.start - 1]?.norm;
      return !(prev && VERB_BEFORE_DO.has(prev));
    }
    return true;
  });
}

/** All numbers in a piece of text, in order. */
export function parseNumbers(text: string): number[] {
  return findNumbers(tokenize(text)).map((s) => s.value);
}

/** The first number in a piece of text, or null. */
export function parseNumber(text: string): number | null {
  const all = parseNumbers(text);
  return all.length ? all[0] : null;
}
