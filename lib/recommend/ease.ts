// Finale F3: how easy each ranked option is likely to be to get approved, from what the caller already said
// and only the eligibility facts in data/options.json. An estimate: the bank decides. The ranking and rates
// are untouched; this only adds a label.

import type { OptionId } from "./options";
import type { RankedOption, RankInput, RankResult } from "./rank";

export type Ease = "आसान" | "ठीक-ठाक" | "मुश्किल";
export const EASE_EN: Record<Ease, string> = { आसान: "easy", "ठीक-ठाक": "fair", मुश्किल: "hard" };

export interface EaseLabel {
  ease: Ease;
  reason_hi: string;
  reason_en: string;
  /** The data field the label came from. */
  from: string;
}

/** The label for one ranked option, or undefined when the data holds no fact for it. */
export function approvalEase(o: RankedOption, input: RankInput): EaseLabel | undefined {
  const e = o.record.eligibility;
  const id: OptionId = o.id;
  // Secured by the caller's own deposit or gold (rank() only lists these when the caller has them).
  if (e.requires_fd && input.hasFd)
    return { ease: "आसान", reason_hi: "लोन आपकी अपनी FD की गारंटी पर बनता है", reason_en: "the loan is secured by your own FD", from: "options.json fd_loan_bank eligibility.requires_fd, collateral" };
  if (e.requires_gold && input.hasGold)
    return { ease: "आसान", reason_hi: "लोन आपके अपने सोने की गारंटी पर बनता है", reason_en: "the loan is secured by your own gold", from: "options.json gold_loan_bank eligibility.requires_gold, collateral" };
  if (e.business_types && input.businessType && e.business_types.includes(input.businessType))
    return { ease: "आसान", reason_hi: "यह योजना ठेला, रेहड़ी वालों के लिए ही बनी है", reason_en: "this scheme is made for street vendors like you", from: "options.json pm_svanidhi eligibility.business_types" };
  if (id === "mudra_shishu" || id === "mudra_kishore")
    return { ease: "ठीक-ठाक", reason_hi: "बैंक आपके काम-धंधे का सबूत देखेगा", reason_en: "the bank checks proof of your business", from: `options.json ${id} eligibility.purposes, docs` };
  if (e.requires_good_record)
    return { ease: "मुश्किल", reason_hi: "बिना गारंटी के बैंक अच्छा रिकॉर्ड और कमाई का सबूत माँगता है", reason_en: "without security the bank asks for a good record and proof of income", from: "options.json bank_unsecured eligibility.requires_good_record, docs" };
  return undefined;
}

const ORDER: Ease[] = ["आसान", "ठीक-ठाक"];

/** The easiest option to get approved, in ranking order among equals. Undefined when nothing is easy or fair. */
export function easiest(r: RankResult, input: RankInput): { option: RankedOption; label: EaseLabel } | undefined {
  for (const want of ORDER) {
    for (const option of r.options) {
      const label = approvalEase(option, input);
      if (label?.ease === want) return { option, label };
    }
  }
  return undefined;
}
