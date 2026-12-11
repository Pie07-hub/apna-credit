// Off-script answers (Phase 5.2 A): golden answers matched in the browser, the checks every live model
// answer must pass before it is spoken, and the English-speaker switch. Pure; no Next.js imports.
//
// The knowledge pack is data/glossary.json, data/schemes.json, data/options.json and the reviewed
// explanations in data/explanations.json. Every number in an off-script answer must appear in that pack.

import glossaryRaw from "../../data/glossary.json";
import answersRaw from "../../data/answers.json";
import schemesRaw from "../../data/schemes.json";
import optionsRaw from "../../data/options.json";
import explanationsRaw from "../../data/explanations.json";
import { asciiDigits, findNumbers, normWord, tokenize } from "../nlu";
import { hasBannedPhrase } from "./guardrails";
import { numbersIn } from "./digit-check";
import { toSpeech } from "./templates.hi";

export interface Golden {
  id: string;
  /** The judge question this answer was written for. */
  q: string;
  /** Matches on any turn, not only on a question. */
  any?: boolean;
  /** Any group whose phrases all appear in the turn. */
  match: string[][];
  hi: string;
  en: string;
  /** Set when the text comes from data/explanations.json (Phase 5.3 0b). */
  explain?: string;
}

/** Phase 5.3 0b: one reviewed explanation per topic, shared by the scheme path and the golden answers. */
export type ExplainTopic = keyof typeof explanationsRaw.topics;
export const EXPLAIN = explanationsRaw.topics as Record<ExplainTopic, { hi: string; en: string }>;

type RawGolden = Omit<Golden, "hi" | "en"> & ({ hi: string; en: string } | { explain: ExplainTopic });
export const GOLDEN: Golden[] = (answersRaw as { answers: RawGolden[] }).answers.map((g) =>
  "explain" in g ? { ...g, hi: EXPLAIN[g.explain as ExplainTopic].hi, en: EXPLAIN[g.explain as ExplainTopic].en } : g,
);

interface Fact {
  id: string;
  topic_en: string;
  hi: string;
  en: string;
}
export const GLOSSARY: Fact[] = (glossaryRaw as { facts: Fact[] }).facts;

// ---------- matching ----------

const DEVANAGARI = /[ऀ-ॿ]/;

/** Normalised words of a phrase or turn. */
const words = (text: string) => tokenize(text).map((t) => t.norm);

/**
 * One phrase against the turn's words. Devanagari stems and Latin stems of 4 letters or more match the
 * start of a word ("बढ़" in "बढ़ाएँ", "harass" in "harassing"); short Latin words must match whole ("fd", "is").
 */
function phraseIn(turn: string[], phrase: string): boolean {
  const p = words(phrase);
  if (!p.length) return false;
  for (let i = 0; i + p.length <= turn.length; i++) {
    if (
      p.every((w, k) => {
        const t = turn[i + k];
        if (t === w) return true;
        const stem = DEVANAGARI.test(w) ? w.length >= 2 : w.length >= 4;
        return stem && t.startsWith(w);
      })
    )
      return true;
  }
  return false;
}

/** Each phrase of the group appears somewhere in the turn. */
const groupIn = (turn: string[], group: string[]) => group.every((p) => phraseIn(turn, p));

const QUESTION_WORDS = new Set(
  [
    "क्या", "कैसे", "कैसा", "कैसी", "क्यों", "क्यूँ", "क्यूं", "कौन", "कौनसा", "कितना", "कितनी", "कितने", "कब", "कहाँ", "कहां",
    "kya", "kaise", "kaisa", "kaisi", "kyun", "kyon", "kyu", "kaun", "konsa", "kaunsa", "kitna", "kitni", "kitne", "kab", "kahan",
    "what", "how", "why", "who", "which", "when", "where", "can", "could", "is", "are", "do", "does", "should", "will",
  ].map(normWord),
);

/** A question: a question word (Hindi, Roman or English) or a "?". */
export function isQuestionTurn(text: string): boolean {
  if (/[?？]/.test(text)) return true;
  return words(text).some((w) => QUESTION_WORDS.has(w));
}

const EN_MARKERS = new Set(
  // Not "the": in Roman Hindi it is थे ("liye the").
  ["is", "are", "what", "how", "why", "who", "can", "you", "your", "i", "my", "do", "does", "this", "that", "it", "a", "an", "of",
    "for", "to", "me", "about", "should", "will", "please", "tell", "speak", "english", "free", "app", "have", "need", "want", "much"].map(normWord),
);
const HI_ROMAN_MARKERS = new Set(
  ["kya", "hai", "hain", "mein", "me", "ka", "ki", "ke", "ko", "se", "nahi", "nahin", "aap", "mujhe", "chahiye", "kaise", "kitna", "haan",
    "ji", "tha", "thi", "raha", "rahi", "liya", "diya", "karna", "hoga", "mera", "meri", "tum", "aur", "bhi", "toh", "to", "par", "pe"].map(normWord),
);

/** 60% or more Latin letters, and more English words than Roman Hindi ones (A4). */
export function mostlyEnglish(text: string): boolean {
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  const deva = (text.match(/[ऀ-ॿ]/g) ?? []).length;
  if (latin + deva === 0 || latin / (latin + deva) < 0.6) return false;
  const ws = words(text);
  const en = ws.filter((w) => EN_MARKERS.has(w)).length;
  const hi = ws.filter((w) => HI_ROMAN_MARKERS.has(w)).length;
  return en >= 1 && en > hi;
}

/**
 * The golden answer for this turn, if any. Entries marked any match on any turn; the rest only on a
 * question with no numbers in it (a number means the user is answering, not asking).
 */
export function matchGolden(text: string): Golden | undefined {
  const turn = words(text);
  if (!turn.length) return undefined;
  const question = isQuestionTurn(text) && !numbersIn(asciiDigits(text)).length && !findNumbers(tokenize(text)).length;
  for (const g of GOLDEN) {
    if (!g.any && !question) continue;
    if (g.match.some((grp) => groupIn(turn, grp))) return g;
  }
  return undefined;
}

// ---------- the pack's numbers ----------

function valuesIn(text: string): number[] {
  return [...numbersIn(asciiDigits(text)), ...findNumbers(tokenize(text)).map((n) => n.value)];
}

function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (typeof v === "number") out.push(String(v));
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!/url|source/i.test(k)) strings(x, out);
  return out;
}

let packCache: Set<number> | undefined;

/** Every number the knowledge pack states, as digits or Hindi words. Ratios like 0.85 also count as 85. */
export function packNumbers(): Set<number> {
  if (packCache) return packCache;
  const set = new Set<number>();
  for (const s of strings([glossaryRaw, schemesRaw, optionsRaw, explanationsRaw.topics])) for (const n of valuesIn(s)) set.add(n);
  for (const n of [...set]) if (n > 0 && n < 1) set.add(Math.round(n * 100));
  // "हर सौ रुपये पे" / "per ₹100" is how every cost is said (rule 8), not a fact.
  set.add(100);
  return (packCache = set);
}

/** Numbers in an answer that the pack does not state. */
export function unknownNumbers(text: string): number[] {
  const pack = packNumbers();
  return valuesIn(text).filter((n) => !pack.has(n));
}

// ---------- the live answer check (A3) ----------

export const LIVE_MAX_CHARS = 260;
export const LIVE_MAX_SENTENCES = 2;

/** Sentences, split on danda, ?, ! and a full stop followed by a space or the end (not "cms.rbi.org.in"). */
export function sentenceCount(text: string): number {
  return text
    .split(/[।?!]+|\.(?=\s|$)/)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s)).length;
}

const BANNED_LIVE = [/गारंटी/, /guarantee/i, /approve/i, /अप्रूव/];

export type LiveCheck = { ok: true } | { ok: false; reason: string };

/** Every rule a model answer must pass before it is spoken. english: the answer should be in English. */
export function checkLiveAnswer(text: string, english = false): LiveCheck {
  const t = text.trim();
  if (!t) return { ok: false, reason: "empty" };
  if (t.length > LIVE_MAX_CHARS) return { ok: false, reason: "too long" };
  if (sentenceCount(t) > LIVE_MAX_SENTENCES) return { ok: false, reason: "too many sentences" };
  if (/\d{6,}/.test(asciiDigits(t).replace(/(\d)[,\s](?=\d)/g, "$1"))) return { ok: false, reason: "long digit run" };
  if (BANNED_LIVE.some((r) => r.test(t)) || hasBannedPhrase(t)) return { ok: false, reason: "banned phrase" };
  if (unknownNumbers(t).length) return { ok: false, reason: "number not in pack" };
  const latin = (t.match(/[A-Za-z]/g) ?? []).length;
  const deva = (t.match(/[ऀ-ॿ]/g) ?? []).length;
  if (!english && deva < latin) return { ok: false, reason: "not Hindi" };
  if (english && deva > 0) return { ok: false, reason: "not English" };
  return { ok: true };
}

/** What /api/answer returns once checked: the answer and its English subtitle. */
export interface LiveAnswer {
  hi: string;
  en: string;
}

/** Both fields of a model answer, checked. undefined when either fails. */
export function validateLiveAnswer(v: unknown, english = false): LiveAnswer | undefined {
  if (!v || typeof v !== "object") return undefined;
  const { answer, en } = v as { answer?: unknown; en?: unknown };
  if (typeof answer !== "string" || typeof en !== "string") return undefined;
  if (!checkLiveAnswer(answer, english).ok || !checkLiveAnswer(en, true).ok) return undefined;
  return { hi: answer.trim(), en: en.trim() };
}

/** The knowledge pack as prompt text for /api/answer: the glossary plus a short list of schemes and sample rates. */
export function packText(): string {
  const facts = GLOSSARY.map((f) => `- ${f.topic_en}: ${f.en}`);
  const schemes = (schemesRaw as { schemes: { name_en: string; line_hi: string; facts_hi?: string[]; apply_hi?: string }[] }).schemes.map(
    (s) => `- ${s.name_en}: ${s.line_hi}। ${(s.facts_hi ?? []).join("; ")}। आवेदन: ${s.apply_hi ?? ""}`,
  );
  const options = (optionsRaw as { options: { name_en: string; rate_min?: number; rate_max?: number; ltv?: number }[] }).options.map(
    (o) => `- ${o.name_en}: sample yearly cost about ₹${o.rate_min} to ₹${o.rate_max} per ₹100${o.ltv ? `, up to ${Math.round(o.ltv * 100)}% of the pledged value` : ""}`,
  );
  return ["Facts:", ...facts, "Government schemes:", ...schemes, "Sample rates (confirm with the bank):", ...options].join("\n");
}

/** The system prompt for /api/answer (A3). */
export function answerPrompt(pending: string | undefined, english: boolean): string {
  return [
    "You are Sakshi, the voice of Apna Credit, a free helper that tells small shopkeepers what a loan really costs. You never lend.",
    `Answer the user's question in at most 2 short sentences (under 240 characters), in ${english ? "simple English" : "simple spoken Hindi in Devanagari, respectful (aap)"}.`,
    "Use only the facts below. If the facts do not cover the question, say in one sentence that you don't have that information, and that you can show the real cost of a loan.",
    "Never lend, arrange or promise a loan or its approval. Never use the words guarantee or approve. Never recommend a private lender, moneylender or app.",
    "Never give stock, share, crypto or investment advice. Never ask for or repeat Aadhaar, PAN, OTP, bank account or card numbers.",
    "Only use numbers that appear in the facts. Do not ask a question back.",
    'Reply as JSON: {"answer": "<the answer>", "en": "<the same answer in simple English>"}.',
    pending ? `The question Sakshi was waiting on (do not answer it for the user): ${pending.slice(0, 200)}` : "",
    "",
    packText(),
  ]
    .filter(Boolean)
    .join("\n");
}

/** The template when no answer can be given (no key, a slow model, or an answer that failed the checks). */
export const NO_ANSWER = {
  hi: "इसका पक्का जवाब मेरे पास नहीं है। मैं लोन का असली खर्च और सस्ता रास्ता बताती हूँ।",
  en: "I don't have a sure answer to that. I can show you what a loan really costs and the cheaper way.",
};

/** Everything an off-script answer can say from a fixed text, for the voice prerender (A2). */
export function offScriptSpeech(): string[] {
  // Phase 5.3 0b: the Hindi product explanations play from the cache too. English ones (rare) use live
  // TTS, except those that are golden answers.
  return [
    ...GOLDEN.flatMap((g) => [toSpeech(g.hi), g.en]),
    ...Object.values(EXPLAIN).map((e) => toSpeech(e.hi)),
    toSpeech(NO_ANSWER.hi),
    NO_ANSWER.en,
  ];
}
