import { reducingLoan } from "./emi";
import { loanCost, tenureMonths } from "./cost";
import { balance } from "./balance";
import type { CostResult, LoanTerms } from "./types";

/** Default sample benchmark: Mudra rate_max. A sample, never a bank quote. */
export const DEFAULT_SAMPLE_RATE_PCT = 12;

export interface BenchmarkResult {
  samplePct: number;
  benchmarkInstalment: number;
  benchmarkInterest: number;
  /** Interest paid on the user's loan minus interest at the sample rate. */
  overpay: number;
  /** True when the user's loan costs no more than the sample: use the "theek-thaak" line. */
  isFair: boolean;
}

/** The same cash, the same number of instalments and frequency, at the sample reducing rate. */
export function benchmark(cost: CostResult, samplePct = DEFAULT_SAMPLE_RATE_PCT): BenchmarkResult {
  const bank = reducingLoan(cost.cashReceived, samplePct, cost.count, cost.frequency);
  const overpay = cost.totalInterest - bank.totalInterest;
  return {
    samplePct,
    benchmarkInstalment: bank.instalment,
    benchmarkInterest: bank.totalInterest,
    overpay,
    isFair: overpay <= 0,
  };
}

export interface SavingVsOffer {
  months: number;
  bankInstalment: number;
  bankInterest: number;
  saving: number;
}

/** Offer cost minus a bank loan's interest for the same amount over the offer's own tenure. */
export function savingVsOffer(
  offerTerms: LoanTerms,
  offerCost: CostResult,
  samplePct = DEFAULT_SAMPLE_RATE_PCT,
): SavingVsOffer {
  const months = tenureMonths(offerTerms.frequency, offerTerms.count);
  const bank = reducingLoan(offerTerms.principal, samplePct, months, "monthly");
  return {
    months,
    bankInstalment: bank.instalment,
    bankInterest: bank.totalInterest,
    saving: offerCost.totalInterest - bank.totalInterest,
  };
}

/** Gold value needed for a gold loan at a loan-to-value ratio (0.85 = 85%). */
export function goldNeeded(amount: number, ltv: number): number {
  return amount / ltv;
}

/** Everything Door 2 needs about an existing loan, in one call. */
export function analyseExistingLoan(terms: LoanTerms, samplePct = DEFAULT_SAMPLE_RATE_PCT) {
  const cost = loanCost(terms);
  if (!cost.ok) return cost;
  return {
    ok: true as const,
    cost,
    benchmark: benchmark(cost, samplePct),
    balance: balance(terms),
  };
}
