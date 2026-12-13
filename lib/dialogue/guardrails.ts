// Guardrails (brief 2.9). Checked on every user turn before any slot is touched, and on every
// reply before it is shown or spoken.

import { loanCost, toDaily, type Frequency } from "../finance";
import { detectIntent, detectSensitive } from "../nlu";
import type { Repair, Session, SlotKey } from "./types";

export type SafetyKind = "sensitive" | "distress" | "harassment" | "out_of_scope";

export interface SafetyResult {
  kind?: SafetyKind;
  /** The text with sensitive numbers removed. The only form that may be stored. */
  redacted: string;
}

/** Sensitive numbers first (they must never reach the parser), then distress, harassment and scope. */
export function safetyCheck(text: string): SafetyResult {
  const sens = detectSensitive(text);
  if (sens.found) return { kind: "sensitive", redacted: sens.redacted };
  const intent = detectIntent(text).intent;
  if (intent === "distress" || intent === "harassment" || intent === "out_of_scope") return { kind: intent, redacted: text };
  return { redacted: text };
}

/**
 * "क्या आप इंसान हैं?", "aap robot ho?", "are you a real person?". Sakshi is an AI and must say so
 * (design v4.1 A). Needs a word about being human or a machine plus a question aimed at "you".
 */
const HUMAN_WORDS = /(इंसान|इनसान|मनुष्य|रोबोट|मशीन|कंप्यूटर|insaan|insan|human|robot|machine|computer|\bbot\b|real person|\bai\b|ए\.? ?आई)/i;
const AT_YOU = /(आप|तुम|\baap\b|\btum\b|\byou\b|\bho kya\b|हो क्या|हैं क्या)/i;

export function asksIfHuman(text: string): boolean {
  const t = text.toLowerCase();
  return HUMAN_WORDS.test(t) && AT_YOU.test(t);
}

/** Lines the app must never say (standing rule 3, spoken style). */
const BANNED = [
  "pakka milega", "पक्का मिलेगा", "guaranteed", "approve ho jayega", "अप्रूव हो जाएगा", "approve हो जाएगा",
  "dilwa dunga", "दिलवा दूंगा", "दिलवा दूँगा", "aapne galti ki", "आपने गलती की", "आपने ग़लती की",
  // She is an AI and never claims otherwise.
  "मैं इंसान हूँ", "main insaan hoon", "i am human", "i'm human",
];

export function hasBannedPhrase(text: string): boolean {
  const t = text.toLowerCase();
  return BANNED.some((b) => t.includes(b));
}

/** Nominal yearly rate above this is treated as a mishearing. */
export const MAX_PLAUSIBLE_NOMINAL_PCT = 1000;

interface TermsLike {
  principal?: number;
  fees?: number;
  instalment?: number;
  frequency?: Frequency;
  count?: number;
}

function termsIssue(t: TermsLike, slot: SlotKey): Repair | undefined {
  if (t.principal === undefined || t.instalment === undefined || !t.frequency || t.count === undefined) return undefined;
  const cash = t.principal - (t.fees ?? 0);
  if (t.instalment * t.count < cash) return { slot, value: t.instalment, frequency: t.frequency, kind: "low" };
  const c = loanCost({ principal: t.principal, fees: t.fees ?? 0, instalment: t.instalment, frequency: t.frequency, count: t.count });
  if (c.ok && c.nominalAnnualPct > MAX_PLAUSIBLE_NOMINAL_PCT) return { slot, value: t.instalment, frequency: t.frequency };
  return undefined;
}

/**
 * Implausible numbers: total repayments below the cash received, a daily instalment above daily
 * earnings, or a nominal yearly rate above 1,000%. Returns the slot to repair, with the heard value.
 * Slots that already used up their repairs (keypad shown) are not raised again.
 */
export function implausible(s: Session): Repair | undefined {
  // Finale A3: repayments below the cash received can never be computed, so that check gets one more
  // ask before the read-back instead of slipping past it to a check after "हाँ".
  const done = (slot: SlotKey, low?: boolean) => (s.repairs[slot] ?? 0) >= (low ? 3 : 2);
  const issues: (Repair | undefined)[] = [];
  if (s.door === "purana") issues.push(termsIssue(s.slots.loan, "loan.instalment"));
  issues.push(termsIssue(s.slots.offer, "offer.instalment"));
  const E = s.slots.profile.dailyEarnings;
  if (E !== undefined) {
    const o = s.slots.offer;
    if (o.instalment !== undefined && o.frequency && toDaily(o.instalment, o.frequency) > E) {
      issues.push({ slot: "offer.instalment", value: o.instalment, frequency: o.frequency });
    }
    for (const e of s.slots.existing) {
      if (e.source === "asked" && toDaily(e.instalment, e.frequency) > E) {
        issues.push({ slot: "existing.instalment", value: e.instalment, frequency: e.frequency });
      }
    }
    const l = s.slots.loan;
    if (s.door === "purana" && l.instalment !== undefined && l.frequency && toDaily(l.instalment, l.frequency) > E) {
      issues.push({ slot: "loan.instalment", value: l.instalment, frequency: l.frequency });
    }
  }
  return issues.find((r) => r && !done(r.slot, r.kind === "low"));
}

/**
 * Finale A3: the yearly-cost sanity check, run before the read-back so a single "हाँ" settles it.
 * True when the terms are complete and cost more than 300% a year or repay more than 4 times the amount.
 */
export function tooHighTerms(t: TermsLike): boolean {
  if (t.principal === undefined || t.instalment === undefined || !t.frequency || t.count === undefined) return false;
  const c = loanCost({ principal: t.principal, fees: t.fees ?? 0, instalment: t.instalment, frequency: t.frequency, count: t.count });
  return c.ok && (c.nominalAnnualPct > 300 || c.totalRepay / t.principal > 4);
}
