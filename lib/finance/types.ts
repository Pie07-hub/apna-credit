// Shared finance types. Pure TypeScript, no runtime dependencies.

export type Frequency = "daily" | "weekly" | "monthly";

export const PERIODS_PER_YEAR: Record<Frequency, number> = {
  daily: 365,
  weekly: 52,
  monthly: 12,
};

/** Days in one instalment period, used to turn any instalment into a per-day amount. */
export const DAYS_PER_PERIOD: Record<Frequency, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
};

/** A level-instalment loan as the user describes it. */
export interface LoanTerms {
  /** Loan amount on paper (before any upfront fee is cut). */
  principal: number;
  /** Fees cut upfront or paid at the start. 0 when known to be none. */
  fees: number;
  instalment: number;
  frequency: Frequency;
  /** Total number of instalments. */
  count: number;
  /** Instalments already paid, if known. */
  paid?: number;
}

export type FinanceErrorCode = "NEGATIVE_COST_ERROR" | "INVALID_INPUT";

export interface FinanceError {
  ok: false;
  error: FinanceErrorCode;
  message: string;
}

export interface CostResult {
  ok: true;
  /** CF0: the cash actually received. */
  cashReceived: number;
  totalRepay: number;
  /** Total repayments minus cash received. */
  totalInterest: number;
  /** Periodic IRR as a fraction (0.0019 = 0.19% per period). */
  periodicRate: number;
  /** Headline: periodic rate times periods per year, in percent. */
  nominalAnnualPct: number;
  /** Compounded yearly rate in percent. Shown only in the expander. */
  effectiveAnnualPct: number;
  /** totalInterest / cashReceived * 100: the "sunne mein" number. */
  flatPer100Term: number;
  /** Instalment turned into a per-day amount. */
  dailyEquivalent: number;
  frequency: Frequency;
  count: number;
}

export type CostOutcome = CostResult | FinanceError;
