// Rank formal options for a need (brief 5.3). The user's offer and informal loans are added only
// as "sirf tulna ke liye" rows. A private lender or an app is never recommended.

import {
  afford,
  formatINR,
  goldNeeded,
  loanCost,
  reducingLoan,
  roundUpThousand,
  savingVsOffer,
  scaleTerms,
  tenureLadder,
  toDaily,
  type AffordResult,
  type CostResult,
  type LadderStep,
  type LoanTerms,
  type ReducingLoan,
  type SavingVsOffer,
} from "../finance";
import type { BusinessType, LenderType, Purpose } from "../nlu/slots";
import { ltvFor, OPTIONS, SPEED_RANK, type OptionId, type OptionRecord } from "./options";

export interface RankInput {
  amount: number;
  purpose: Purpose;
  businessType?: BusinessType;
  /** Days until the money is needed. 7 or fewer sorts by speed first. */
  urgencyDays?: number;
  hasGold?: boolean;
  /** Rough values the user gave; unknown when not said. */
  goldValue?: number;
  hasFd?: boolean;
  fdValue?: number;
  hasProperty?: boolean;
  /** How earlier formal loans went. */
  history?: "ontime" | "late" | "never";
  /** CIBIL band, never the number. */
  score?: "high" | "mid" | "low";
  /** Starting a new unit (PMEGP is worth asking about). */
  newUnit?: boolean;
  /** Needed for affordability. Without it, options are ranked by cost only. */
  profile?: { dailyEarnings: number; dailyHousehold: number };
  /** Existing daily instalments (from Door 2 or the "koi aur loan" question). */
  existingDaily?: number;
  /** Has the user already taken an earlier SVANidhi tranche? */
  svanidhiTranche?: 1 | 2 | 3;
  offer?: LoanTerms & { lenderType?: LenderType };
  /** An informal loan's terms (for example Pappu bhai's), scaled to the amount for comparison. */
  informal?: LoanTerms & { lenderName?: string };
}

export type Note =
  | "personal_no_formal"
  | "svanidhi_subsidy"
  | "gold_loss"
  | "app_rbi_list"
  | "all_risky"
  | "build_history"
  | "secured_first"
  | "unsecured_ok"
  | "property_option"
  | "property_not_needed"
  | "pmegp"
  /** Phase 5.3 (A6): a first-time personal borrower is shown the bank unsecured loan with this caveat. */
  | "record_caveat";

/** Property is worth mortgaging only for a large need. */
export const PROPERTY_FLOOR = 500000;

export interface RankedOption {
  id: OptionId;
  record: OptionRecord;
  /** Sample rate, per ₹100 per year. */
  ratePct: number;
  subsidyPct: number;
  /** Rate minus subsidy: what ranking uses. */
  effectiveRatePct: number;
  months: number;
  loan: ReducingLoan;
  afford?: AffordResult;
  ladder?: LadderStep[];
  goldNeeded?: number;
  /** Rounded up to the next ₹1,000: "≈ ₹59,000 ke gehne". */
  goldNeededDisplay?: number;
  warnings: ("gold_loss")[];
}

export interface Ineligible {
  id: OptionId;
  reason_hi: string;
  reason_en: string;
}

export interface ComparisonRow {
  kind: "offer" | "informal";
  comparisonOnly: true;
  terms: LoanTerms;
  cost: CostResult;
  afford?: AffordResult;
  /** Offer cost minus the top option's interest over the offer's own tenure. */
  savingVsTop?: SavingVsOffer;
  lenderType?: LenderType;
  lenderName?: string;
}

export interface RankResult {
  /** Up to three formal options, best first. options[0] is "सबसे सही". */
  options: RankedOption[];
  ineligible: Ineligible[];
  comparison: ComparisonRow[];
  notes: Note[];
}

function eligibility(o: OptionRecord, input: RankInput, ignoreRecord = false): { ok: true; months: number[] } | { ok: false; reason: Ineligible } {
  const no = (hi = o.ineligible_hi, en = o.ineligible_en) => ({ ok: false as const, reason: { id: o.id, reason_hi: hi, reason_en: en } });
  const e = o.eligibility;
  if (!e.purposes.includes(input.purpose)) return no();
  if (e.business_types && !(input.businessType && e.business_types.includes(input.businessType))) return no();
  if (e.requires_gold && !input.hasGold) return no();
  if (e.requires_fd && !input.hasFd) return no();
  if (e.requires_good_record && !ignoreRecord && !(input.score !== "low" && input.history !== "late" && (input.history === "ontime" || input.score === "high"))) return no();
  const value = o.collateral === "gold" ? input.goldValue : o.collateral === "fd" ? input.fdValue : undefined;
  const ltv = ltvFor(o, input.amount);
  if (value !== undefined && ltv && value * ltv < input.amount) {
    const what = o.collateral === "fd" ? "FD" : "सोने";
    return no(`आपकी ${what} से इतनी रकम नहीं बनेगी`, `Your ${o.collateral === "fd" ? "FD" : "gold"} doesn't cover this amount`);
  }
  if (input.amount < o.min_amt || input.amount > o.max_amt) {
    return no(
      `ये ₹${formatINR(o.min_amt)} से ₹${formatINR(o.max_amt)} तक के लिए है`,
      `This is for ₹${formatINR(o.min_amt)} to ₹${formatINR(o.max_amt)}`,
    );
  }
  if (o.tranches) {
    const tranche = input.svanidhiTranche ?? 1;
    const t = o.tranches[tranche - 1];
    if (!t || input.amount > t.max_amt) {
      return no(
        `पहली बार ₹${formatINR(o.first_time_max ?? o.tranches[0].max_amt)} तक; अगली किस्त समय पर चुकाने के बाद`,
        `First time up to ₹${formatINR(o.first_time_max ?? o.tranches[0].max_amt)}; more after timely repayment`,
      );
    }
    return { ok: true, months: [t.months] };
  }
  return { ok: true, months: o.tenure_months };
}

function price(o: OptionRecord, months: number[], input: RankInput): RankedOption {
  const ratePct = o.rate_max;
  const isMudra = o.id === "mudra_shishu" || o.id === "mudra_kishore";
  let chosenMonths = months[0];
  let loan = reducingLoan(input.amount, ratePct, chosenMonths, "monthly");
  let aff: AffordResult | undefined;
  let ladder: LadderStep[] | undefined;
  if (input.profile) {
    const profile = { ...input.profile, existingDaily: input.existingDaily ?? 0 };
    if (isMudra) {
      const l = tenureLadder(input.amount, ratePct, profile, months);
      chosenMonths = l.chosen.months;
      loan = l.chosen.loan;
      aff = l.chosen.afford;
      ladder = l.steps;
    } else {
      aff = afford({ ...profile, newDaily: loan.dailyEquivalent });
    }
  }
  const r: RankedOption = {
    id: o.id,
    record: o,
    ratePct,
    subsidyPct: o.subsidy_pct,
    effectiveRatePct: ratePct - o.subsidy_pct,
    months: chosenMonths,
    loan,
    afford: aff,
    ladder,
    warnings: [],
  };
  const ltv = ltvFor(o, input.amount);
  if (o.collateral === "gold" && ltv) {
    r.goldNeeded = goldNeeded(input.amount, ltv);
    r.goldNeededDisplay = roundUpThousand(r.goldNeeded);
    r.warnings.push("gold_loss");
  }
  return r;
}

/** Unlisted when the user simply does not have the thing: an "FD चाहिए" row would only be noise. */
const QUIET = new Set<OptionId>(["fd_loan_bank", "bank_unsecured"]);

export function rank(input: RankInput): RankResult {
  const notes: Note[] = [];
  const ineligible: Ineligible[] = [];
  let priced: RankedOption[] = [];

  for (const o of OPTIONS) {
    const e = eligibility(o, input);
    if (e.ok) priced.push(price(o, e.months, input));
    else if (!QUIET.has(o.id)) ineligible.push(e.reason);
  }

  // Drop risky options unless nothing else is left.
  const notRisky = priced.filter((p) => p.afford?.verdict !== "risky");
  if (notRisky.length) priced = notRisky;
  else if (priced.length) notes.push("all_risky");

  // Cheapest safe option first (yearly cost after any subsidy); on a tie, the pledged one first.
  // After a late repayment, the secured options lead: they are the ones likely to be given.
  const urgent = input.urgencyDays !== undefined && input.urgencyDays <= 7;
  const secured = (p: RankedOption) => (p.record.collateral === "none" ? 1 : 0);
  priced.sort((a, b) => {
    if (input.history === "late" && secured(a) !== secured(b)) return secured(a) - secured(b);
    if (urgent) {
      const s = SPEED_RANK[a.record.speed] - SPEED_RANK[b.record.speed];
      if (s !== 0) return s;
    }
    return a.effectiveRatePct - b.effectiveRatePct || secured(a) - secured(b);
  });
  const options = priced.slice(0, 3);

  // Phase 5.3 (A6): never a dead end for a personal need. With no record yet (not a late one), the bank
  // unsecured loan is still worth asking about, with a caveat that the bank looks at the record.
  if (input.purpose === "personal" && !options.length && input.history !== "late" && input.score !== "low") {
    const bank = OPTIONS.find((o) => o.id === "bank_unsecured");
    const e = bank && eligibility(bank, input, true);
    if (bank && e && e.ok) {
      options.push(price(bank, e.months, input));
      notes.push("record_caveat");
    }
  }
  if (input.purpose === "personal" && !options.length) notes.push("personal_no_formal");
  if (options.some((o) => o.subsidyPct > 0)) notes.push("svanidhi_subsidy");
  if (options.some((o) => o.warnings.includes("gold_loss"))) notes.push("gold_loss");
  // Credit history changes the advice in words only; there are no invented cut-offs.
  if (input.history === "never" && options.some((o) => o.id === "mudra_shishu" || o.id === "pm_svanidhi")) notes.push("build_history");
  if (input.history === "late" && options.some((o) => o.record.collateral !== "none")) notes.push("secured_first");
  if (input.score === "high" && priced.some((o) => o.id === "bank_unsecured")) notes.push("unsecured_ok");
  if (input.hasProperty) notes.push(input.amount > PROPERTY_FLOOR ? "property_option" : "property_not_needed");
  if (input.newUnit && input.purpose === "business") notes.push("pmegp");

  const comparison: ComparisonRow[] = [];
  const affordFor = (daily: number) =>
    input.profile ? afford({ ...input.profile, existingDaily: input.existingDaily ?? 0, newDaily: daily }) : undefined;

  if (input.offer) {
    const cost = loanCost(input.offer);
    if (cost.ok) {
      comparison.push({
        kind: "offer",
        comparisonOnly: true,
        terms: input.offer,
        cost,
        afford: affordFor(toDaily(input.offer.instalment, input.offer.frequency)),
        savingVsTop: options[0] ? savingVsOffer(input.offer, cost, options[0].ratePct) : undefined,
        lenderType: input.offer.lenderType,
      });
      if (input.offer.lenderType === "app") notes.push("app_rbi_list");
    }
  }
  if (input.informal) {
    const scaled = scaleTerms(input.informal, input.amount);
    const cost = loanCost(scaled);
    if (cost.ok) {
      comparison.push({
        kind: "informal",
        comparisonOnly: true,
        terms: scaled,
        cost,
        afford: affordFor(toDaily(scaled.instalment, scaled.frequency)),
        lenderType: "moneylender",
        lenderName: input.informal.lenderName,
      });
    }
  }

  return { options, ineligible, comparison, notes };
}
