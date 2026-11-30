// Digit post-check (standing rule 1). Every number in a reply must come from the engine output or
// the confirmed slots. A reply that fails is replaced by a safe template.

import { oneDecimal, roundDerivedTotal } from "../finance";
import { asciiDigits } from "../nlu";
import type { Session } from "./types";

/** Helplines and the "har ₹100" base. Nothing else is allowed as a literal. */
export const CONSTANT_NUMBERS = [100, 112, 1930, 14416] as const;

/** Keys whose numbers are metadata, not values the user should hear. */
const SKIP_KEYS = new Set(["record", "history", "last", "repairs", "flags"]);

function harvest(x: unknown, out: number[], depth = 0): void {
  if (depth > 8 || x === null || x === undefined) return;
  if (typeof x === "number") {
    if (Number.isFinite(x)) out.push(x);
    return;
  }
  if (Array.isArray(x)) {
    for (const v of x) harvest(v, out, depth + 1);
    return;
  }
  if (typeof x === "object") {
    for (const [k, v] of Object.entries(x)) if (!SKIP_KEYS.has(k)) harvest(v, out, depth + 1);
  }
}

/** The shown forms of one engine value: exact, whole rupees, nearest ₹10 at ₹1,000+, and one decimal. */
function variants(n: number): number[] {
  return [n, Math.round(n), roundDerivedTotal(n), Number(oneDecimal(n))];
}

/** Every number a reply may contain in this session. */
export function allowedNumbers(s: Session): Set<number> {
  const raw: number[] = [];
  harvest(s.slots, raw);
  harvest(s.results, raw);
  // Derived from confirmed slots before compute: cash in hand, total repaid, instalments left.
  for (const t of [s.slots.loan, s.slots.offer]) {
    if (t.principal !== undefined && t.fees !== undefined) raw.push(t.principal - t.fees);
    if (t.instalment !== undefined && t.count !== undefined) raw.push(t.instalment * t.count);
    if (t.count !== undefined && t.paid !== undefined) raw.push(t.count - t.paid);
  }
  if (s.repair) raw.push(s.repair.value, s.repair.value / 10);
  // "₹1 सुना, सही है?": the value held for a check.
  if (s.unsure) raw.push(s.unsure.heard, ...(s.unsure.prev !== undefined ? [s.unsure.prev] : []));
  // "₹7,000 किस चीज़ का?": the bare number held at the read-back.
  if (s.loose !== undefined) raw.push(s.loose);
  // Amounts the user said that wait for "रोज़ का / महीने का".
  if (s.pendingAmounts) raw.push(...Object.values(s.pendingAmounts).filter((x): x is number => x !== undefined));
  const set = new Set<number>(CONSTANT_NUMBERS);
  for (const n of raw) for (const v of variants(n)) set.add(v);
  return set;
}

/** Numbers written with digits: "₹1,670", "62", "70.1". Devanagari digits count too. */
export function numbersIn(text: string): number[] {
  const s = asciiDigits(text);
  const out: number[] = [];
  for (const m of s.matchAll(/\d+(?:,\d+)*(?:\.\d+)?/g)) out.push(Number(m[0].replace(/,/g, "")));
  return out;
}

export interface DigitCheck {
  ok: boolean;
  /** Numbers that are not in the allowed set. */
  bad: number[];
}

export function digitCheck(text: string, allowed: Set<number>): DigitCheck {
  const bad = numbersIn(text).filter((n) => !allowed.has(n));
  return { ok: bad.length === 0, bad };
}
