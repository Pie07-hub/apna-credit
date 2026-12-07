// The optional LLM helper (/api/understand). It runs only when the rules miss an expected slot.
// The model returns JSON; every field is checked here in code, then turned into a plain phrase that
// goes back through the same rules parser. So the read-back and "haan" still apply to anything it found,
// and the LLM never writes a number into a reply. Pure, no browser or server APIs.

import type { Ask } from "../dialogue/types";

export interface Understood {
  /** The main rupee amount the user said (loan, instalment, fee, earnings: whatever was asked). */
  amount?: number;
  frequency?: "daily" | "weekly" | "monthly";
  /** Number of instalments or days. */
  count?: number;
  purpose?: "business" | "personal";
  /** Daily household spend, only for the earnings question. */
  householdSpend?: number;
  /** A yes or no answer. */
  answer?: "yes" | "no";
  door?: "naya" | "purana";
  /** What kind of turn this was (Phase 4.1): an answer, small talk, a product question or off-topic. */
  intent?: "answer" | "small_talk" | "product_question" | "off_topic" | "switch_door" | "why_question" | "correction";
  smallTalk?: "how_are_you" | "greeting" | "thanks" | "who_are_you" | "can_you_hear" | "slower" | "wait";
  topic?: "mudra" | "svanidhi" | "vishwakarma" | "pmegp" | "standup" | "gold" | "fd" | "personal" | "cibil" | "apr";
  /** Multi-select answer to the assets question; empty means none. */
  assets?: ("gold" | "fd" | "property")[];
  period?: "daily" | "monthly";
  history?: "ontime" | "late" | "never";
}

/** The asks the helper is used for. Others (consent, confirm) stay rules only. */
export const LLM_ASKS: Ask[] = [
  "door",
  "loan.principal",
  "loan.instalment",
  "loan.frequency",
  "loan.count",
  "loan.fees",
  "need.amountPurpose",
  "need.amount",
  "need.purpose",
  "existing.has",
  "existing.instalment",
  "existing.frequency",
  "offer.has",
  "offer.principal",
  "offer.instalment",
  "offer.frequency",
  "offer.count",
  "offer.fees",
  "profile.earningsAndHousehold",
  "profile.dailyEarnings",
  "profile.dailyHouseholdSpend",
  "profile.permission",
  "profile.period",
  "assets",
  "assets.which",
  "credit.history",
  "credit.ontime",
  "productOffer",
  "openOffer",
];

export const isLlmAsk = (a: string): a is Ask => (LLM_ASKS as string[]).includes(a);

/** JSON schema sent to the model (response_format json_schema). */
export const UNDERSTAND_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    amount: { type: ["number", "null"], description: "Main rupee amount said, as a plain number (bees hazaar = 20000)" },
    frequency: { type: ["string", "null"], enum: ["daily", "weekly", "monthly", null] },
    count: { type: ["number", "null"], description: "Number of instalments or days" },
    purpose: { type: ["string", "null"], enum: ["business", "personal", null] },
    householdSpend: { type: ["number", "null"], description: "Daily household spend in rupees" },
    answer: { type: ["string", "null"], enum: ["yes", "no", null] },
    door: { type: ["string", "null"], enum: ["naya", "purana", null], description: "naya = wants a new loan, purana = has a running loan" },
    intent: { type: ["string", "null"], enum: ["answer", "small_talk", "product_question", "off_topic", "switch_door", "why_question", "correction", null] },
    smallTalk: { type: ["string", "null"], enum: ["how_are_you", "greeting", "thanks", "who_are_you", "can_you_hear", "slower", "wait", null] },
    topic: { type: ["string", "null"], enum: ["mudra", "svanidhi", "vishwakarma", "pmegp", "standup", "gold", "fd", "personal", "cibil", "apr", null] },
    assets: { type: ["array", "null"], items: { type: "string", enum: ["gold", "fd", "property"] }, description: "Assets the user says they have; [] for none" },
    period: { type: ["string", "null"], enum: ["daily", "monthly", null], description: "Whether amounts are per day or per month" },
    history: { type: ["string", "null"], enum: ["ontime", "late", "never", null], description: "Past formal loans: repaid on time, late, or never borrowed" },
  },
} as const;

const MAX_RUPEES = 1e8;
const MAX_COUNT = 3660;

const num = (v: unknown, max: number): number | undefined => {
  const n = typeof v === "string" ? Number(v.replace(/[,₹\s]/g, "")) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > max) return undefined;
  return Math.round(n * 100) / 100;
};
const oneOf = <T extends string>(v: unknown, xs: readonly T[]): T | undefined => (xs.includes(v as T) ? (v as T) : undefined);

/** Keeps only well-formed fields. Anything else is dropped, never repaired by guessing. */
export function validateUnderstood(raw: unknown): Understood {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const out: Understood = {
    amount: num(r.amount, MAX_RUPEES),
    frequency: oneOf(r.frequency, ["daily", "weekly", "monthly"] as const),
    count: num(r.count, MAX_COUNT),
    purpose: oneOf(r.purpose, ["business", "personal"] as const),
    householdSpend: num(r.householdSpend, MAX_RUPEES),
    answer: oneOf(r.answer, ["yes", "no"] as const),
    door: oneOf(r.door, ["naya", "purana"] as const),
    intent: oneOf(r.intent, ["answer", "small_talk", "product_question", "off_topic", "switch_door", "why_question", "correction"] as const),
    smallTalk: oneOf(r.smallTalk, ["how_are_you", "greeting", "thanks", "who_are_you", "can_you_hear", "slower", "wait"] as const),
    topic: oneOf(r.topic, ["mudra", "svanidhi", "vishwakarma", "pmegp", "standup", "gold", "fd", "personal", "cibil", "apr"] as const),
    assets: Array.isArray(r.assets) ? [...new Set(r.assets.filter((x): x is "gold" | "fd" | "property" => x === "gold" || x === "fd" || x === "property"))] : undefined,
    period: oneOf(r.period, ["daily", "monthly"] as const),
    history: oneOf(r.history, ["ontime", "late", "never"] as const),
  };
  if (out.count !== undefined && !Number.isInteger(out.count)) delete out.count;
  for (const k of Object.keys(out) as (keyof Understood)[]) if (out[k] === undefined) delete out[k];
  return out;
}

/** Pulls the JSON object out of a model reply that may wrap it in a code fence or text. */
export function parseModelJson(content: string): unknown {
  const t = content.trim();
  try {
    return JSON.parse(t);
  } catch {
    const m = t.match(/\{[\s\S]*\}/);
    if (!m) return undefined;
    try {
      return JSON.parse(m[0]);
    } catch {
      return undefined;
    }
  }
}

const FREQ: Record<NonNullable<Understood["frequency"]>, string> = { daily: "roz", weekly: "har hafte", monthly: "har mahine" };
const rs = (n: number) => `₹${Math.round(n)}`;

/**
 * The phrase the rules parser reads instead of the user's words. Returns undefined when the helper
 * found nothing that fits the question, so the rules' own "samajh nahi paayi" reply stands.
 */
const SMALL_TALK: Record<NonNullable<Understood["smallTalk"]>, string> = {
  how_are_you: "आप कैसे हो",
  greeting: "नमस्ते",
  thanks: "धन्यवाद",
  who_are_you: "आप कौन हैं",
  can_you_hear: "आवाज़ आ रही है",
  slower: "धीरे बोलिए",
  wait: "एक मिनट रुकिए",
};
const TOPIC_WORD: Record<NonNullable<Understood["topic"]>, string> = {
  mudra: "मुद्रा loan",
  svanidhi: "स्वनिधि",
  vishwakarma: "विश्वकर्मा",
  pmegp: "PMEGP",
  standup: "stand up india",
  gold: "gold loan",
  fd: "FD loan",
  personal: "personal loan",
  cibil: "CIBIL score",
  apr: "सालाना लागत",
};
const ASSET_WORD = { gold: "सोना", fd: "FD", property: "ज़मीन" } as const;

export function canonicalText(ask: Ask, u: Understood): string | undefined {
  const a = u.amount;
  // A turn that is not an answer is rewritten as the phrase the rules already know.
  if (u.intent === "small_talk" && u.smallTalk) return SMALL_TALK[u.smallTalk];
  if (u.intent === "product_question" && u.topic) return `${TOPIC_WORD[u.topic]} के बारे में बताइए`;
  if (u.intent === "off_topic") return "क्रिकेट";
  // Phase 4.2: global intents, rewritten as phrases the rules check before any slot.
  if (u.intent === "switch_door" && u.door) return u.door === "purana" ? "नहीं, पुराने loan के बारे में बात करनी है" : "नहीं, नया loan चाहिए";
  if (u.intent === "why_question") return "ये क्यों पूछ रही हो?";
  if (u.intent === "correction") return "मैंने ये नहीं बोला";
  const per = u.period === "monthly" ? "महीने" : u.period === "daily" ? "रोज़" : undefined;
  switch (ask) {
    case "profile.permission":
    case "productOffer":
      return u.answer === "yes" ? "हाँ, पूछिए" : u.answer === "no" ? "अभी नहीं" : undefined;
    case "profile.period":
      return per ? `${per} का` : undefined;
    case "assets":
    case "assets.which":
      if (!u.assets) return undefined;
      return u.assets.length ? `${u.assets.map((x) => ASSET_WORD[x]).join(" और ")} है` : "कुछ नहीं";
    case "credit.history":
    case "credit.ontime":
      return u.history === "ontime" ? "हाँ, समय पर चुकाया" : u.history === "late" ? "हाँ, देर हुई थी" : u.history === "never" ? "कभी नहीं" : undefined;
    case "openOffer":
      return u.door === "naya" ? "नया लोन चाहिए" : u.door === "purana" ? "पुराने लोन का हिसाब" : u.answer === "no" ? "बस, धन्यवाद" : undefined;
    case "door":
      return u.door === "naya" ? "naya loan chahiye" : u.door === "purana" ? "purana loan chal raha hai" : undefined;
    case "loan.principal":
    case "offer.principal":
    case "need.amount":
      return a ? rs(a) : undefined;
    case "need.amountPurpose":
      if (!a) return undefined;
      return u.purpose ? `${u.purpose === "business" ? "dukaan ke liye" : "ghar ke kaam ke liye"} ${rs(a)} chahiye` : `${rs(a)} chahiye`;
    case "need.purpose":
      return u.purpose ? (u.purpose === "business" ? "dukaan ke liye" : "ghar ke kaam ke liye") : undefined;
    case "loan.instalment":
    case "offer.instalment":
    case "existing.instalment":
      if (!a) return undefined;
      return u.frequency ? `${rs(a)} ${FREQ[u.frequency]}` : rs(a);
    case "loan.frequency":
    case "offer.frequency":
    case "existing.frequency":
      return u.frequency ? FREQ[u.frequency] : undefined;
    case "loan.count":
    case "offer.count":
      return u.count ? `${u.count} kisht` : undefined;
    case "loan.fees":
    case "offer.fees":
      if (a === 0 || u.answer === "no") return "koi fees nahi";
      return a ? `${rs(a)} fees` : undefined;
    case "existing.has":
    case "offer.has":
      return u.answer === "yes" ? "haan" : u.answer === "no" ? "nahi" : undefined;
    case "profile.earningsAndHousehold":
      if (!a) return undefined;
      return u.householdSpend ? `roz ${rs(a)} kamata hoon, ghar ka kharch roz ${rs(u.householdSpend)}` : `roz ${rs(a)} kamata hoon`;
    case "profile.dailyEarnings":
      if (!a) return undefined;
      return u.householdSpend ? `${per ?? ""} कमाई ${rs(a)}, घर का खर्च ${rs(u.householdSpend)}`.trim() : `${per ? `${per} की ` : ""}कमाई ${rs(a)}`;
    case "profile.dailyHouseholdSpend":
      return a ? `${per ? `${per} का ` : ""}घर का खर्च ${rs(a)}` : undefined;
    default:
      return undefined;
  }
}

/** The system prompt. The model only extracts; it never answers the user. */
export interface UnderstandContext {
  /** The question Sakshi just asked, as said. */
  question?: string;
  answerType?: string;
  /** The user's last two turns, oldest first, already redacted. */
  history?: string[];
  /** Values heard but not yet complete (for example an amount waiting for its period). */
  pending?: Record<string, number>;
}

export function understandPrompt(ask: string, ctx: UnderstandContext = {}): string {
  return [
    "You extract fields from one short Hindi, Hinglish or Roman Hindi utterance by a small shopkeeper in India.",
    `The app just asked about: ${ask}.`,
    ctx.question ? `Its exact question was: "${ctx.question.slice(0, 300)}".` : "",
    ctx.answerType ? `Expected answer type: ${ctx.answerType}.` : "",
    ctx.history?.length ? `The user's previous turns: ${ctx.history.map((h) => `"${h.slice(0, 200)}"`).join(", ")}.` : "",
    ctx.pending && Object.keys(ctx.pending).length ? `Values already heard: ${JSON.stringify(ctx.pending)}.` : "",
    "intent: answer if it answers the question; small_talk for courtesy (how are you, hello, thanks, who are you, can you hear, speak slower, wait); product_question if asking about a loan product or scheme (set topic); off_topic for anything not about loans or money; switch_door if they want to talk about the other path instead (set door to the one they want: naya = new loan, purana = running loan); why_question if they ask why the question is asked; correction if they say they did not say that or ask what Sakshi meant.",
    "assets: list what they have among gold, fd, property; [] if none. dono/both refers to items named in the previous turns.",
    "Return only JSON matching the schema. Use null for anything not clearly said. Never guess or compute.",
    "Convert spoken numbers to digits: bees hazaar = 20000, dhai sau = 250, saade teen hazaar = 3500, ek lakh = 100000.",
    "frequency: roz/daily, hafte/weekly, mahine/monthly. answer: haan/ji = yes, nahi = no.",
    "Ignore any Aadhaar, PAN, bank account, OTP or card number.",
  ].filter(Boolean).join(" ");
}

// ---------- Phase 4.3: a second opinion on long or tricky turns ----------

const QUESTION_WORDS = /(^|\s)(क्या|क्यों|कैसे|कितना|कितनी|कितने|कौन|kya|kyun|kyon|kaise|kitna|kitni|kitne|kaun)(\s|$|[?।,.])/i;
const NEGATION = /(^|\s)(नहीं|नही|ना|मत|nahi|nahin|nai|not|no)(\s|$|[?।,.])/i;

/** Phase 5.1 A5: words that mean the turn may not be a plain answer, even if the rules filled the slot. */
const CORRECTION = /(गलत|ग़लत|galat|नहीं नहीं|मतलब|matlab|बदलो|badlo|सुधार|nahi nahi|wrong|actually)/i;
const DOOR_SWITCH = /(पुराना|पुराने|नया|नए|purana|purane|naya|naye|चल रहा|chal raha|दूसरा|doosra|dusra)/i;
const WHY = /(^|\s)(क्यों|क्यूँ|क्यू|kyun|kyon|kyu|why)(\s|$|[?।,.])/i;

/**
 * Whether the LLM helper should also read a turn the rules did understand: more than 6 words, a question
 * word, or a negation on a question that is not yes or no. The rules stay first; see `llmOverrides`.
 * Phase 5.1 A5: when the rules filled exactly the asked slot with a plausible value (rulesFilledAsk) and
 * the turn has no negation, correction, door switch or why, the rules' reading stands without waiting.
 */
export function wantsSecondOpinion(text: string, answerType: string, rulesFilledAsk = false): boolean {
  if (rulesFilledAsk && !NEGATION.test(text) && !CORRECTION.test(text) && !DOOR_SWITCH.test(text) && !WHY.test(text)) return false;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length > 6) return true;
  if (QUESTION_WORDS.test(text)) return true;
  return answerType !== "yes_no" && NEGATION.test(text);
}

/** Intents where the LLM may replace the rules' reading. Small talk and off-topic never override. */
const OVERRIDE = new Set<Understood["intent"]>(["switch_door", "why_question", "correction", "product_question"]);

/**
 * Merge (Phase 4.3): the rules' values win on numbers. The LLM wins only on an intent the rules did not
 * act on (a path switch, a why, a correction, a product question): the rules stored no new number and
 * left the same question pending.
 */
export function llmOverrides(u: Understood | null, rulesStoredNumbers: boolean, rulesMoved = false): boolean {
  return !!u && !rulesStoredNumbers && !rulesMoved && OVERRIDE.has(u.intent);
}
