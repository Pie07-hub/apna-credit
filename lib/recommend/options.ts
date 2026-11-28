// Typed access to data/options.json. Every rate is a sample: "Sample rate, bank se pakka karein".

import raw from "../../data/options.json";
import type { BusinessType, Purpose } from "../nlu/slots";

export type OptionId = "mudra_shishu" | "mudra_kishore" | "pm_svanidhi" | "gold_loan_bank";
export type Speed = "same_day" | "days_to_weeks" | "weeks";

export interface OptionRecord {
  id: OptionId;
  name_hi: string;
  name_en: string;
  min_amt: number;
  max_amt: number;
  rate_min: number;
  /** The sample rate used for every calculation. */
  rate_max: number;
  subsidy_pct: number;
  fee_pct_sample: number;
  tenure_months: number[];
  tranches?: { max_amt: number; months: number }[];
  first_time_max?: number;
  ltv?: number;
  collateral: "none" | "gold";
  speed: Speed;
  docs: string[];
  docs_en: string[];
  where_hi: string;
  where_en: string;
  eligibility: { purposes: Purpose[]; business_types?: BusinessType[]; requires_gold?: boolean };
  ineligible_hi: string;
  ineligible_en: string;
  source_url: string;
  source_status: "sample" | "official-limit";
  last_checked: string;
  notes: string[];
}

export const OPTIONS: OptionRecord[] = (raw as { options: OptionRecord[] }).options;

export function getOption(id: OptionId): OptionRecord {
  const o = OPTIONS.find((x) => x.id === id);
  if (!o) throw new Error(`unknown option ${id}`);
  return o;
}

export const SPEED_RANK: Record<Speed, number> = { same_day: 0, days_to_weeks: 1, weeks: 2 };
