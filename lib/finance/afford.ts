import { reducingLoan, type ReducingLoan } from "./emi";

export type Verdict = "safe" | "tight" | "risky";

export interface AffordInput {
  /** E: daily earnings after stock costs. */
  dailyEarnings: number;
  /** H: daily household spend. */
  dailyHousehold: number;
  /** X: existing daily instalments (monthly / 30, weekly / 7). */
  existingDaily: number;
  /** N: the new daily instalment. */
  newDaily: number;
}

export interface AffordResult {
  /** (X + N) / E, as a fraction. */
  burden: number;
  /** Rupees of every ₹100 earned that go to instalments. */
  burdenPer100: number;
  /** E - H - X - N. */
  spare: number;
  /** max(10% of E, ₹50). */
  buffer: number;
  totalDailyOutgo: number;
  verdict: Verdict;
}

export const MIN_BUFFER = 50;
export const RISKY_BURDEN = 0.5;
export const TIGHT_BURDEN = 0.3;

export function bufferFor(dailyEarnings: number): number {
  return Math.max(0.1 * dailyEarnings, MIN_BUFFER);
}

/**
 * risky if spare < 0 or burden > 50%; tight if spare < buffer or burden > 30%; safe otherwise.
 * Callers must ask for E and H before asking for a verdict.
 */
export function afford(input: AffordInput): AffordResult {
  const { dailyEarnings: E, dailyHousehold: H, existingDaily: X, newDaily: N } = input;
  if (!(E > 0) || !(H >= 0)) throw new Error("afford: earnings and household spend are required");
  const totalDailyOutgo = X + N;
  const burden = totalDailyOutgo / E;
  const spare = E - H - X - N;
  const buffer = bufferFor(E);
  let verdict: Verdict = "safe";
  if (spare < 0 || burden > RISKY_BURDEN) verdict = "risky";
  else if (spare < buffer || burden > TIGHT_BURDEN) verdict = "tight";
  return { burden, burdenPer100: burden * 100, spare, buffer, totalDailyOutgo, verdict };
}

export interface LadderStep {
  months: number;
  loan: ReducingLoan;
  afford: AffordResult;
}

export interface LadderResult {
  chosen: LadderStep;
  steps: LadderStep[];
}

/**
 * Tenure ladder (Mudra only): try 12, 18, then 24 months and pick the shortest that is safe.
 * If none is safe, return the first rung with its verdict.
 */
export function tenureLadder(
  amount: number,
  annualRatePct: number,
  profile: { dailyEarnings: number; dailyHousehold: number; existingDaily: number },
  rungs: number[] = [12, 18, 24],
): LadderResult {
  const steps: LadderStep[] = [];
  for (const months of rungs) {
    const loan = reducingLoan(amount, annualRatePct, months, "monthly");
    const a = afford({ ...profile, newDaily: loan.dailyEquivalent });
    const step = { months, loan, afford: a };
    steps.push(step);
    if (a.verdict === "safe") return { chosen: step, steps };
  }
  return { chosen: steps[0], steps };
}
