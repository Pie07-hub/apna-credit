import type { Card } from "@/lib/dialogue";
import { amt, FREQ_EN, FREQ_HI, UNIT_HI } from "./fmt";
import { CardShell, Row } from "./Shell";

type ReadBackCard = Extract<Card, { type: "readBack" }>;

/** Every money number read back before anything is computed. "Haan" here is the only way to compute. */
export function ReadBack({
  card,
  subtitles,
  active,
  onYes,
  onChange,
  big,
}: {
  card: ReadBackCard;
  subtitles: boolean;
  active: boolean;
  onYes: () => void;
  onChange: () => void;
  big?: boolean;
}) {
  const { slots } = card;
  const rows: { k: string; en: string; v: string }[] = [];
  if (card.door === "purana") {
    const l = slots.loan;
    const f = l.frequency ?? "daily";
    if (l.lenderName) rows.push({ k: "किससे", en: "From", v: l.lenderName });
    if (l.principal !== undefined) rows.push({ k: "लिए", en: "Borrowed", v: amt(l.principal) });
    if (l.instalment !== undefined) rows.push({ k: `किस्त, ${FREQ_HI[f]}`, en: `Instalment, ${FREQ_EN[f]}`, v: amt(l.instalment) });
    if (l.count !== undefined) rows.push({ k: "कुल किस्तें", en: "Total instalments", v: `${l.count} ${UNIT_HI[f]}` });
    rows.push({ k: "फ़ीस", en: "Fees", v: l.fees ? amt(l.fees) : "कोई नहीं" });
    if (l.paid !== undefined) rows.push({ k: "दे चुके", en: "Already paid", v: `${l.paid} ${UNIT_HI[f]}` });
  } else {
    const o = slots.offer;
    const f = o.frequency ?? "monthly";
    const need = slots.need.amount ?? o.principal;
    if (o.principal !== undefined) rows.push({ k: "ऑफ़र", en: "Offer", v: amt(o.principal) });
    else if (need !== undefined) rows.push({ k: "ज़रूरत", en: "Need", v: amt(need) });
    if (o.fees) rows.push({ k: "फ़ीस कटेगी", en: "Fee cut", v: amt(o.fees) });
    if (o.principal !== undefined && o.fees) rows.push({ k: "हाथ में", en: "In hand", v: amt(o.principal - o.fees) });
    if (o.instalment !== undefined)
      rows.push({
        k: `किस्त, ${FREQ_HI[f]}`,
        en: `Instalment, ${FREQ_EN[f]}`,
        v: o.count !== undefined ? `${amt(o.instalment)} × ${o.count}` : amt(o.instalment),
      });
    if (slots.profile.dailyEarnings !== undefined) rows.push({ k: "रोज़ की कमाई", en: "Daily earnings", v: amt(slots.profile.dailyEarnings) });
    if (slots.profile.dailyHouseholdSpend !== undefined)
      rows.push({ k: "घर का रोज़ खर्च", en: "Daily home spend", v: amt(slots.profile.dailyHouseholdSpend) });
    for (const e of slots.existing)
      rows.push({
        k: `${e.lenderName ?? "पुराना लोन"}, ${FREQ_HI[e.frequency]}`,
        en: `Existing loan, ${FREQ_EN[e.frequency]}`,
        v: amt(e.instalment),
      });
  }
  return (
    <CardShell title="सही है?" en="Is this right?" subtitles={subtitles} label="पढ़कर सुनाया">
      <div className={`divide-y divide-line ${big ? "[&_.num]:text-[24px]" : ""}`}>
        {rows.map((r) => (
          <Row key={r.k} k={r.k} en={r.en} v={r.v} subtitles={subtitles} />
        ))}
      </div>
      {active && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onYes}
            className="min-h-12 rounded-[var(--radius-chip)] bg-call px-4 text-[17px] font-bold text-white active:opacity-90"
          >
            हाँ, सही है
          </button>
          <button
            type="button"
            onClick={onChange}
            className="min-h-12 rounded-[var(--radius-chip)] border border-line bg-surface px-4 text-[17px] font-bold text-ink active:bg-muted"
          >
            बदलो
          </button>
        </div>
      )}
    </CardShell>
  );
}
