// Finale B1: "हिसाब देखिए", step by step in plain Hindi, how "₹70 per ₹100 a year" comes out of the loan.
// Every number is an engine field (lib/finance) or its display rounding: no new maths here.

import { oneDecimal, PERIODS_PER_YEAR, roundDerivedTotal, rupees, wholeRate, type Frequency } from "../finance";
import type { Door2Result } from "./types";

export interface BehindStep {
  /** Short label: "हाथ में आए". */
  k: string;
  hi: string;
  en: string;
}

const EACH_HI: Record<Frequency, string> = { daily: "रोज़", weekly: "हर हफ़्ते", monthly: "हर महीने" };
const EACH_EN: Record<Frequency, string> = { daily: "a day", weekly: "a week", monthly: "a month" };
const PERIOD_HI: Record<Frequency, string> = { daily: "दिन", weekly: "हफ़्ते", monthly: "महीने" };

/** The periodic rate as a percentage with enough places to read: 0.191%. */
const periodic = (fraction: number) => `${(fraction * 100).toFixed(fraction * 100 < 1 ? 3 : 2)}%`;

export function behindTheNumber(r: Door2Result): BehindStep[] {
  const { cost: c, terms: t, benchmark: b } = r;
  const f = c.frequency;
  const ppy = PERIODS_PER_YEAR[f];
  const fees = t.fees ?? 0;
  const steps: BehindStep[] = [
    fees > 0
      ? {
          k: "हाथ में आए",
          hi: `${rupees(t.principal)} लिए, ${rupees(fees)} फ़ीस कटी, तो हाथ में ${rupees(c.cashReceived)} आए।`,
          en: `Borrowed ${rupees(t.principal)}, ${rupees(fees)} fee cut, so ${rupees(c.cashReceived)} in hand.`,
        }
      : { k: "हाथ में आए", hi: `हाथ में ${rupees(c.cashReceived)} आए।`, en: `${rupees(c.cashReceived)} in hand.` },
    {
      k: "किस्तें",
      hi: `${EACH_HI[f]} ${rupees(t.instalment)}, ${c.count} किस्तें।`,
      en: `${rupees(t.instalment)} ${EACH_EN[f]}, ${c.count} instalments.`,
    },
    {
      k: "कुल लौटाएँगे",
      hi: `${rupees(t.instalment)} × ${c.count} = ${rupees(c.totalRepay)}, यानी ${rupees(roundDerivedTotal(c.totalInterest))} ऊपर से।`,
      en: `${rupees(t.instalment)} × ${c.count} = ${rupees(c.totalRepay)}, so ${rupees(roundDerivedTotal(c.totalInterest))} on top.`,
    },
    {
      k: "असली दर (IRR)",
      hi: `हाथ में आए पैसे और हर किस्त की तारीख से: हर ${PERIOD_HI[f]} लगभग ${periodic(c.periodicRate)}।`,
      en: `From the cash in hand and each instalment date: about ${periodic(c.periodicRate)} per ${f === "daily" ? "day" : f === "weekly" ? "week" : "month"}.`,
    },
    {
      k: "साल का हिसाब",
      hi: `साल में ${ppy} किस्तें: ${periodic(c.periodicRate)} × ${ppy} = हर ₹100 पे साल का लगभग ${rupees(wholeRate(c.nominalAnnualPct))} (≈${oneDecimal(c.nominalAnnualPct)}%)।`,
      en: `${ppy} instalments a year: ${periodic(c.periodicRate)} × ${ppy} = about ${rupees(wholeRate(c.nominalAnnualPct))} per ₹100 a year (≈${oneDecimal(c.nominalAnnualPct)}%).`,
    },
    {
      k: "इतना क्यों",
      hi: "आप हर किस्त में पैसा लौटाते जाते हैं, पर ब्याज पूरी रकम का दे रहे हैं।",
      en: "You keep repaying with every instalment, but pay interest on the full amount.",
    },
    {
      k: "बैंक सैंपल",
      hi:
        `वही पैसा, वही किस्तें, ${Number(oneDecimal(b.samplePct))}% सालाना घटते बैलेंस पर: ब्याज लगभग ${rupees(roundDerivedTotal(b.benchmarkInterest))}।` +
        (b.isFair ? "" : ` आप लगभग ${rupees(roundDerivedTotal(b.overpay))} ज़्यादा दे रहे हैं।`),
      en:
        `Same cash, same instalments, at ${Number(oneDecimal(b.samplePct))}% a year on a reducing balance: about ${rupees(roundDerivedTotal(b.benchmarkInterest))} interest.` +
        (b.isFair ? "" : ` You pay about ${rupees(roundDerivedTotal(b.overpay))} more.`),
    },
  ];
  return steps;
}
