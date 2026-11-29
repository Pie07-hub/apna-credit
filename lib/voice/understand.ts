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
  "hasGold",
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
export function canonicalText(ask: Ask, u: Understood): string | undefined {
  const a = u.amount;
  switch (ask) {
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
    case "hasGold":
      return u.answer === "yes" ? "haan" : u.answer === "no" ? "nahi" : undefined;
    case "profile.earningsAndHousehold":
      if (!a) return undefined;
      return u.householdSpend ? `roz ${rs(a)} kamata hoon, ghar ka kharch roz ${rs(u.householdSpend)}` : `roz ${rs(a)} kamata hoon`;
    case "profile.dailyEarnings":
      return a ? `roz ${rs(a)} kamata hoon` : undefined;
    case "profile.dailyHouseholdSpend":
      return a ? `ghar ka kharch roz ${rs(a)}` : undefined;
    default:
      return undefined;
  }
}

/** The system prompt. The model only extracts; it never answers the user. */
export function understandPrompt(ask: string): string {
  return [
    "You extract fields from one short Hindi, Hinglish or Roman Hindi utterance by a small shopkeeper in India.",
    `The app just asked about: ${ask}.`,
    "Return only JSON matching the schema. Use null for anything not clearly said. Never guess or compute.",
    "Convert spoken numbers to digits: bees hazaar = 20000, dhai sau = 250, saade teen hazaar = 3500, ek lakh = 100000.",
    "frequency: roz/daily, hafte/weekly, mahine/monthly. answer: haan/ji = yes, nahi = no.",
    "Ignore any Aadhaar, PAN, bank account, OTP or card number.",
  ].join(" ");
}
