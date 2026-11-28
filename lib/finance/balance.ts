import { DAYS_PER_PERIOD, type Frequency, type LoanTerms } from "./types";

export interface BalanceResult {
  remainingCount: number;
  remainingAmount: number;
  frequency: Frequency;
  /** Remaining time in days, for the "60 days or 2 months" coaching rule. */
  remainingDays: number;
}

/** What is left on a loan: (count - paid) x instalment. Returns null when paid is unknown. */
export function balance(terms: LoanTerms): BalanceResult | null {
  if (terms.paid === undefined || terms.paid === null) return null;
  const paid = Math.min(Math.max(0, terms.paid), terms.count);
  const remainingCount = terms.count - paid;
  return {
    remainingCount,
    remainingAmount: remainingCount * terms.instalment,
    frequency: terms.frequency,
    remainingDays: remainingCount * DAYS_PER_PERIOD[terms.frequency],
  };
}
