import type { Card } from "@/lib/dialogue";
import { CheckIcon } from "../Icons";
import { amt, FREQ_EN, FREQ_HI, lenderLabel, UNIT_EN, UNIT_HI } from "./fmt";
import { Leader } from "./Shell";

type ReadBackCard = Extract<Card, { type: "readBack" }>;

interface RowData {
  k: string;
  en: string;
  v: string;
  unit?: string;
}

/** Every money number read back before anything is computed; the card invites a check and pulses once. "हाँ" here is the only way to compute. */
export function ReadBack({
  card,
  subtitles,
  active,
  onYes,
  onChange,
}: {
  card: ReadBackCard;
  subtitles: boolean;
  active: boolean;
  onYes: () => void;
  onChange: () => void;
}) {
  const { slots } = card;
  const rows: RowData[] = [];
  let title: string;
  if (card.door === "purana") {
    const l = slots.loan;
    const f = l.frequency ?? "daily";
    const who = lenderLabel(l.lenderType, l.lenderName);
    title = who ? `${who} का लोन` : "आपका लोन";
    if (l.principal !== undefined) rows.push({ k: "लिए", en: "Borrowed", v: amt(l.principal) });
    if (l.instalment !== undefined) rows.push({ k: "किस्त", en: `Instalment, ${FREQ_EN[f]}`, v: amt(l.instalment), unit: FREQ_HI[f] });
    if (l.count !== undefined) rows.push({ k: "कुल", en: `Total ${UNIT_EN[f]}`, v: String(l.count), unit: UNIT_HI[f] });
    rows.push({ k: "फ़ीस या कटौती", en: "Fee or cut", v: amt(l.fees ?? 0) });
    if (l.paid !== undefined) rows.push({ k: "दे चुके", en: "Already paid", v: String(l.paid), unit: UNIT_HI[f] });
  } else {
    const o = slots.offer;
    const f = o.frequency ?? "monthly";
    const need = slots.need.amount ?? o.principal;
    const who = lenderLabel(o.lenderType, o.lenderName);
    title = o.principal !== undefined ? (who ? `${who} का ऑफ़र` : "लोन का ऑफ़र") : "आपकी ज़रूरत";
    if (o.principal !== undefined) rows.push({ k: "ऑफ़र", en: "Offer", v: amt(o.principal) });
    else if (need !== undefined) rows.push({ k: "ज़रूरत", en: "Need", v: amt(need) });
    if (o.principal !== undefined) rows.push({ k: "फ़ीस या कटौती", en: "Fee or cut", v: amt(o.fees ?? 0) });
    if (o.principal !== undefined && o.fees) rows.push({ k: "हाथ में", en: "In hand", v: amt(o.principal - o.fees) });
    if (o.instalment !== undefined)
      rows.push({
        k: "किस्त",
        en: `Instalment, ${FREQ_EN[f]}`,
        v: o.count !== undefined ? `${amt(o.instalment)} × ${o.count}` : amt(o.instalment),
        unit: o.count !== undefined ? UNIT_HI[f] : FREQ_HI[f],
      });
    if (slots.profile.dailyEarnings !== undefined) rows.push({ k: "रोज़ की कमाई", en: "Daily earnings", v: amt(slots.profile.dailyEarnings) });
    if (slots.profile.dailyHouseholdSpend !== undefined)
      rows.push({ k: "घर का रोज़ खर्च", en: "Daily home spend", v: amt(slots.profile.dailyHouseholdSpend) });
    for (const e of slots.existing)
      rows.push({ k: e.lenderName ?? "पुराना लोन", en: `Existing loan, ${FREQ_EN[e.frequency]}`, v: amt(e.instalment), unit: FREQ_HI[e.frequency] });
  }
  return (
    <section
      aria-labelledby="rb-title"
      className={`shadow-soft rounded-[22px] border-[1.5px] bg-surface ${active ? "pulse-once border-primary" : "animate-rise border-line"}`}
    >
        <div className="flex items-center justify-between gap-2 rounded-t-[20px] border-b border-line-2 bg-tint-2 px-4 py-3">
          <div>
            <h2 id="rb-title" className="m-0 text-[19px] font-bold">
              आपकी बताई जानकारी
            </h2>
            <div className="text-[14px] text-ink-2">
              {title}
              {subtitles && <span className="block text-[12px] text-ink-3">What you told me</span>}
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-brand-border bg-tint px-2.5 py-1 text-[13px] font-semibold text-primary">हिसाब से पहले</span>
        </div>
        {active && (
          <p className="px-4 pt-2.5 text-[15px] font-semibold text-primary">
            सही है? नीचे बटन दबाइए या बोलिए।
            {subtitles && <span className="block text-[12px] font-normal text-ink-3">Correct? Press below or say it.</span>}
          </p>
        )}
      <dl className="m-0 px-4 pb-1 pt-0.5">
        {rows.map((r) => (
          <Leader key={r.k} k={r.k} en={r.en} v={r.v} unit={r.unit} subtitles={subtitles} />
        ))}
      </dl>
      {active && (
        /* Sticks to the bottom of the screen while the card is in view, so the buttons are never hidden. */
        <div className="sticky bottom-0 flex gap-2.5 rounded-b-[20px] bg-surface px-4 pb-3 pt-2">
          <button
            type="button"
            onClick={onYes}
            className="flex h-14 flex-[1.4] items-center justify-center gap-2 rounded-2xl bg-call text-[19px] font-bold text-white active:opacity-90"
          >
            <CheckIcon className="size-5" strokeWidth={2.8} />
            हाँ, सही है
          </button>
          <button
            type="button"
            onClick={onChange}
            className="h-14 flex-1 rounded-2xl border-[1.5px] border-primary bg-white text-[19px] font-bold text-primary active:bg-tint"
          >
            बदलो
          </button>
        </div>
      )}
    </section>
  );
}
