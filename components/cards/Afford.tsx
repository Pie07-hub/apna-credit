import type { Card } from "@/lib/dialogue";
import { amt, inst, per100, VERDICT } from "./fmt";
import { VerdictBadge, VerdictStrip } from "./Verdict";

type AffordCard = Extract<Card, { type: "afford" }>;

/** Afford card (design v4.1 E): round verdict badge, the verdict line, then the 3-step strip. Never colour alone. */
export function Afford({ card, subtitles }: { card: AffordCard; subtitles: boolean }) {
  const { afford: a, existingDaily, existingName } = card;
  const v = VERDICT[a.verdict];
  return (
    <section aria-labelledby="afford-title" className="animate-rise shadow-hair rounded-[20px] border border-line bg-surface px-3.5 py-3">
      <div className="flex items-center gap-2.5">
        <VerdictBadge verdict={a.verdict} />
        <div>
          {existingDaily > 0 && <div className="text-[13px] text-ink-2">{existingName ?? "पुराने लोन"} की किस्त के साथ</div>}
          <h2 id="afford-title" className={`m-0 text-[21px] font-bold ${v.fg}`}>
            {v.hi}
          </h2>
          {subtitles && <div className="text-[12px] text-ink-3">{v.en}</div>}
        </div>
      </div>
      <VerdictStrip verdict={a.verdict} />
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <Tile bg={v.bg} v={inst(a.totalDailyOutgo)} k="रोज़ की कुल किस्त" en="Daily instalments" subtitles={subtitles} />
        <Tile bg={v.bg} v={per100(a.burdenPer100)} k="हर ₹100 कमाई में से" en="Of every ₹100 earned" subtitles={subtitles} />
        <Tile bg={v.bg} v={amt(Math.round(a.spare))} k="घर खर्च के बाद" en="Left after home" subtitles={subtitles} />
      </div>
    </section>
  );
}

function Tile({ bg, v, k, en, subtitles }: { bg: string; v: string; k: string; en: string; subtitles: boolean }) {
  return (
    <div className={`rounded-xl px-2.5 py-2 ${bg}`}>
      <div className="num text-[20px] font-bold">{v}</div>
      <div className="text-[12px] leading-tight text-ink-2">{k}</div>
      {subtitles && <div className="text-[11px] leading-tight text-ink-3">{en}</div>}
    </div>
  );
}
