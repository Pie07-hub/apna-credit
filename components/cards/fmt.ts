// Display helpers for cards. Every value passed in comes from an engine result; these only round
// and format it by the brief 3.4 rules. No rupee or rate literal lives in a component.

import {
  oneDecimal,
  roundDerivedTotal,
  roundInstalment,
  rupees,
  wholeRate,
  type Frequency,
  type Verdict,
} from "@/lib/finance";
import type { Speed } from "@/lib/recommend";

/** A user-given amount, exactly: "₹20,000". */
export const amt = (n: number) => rupees(n);
/** A derived total, interest or saving: "≈₹1,670" at ₹1,000 or more, else the nearest rupee. */
export const approx = (n: number) => `≈${rupees(roundDerivedTotal(n))}`;
/** A derived instalment, to the nearest rupee. */
export const inst = (n: number) => rupees(roundInstalment(n));
/** Whole rupees per ₹100 per year. */
export const rate = (pct: number) => rupees(wholeRate(pct));
/** The small "(≈70.1% सालाना)" text. */
export const pctSmall = (pct: number) => `(≈${oneDecimal(pct)}% सालाना)`;
export const pctSmallEn = (pct: number) => `(≈${oneDecimal(pct)}% a year)`;
export const pct1 = (pct: number) => `${oneDecimal(pct)}%`;
/** Burden as "₹35" out of every ₹100. */
export const per100 = (n: number) => rupees(Math.round(n));

export const FREQ_HI: Record<Frequency, string> = { daily: "रोज़", weekly: "हर हफ़्ते", monthly: "हर महीने" };
export const FREQ_EN: Record<Frequency, string> = { daily: "a day", weekly: "a week", monthly: "a month" };
export const UNIT_HI: Record<Frequency, string> = { daily: "दिन", weekly: "हफ़्ते", monthly: "महीने" };
export const UNIT_EN: Record<Frequency, string> = { daily: "days", weekly: "weeks", monthly: "months" };

export const VERDICT: Record<Verdict, { hi: string; en: string; icon: string; fg: string; bg: string }> = {
  safe: { hi: "ठीक है", en: "Okay", icon: "✓", fg: "text-safe", bg: "bg-safe-bg" },
  tight: { hi: "थोड़ा तंग", en: "A bit tight", icon: "!", fg: "text-tight", bg: "bg-tight-bg" },
  risky: { hi: "जोखिम", en: "Risky", icon: "✕", fg: "text-risky", bg: "bg-risky-bg" },
};

export const SPEED_HI: Record<Speed, string> = {
  same_day: "उसी दिन",
  days_to_weeks: "कुछ दिन से कुछ हफ़्ते",
  weeks: "कुछ हफ़्ते",
};
export const SPEED_EN: Record<Speed, string> = {
  same_day: "Same day",
  days_to_weeks: "A few days to weeks",
  weeks: "A few weeks",
};

export const SAMPLE_TAG = "सैंपल रेट, बैंक से पक्का करें";
export const SAMPLE_TAG_EN = "Sample rate, confirm with the bank";
