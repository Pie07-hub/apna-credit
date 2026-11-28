import { DAYS_PER_PERIOD, PERIODS_PER_YEAR, type Frequency } from "./types";

/** EMI = P*r / (1 - (1+r)^-n), with r = annualRate / periods per year. annualRatePct is in percent. */
export function emi(principal: number, annualRatePct: number, n: number, ppy: number): number {
  const r = annualRatePct / 100 / ppy;
  if (r === 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

export interface ReducingLoan {
  principal: number;
  annualRatePct: number;
  frequency: Frequency;
  count: number;
  instalment: number;
  totalRepay: number;
  totalInterest: number;
  dailyEquivalent: number;
}

/** A reducing-balance loan at a sample rate, as a bank would quote it. */
export function reducingLoan(
  principal: number,
  annualRatePct: number,
  count: number,
  frequency: Frequency = "monthly",
): ReducingLoan {
  const instalment = emi(principal, annualRatePct, count, PERIODS_PER_YEAR[frequency]);
  const totalRepay = instalment * count;
  return {
    principal,
    annualRatePct,
    frequency,
    count,
    instalment,
    totalRepay,
    totalInterest: totalRepay - principal,
    dailyEquivalent: instalment / DAYS_PER_PERIOD[frequency],
  };
}
