import type { Card } from "@/lib/dialogue";
import { amt, FREQ_EN, FREQ_HI, UNIT_EN, UNIT_HI } from "./fmt";

type SlotChipsCard = Extract<Card, { type: "slotChips" }>;

export interface Chip {
  key: string;
  hi: string;
  en: string;
  filled: boolean;
}

/** The chips that fill as the user speaks: "₹20,000 · ₹220 रोज़ · ? दिन · फ़ीस ?". */
export function slotChipList(c: SlotChipsCard): Chip[] {
  if (c.door === "purana") {
    const l = c.loan;
    const f = l.frequency;
    const out: Chip[] = [
      l.principal !== undefined
        ? { key: "p", hi: amt(l.principal), en: amt(l.principal), filled: true }
        : { key: "p", hi: "₹ ?", en: "₹ ?", filled: false },
      l.instalment !== undefined
        ? { key: "i", hi: `${amt(l.instalment)} ${f ? FREQ_HI[f] : "?"}`, en: `${amt(l.instalment)} ${f ? FREQ_EN[f] : "?"}`, filled: true }
        : { key: "i", hi: "किस्त ?", en: "instalment ?", filled: false },
      l.count !== undefined
        ? { key: "c", hi: `${l.count} ${UNIT_HI[f ?? "daily"]}`, en: `${l.count} ${UNIT_EN[f ?? "daily"]}`, filled: true }
        : { key: "c", hi: `? ${UNIT_HI[f ?? "daily"]}`, en: `? ${UNIT_EN[f ?? "daily"]}`, filled: false },
      l.fees !== undefined
        ? { key: "f", hi: l.fees === 0 ? "फ़ीस नहीं" : `फ़ीस ${amt(l.fees)}`, en: l.fees === 0 ? "no fee" : `fee ${amt(l.fees)}`, filled: true }
        : { key: "f", hi: "फ़ीस ?", en: "fee ?", filled: false },
    ];
    if (l.paid !== undefined) out.push({ key: "pd", hi: `${l.paid} दिए`, en: `${l.paid} paid`, filled: true });
    return out;
  }
  const o = c.offer;
  const out: Chip[] = [];
  const need = c.need.amount ?? o.principal;
  out.push(need !== undefined ? { key: "n", hi: amt(need), en: amt(need), filled: true } : { key: "n", hi: "₹ ?", en: "₹ ?", filled: false });
  if (o.instalment !== undefined) {
    const f = o.frequency ?? "monthly";
    out.push({ key: "oi", hi: `${amt(o.instalment)} ${FREQ_HI[f]}`, en: `${amt(o.instalment)} ${FREQ_EN[f]}`, filled: true });
  }
  if (o.count !== undefined) {
    const f = o.frequency ?? "monthly";
    out.push({ key: "oc", hi: `${o.count} ${UNIT_HI[f]}`, en: `${o.count} ${UNIT_EN[f]}`, filled: true });
  }
  if (o.fees !== undefined) out.push({ key: "of", hi: `फ़ीस ${amt(o.fees)}`, en: `fee ${amt(o.fees)}`, filled: true });
  const p = c.profile;
  out.push(
    p.dailyEarnings !== undefined
      ? { key: "e", hi: `कमाई ${amt(p.dailyEarnings)}`, en: `earns ${amt(p.dailyEarnings)}`, filled: true }
      : { key: "e", hi: "कमाई ?", en: "earnings ?", filled: false },
    p.dailyHouseholdSpend !== undefined
      ? { key: "h", hi: `घर ${amt(p.dailyHouseholdSpend)}`, en: `home ${amt(p.dailyHouseholdSpend)}`, filled: true }
      : { key: "h", hi: "घर खर्च ?", en: "home spend ?", filled: false },
  );
  return out;
}

export function ChipPill({ chip, subtitles }: { chip: Chip; subtitles: boolean }) {
  return (
    <span
      title={subtitles ? chip.en : undefined}
      className={`num inline-flex min-h-9 items-center whitespace-nowrap rounded-[var(--radius-chip)] border px-3 text-[15px] font-semibold ${
        chip.filled ? "border-primary/20 bg-primary/8 text-primary" : "border-dashed border-ink-2/40 bg-surface text-ink-2"
      }`}
    >
      {chip.hi}
    </span>
  );
}

export function SlotChips({ card, subtitles }: { card: SlotChipsCard; subtitles: boolean }) {
  return (
    <div aria-label="अब तक की बातें" className="flex flex-wrap gap-2">
      {slotChipList(card).map((c) => (
        <ChipPill key={c.key} chip={c} subtitles={subtitles} />
      ))}
    </div>
  );
}
