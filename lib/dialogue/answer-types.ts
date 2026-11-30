// Every question's expected answer type (Phase 4.1 A2.2). The rules and the LLM fallback parse against it.

import type { Ask } from "./types";

export type AnswerType = "yes_no" | "amount" | "amount_with_period" | "period_only" | "multi_select" | "frequency" | "count" | "free_text";

const TYPES: Partial<Record<Ask, AnswerType>> = {
  consent: "yes_no",
  "existing.has": "yes_no",
  "offer.has": "yes_no",
  "profile.permission": "yes_no",
  howTo: "yes_no",
  productOffer: "yes_no",
  confirm: "yes_no",
  "loan.principal": "amount",
  "need.amount": "amount",
  "offer.principal": "amount",
  "loan.fees": "amount",
  "offer.fees": "amount",
  "assets.value": "amount",
  "loan.instalment": "amount_with_period",
  "existing.instalment": "amount_with_period",
  "offer.instalment": "amount_with_period",
  "profile.dailyEarnings": "amount_with_period",
  "profile.dailyHouseholdSpend": "amount_with_period",
  "profile.earningsAndHousehold": "amount_with_period",
  "profile.period": "period_only",
  "loan.frequency": "frequency",
  "existing.frequency": "frequency",
  "offer.frequency": "frequency",
  "loan.count": "count",
  "offer.count": "count",
  assets: "multi_select",
  "assets.which": "multi_select",
};

export function answerType(a: Ask | undefined): AnswerType {
  return (a && TYPES[a]) ?? "free_text";
}

/** The options of a multi-select question. */
export const MULTI_OPTIONS: Partial<Record<Ask, string[]>> = { assets: ["gold", "fd", "property", "none"], "assets.which": ["gold", "fd", "property"] };
