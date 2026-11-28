import { levelIrr } from "./irr";
import {
  DAYS_PER_PERIOD,
  PERIODS_PER_YEAR,
  type CostOutcome,
  type Frequency,
  type LoanTerms,
} from "./types";

/** Instalment as a per-day amount: daily as is, weekly / 7, monthly / 30. */
export function toDaily(instalment: number, frequency: Frequency): number {
  return instalment / DAYS_PER_PERIOD[frequency];
}

/** The real cost of a loan, from the cash actually received and the instalments. */
export function loanCost(terms: LoanTerms): CostOutcome {
  const { principal, fees, instalment, frequency, count } = terms;
  const cashReceived = principal - (fees || 0);
  const irr = levelIrr(cashReceived, instalment, count);
  if (!irr.ok) {
    return {
      ok: false,
      error: irr.error,
      message:
        irr.error === "NEGATIVE_COST_ERROR"
          ? "Total repayments are below the cash received."
          : "Loan terms are incomplete or not positive.",
    };
  }
  const ppy = PERIODS_PER_YEAR[frequency];
  const i = irr.rate;
  const totalRepay = instalment * count;
  const totalInterest = totalRepay - cashReceived;
  return {
    ok: true,
    cashReceived,
    totalRepay,
    totalInterest,
    periodicRate: i,
    nominalAnnualPct: i * ppy * 100,
    effectiveAnnualPct: (Math.pow(1 + i, ppy) - 1) * 100,
    flatPer100Term: (totalInterest / cashReceived) * 100,
    dailyEquivalent: toDaily(instalment, frequency),
    frequency,
    count,
  };
}

export type QuotedPeriod = "month" | "year";

export type QuotedRateOutcome =
  | { ok: true; per100PerYear: number }
  | { ok: false; clarify: "period" };

/**
 * "X rupaye saikda" means X per 100 per month only when the user says mahina.
 * With no period the caller must ask "Mahine ka ya saal ka?".
 */
export function quotedRateToAnnual(per100: number, period?: QuotedPeriod): QuotedRateOutcome {
  if (period === "month") return { ok: true, per100PerYear: per100 * 12 };
  if (period === "year") return { ok: true, per100PerYear: per100 };
  return { ok: false, clarify: "period" };
}

/** Same loan scaled to a different amount, for example a moneylender's terms applied to ₹50,000. */
export function scaleTerms(terms: LoanTerms, newPrincipal: number): LoanTerms {
  const k = newPrincipal / terms.principal;
  return {
    ...terms,
    principal: newPrincipal,
    fees: (terms.fees || 0) * k,
    instalment: terms.instalment * k,
    paid: undefined,
  };
}

/** Approximate tenure in months, used to compare an offer with a bank loan over the same time. */
export function tenureMonths(frequency: Frequency, count: number): number {
  const months = (count * DAYS_PER_PERIOD[frequency]) / 30;
  return frequency === "monthly" ? count : Math.max(1, Math.round(months));
}
