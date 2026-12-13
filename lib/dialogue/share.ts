// Phase 5.2 D: the WhatsApp share text. Rates per ₹100 and the loan's quoted period only: never the
// lender's name, the amounts or any personal detail. Pure; every number comes from the engine result.

import { wholeRate, type Frequency } from "../finance";
import type { RankResult } from "../recommend";
import type { Door2Result } from "./types";

export const SHARE_URL = "https://apna-credit.vercel.app";
const UNIT: Record<Frequency, string> = { daily: "दिन", weekly: "हफ़्ते", monthly: "महीने" };
const TAIL = `आप भी अपने लोन का असली खर्च जानिए, बिना कागज़: ${SHARE_URL}`;

/** Finale B2: a one-line verdict on top of the share text. */
export const verdictLine = (costly: boolean) => (costly ? "फ़ैसला: महँगा है।" : "फ़ैसला: ठीक है।");

/** Old loan: "साल का लगभग ₹70 हर ₹100 … सुनने में 100 दिन में 10% लगता था". */
export function shareOldLoan(r: Door2Result): string {
  const c = r.cost;
  return `${verdictLine(!r.benchmark.isFair)}\nमेरा लोन असल में साल का लगभग ₹${wholeRate(c.nominalAnnualPct)} हर ₹100 पड़ रहा था, सुनने में ${c.count} ${UNIT[c.frequency]} में ${Math.round(c.flatPer100Term)}% लगता था। ${TAIL}`;
}

/** New loan: the top option by its kind (never a lender's name), its rate, and the saving per ₹100 against an offer. */
export function shareNewLoan(rank: RankResult): string | undefined {
  const top = rank.options[0];
  if (!top) return undefined;
  const topRate = wholeRate(top.effectiveRatePct);
  const offer = rank.comparison.find((c) => c.kind === "offer");
  const name = top.record.name_hi;
  if (offer) {
    const offerRate = wholeRate(offer.cost.nominalAnnualPct);
    const saved = offerRate - topRate;
    if (saved > 0)
      return `${verdictLine(true)}\nमुझे मिला लोन ऑफ़र असल में साल का लगभग ₹${offerRate} हर ₹100 पड़ रहा था, जबकि ${name} लगभग ₹${topRate} में मिल सकता है, यानी हर ₹100 पर साल का लगभग ₹${saved} कम। ${TAIL}`;
  }
  return `${verdictLine(false)}\nमेरे काम के लिए सबसे सस्ता रास्ता ${name} निकला, साल का लगभग ₹${topRate} हर ₹100 (सैंपल रेट)। ${TAIL}`;
}

/** Finale B2: the "कागज़ तैयार रखिए" list for the top option, to share. No amounts, no personal details. */
export function shareDocs(rank: RankResult): string | undefined {
  const top = rank.options[0];
  const docs = top?.record.docs;
  if (!top || !docs?.length) return undefined;
  return `${top.record.name_hi} के लिए कागज़ तैयार रखिए:\n${docs.map((d) => `• ${d}`).join("\n")}\nअपने बैंक की ब्रांच में पूछिए। ${TAIL}`;
}

/** wa.me link for browsers without navigator.share. */
export const waLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
