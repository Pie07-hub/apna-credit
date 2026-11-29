// Closing a running loan early with a cheaper one (Phase 4 A5, old-loan path).
// The amount needed to close is the outstanding principal at the loan's own rate (the present value of
// the instalments left), which holds only if the lender accepts it. Sample rates only.

import { loanCost, reducingLoan, tenureMonths, type BalanceResult, type LoanTerms } from "../finance";
import { ltvFor, OPTIONS, type OptionId } from "./options";

export interface RefinanceResult {
  optionId: OptionId;
  name_hi: string;
  name_en: string;
  ratePct: number;
  /** What the current lender would need to close the loan today. */
  payoff: number;
  /** What is still to be paid if nothing changes. */
  remainingPayments: number;
  months: number;
  instalment: number;
  /** remainingPayments minus (payoff plus the new loan's interest). */
  saving: number;
}

export function refinance(
  terms: LoanTerms,
  bal: BalanceResult,
  assets: { hasFd?: boolean; fdValue?: number; hasGold?: boolean; goldValue?: number },
  business: boolean,
): RefinanceResult | null {
  const cost = loanCost(terms);
  if (!cost.ok || bal.remainingCount <= 0) return null;
  const r = cost.periodicRate;
  const k = bal.remainingCount;
  const payoff = r > 0 ? (terms.instalment * (1 - Math.pow(1 + r, -k))) / r : terms.instalment * k;
  const months = Math.max(1, tenureMonths(terms.frequency, k));
  const covers = (id: OptionId, value?: number) => {
    const o = OPTIONS.find((x) => x.id === id)!;
    const ltv = ltvFor(o, payoff) ?? 0;
    return value === undefined || value * ltv >= payoff;
  };
  const candidates: OptionId[] = [];
  if (assets.hasFd && covers("fd_loan_bank", assets.fdValue)) candidates.push("fd_loan_bank");
  if (assets.hasGold && covers("gold_loan_bank", assets.goldValue)) candidates.push("gold_loan_bank");
  if (business) candidates.push(payoff <= 50000 ? "mudra_shishu" : "mudra_kishore");
  const priced = candidates
    .map((id) => OPTIONS.find((x) => x.id === id)!)
    .filter((o) => payoff >= o.min_amt && payoff <= o.max_amt)
    .sort((a, b) => a.rate_max - b.rate_max);
  const best = priced[0];
  if (!best) return null;
  const loan = reducingLoan(payoff, best.rate_max, months, "monthly");
  const remainingPayments = bal.remainingAmount;
  return {
    optionId: best.id,
    name_hi: best.name_hi,
    name_en: best.name_en,
    ratePct: best.rate_max,
    payoff,
    remainingPayments,
    months,
    instalment: loan.instalment,
    saving: remainingPayments - (payoff + loan.totalInterest),
  };
}
