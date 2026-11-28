import type { Card } from "@/lib/dialogue";
import { amt, inst, per100, VERDICT } from "./fmt";
import { CardShell } from "./Shell";

type AffordCard = Extract<Card, { type: "afford" }>;

/** The traffic light. Verdict is always icon plus word, never colour alone. */
export function Afford({ card, subtitles }: { card: AffordCard; subtitles: boolean }) {
  const { afford: a, existingDaily, newDaily, existingName } = card;
  const v = VERDICT[a.verdict];
  return (
    <CardShell title="क्या किस्त भारी पड़ेगी?" en="Can you carry the instalments?" subtitles={subtitles}>
      <div className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${v.bg} ${v.fg}`}>
        <TrafficLight verdict={a.verdict} />
        <span className="text-[22px] font-bold">
          {v.hi}
          {subtitles && <span className="block text-[13px] font-semibold">{v.en}</span>}
        </span>
      </div>
      <div className="mt-3 grid gap-2">
        <Line k="रोज़ किस्त" en="Daily instalments" v={inst(a.totalDailyOutgo)} subtitles={subtitles} />
        {existingDaily > 0 && (
          <p className="num -mt-1 text-[13px] text-ink-2">
            {existingName ?? "पुराना लोन"} {inst(existingDaily)} + नया {inst(newDaily)}
          </p>
        )}
        <Line k="हर ₹100 कमाई में से" en="Of every ₹100 earned" v={per100(a.burdenPer100)} subtitles={subtitles} />
        <Line k="घर के बाद बचेगा" en="Left after home spend" v={amt(Math.round(a.spare))} subtitles={subtitles} />
      </div>
    </CardShell>
  );
}

function Line({ k, en, v, subtitles }: { k: string; en: string; v: string; subtitles: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[16px] text-ink-2">
        {k}
        {subtitles && <span className="block text-[12px]">{en}</span>}
      </span>
      <span className="num text-[28px] font-bold text-ink">{v}</span>
    </div>
  );
}

function TrafficLight({ verdict }: { verdict: "safe" | "tight" | "risky" }) {
  const lit = (k: string, cls: string) => (verdict === k ? cls : "bg-ink/10");
  return (
    <span aria-hidden className="flex flex-col gap-1 rounded-full bg-ink/80 p-1.5">
      <span className={`size-3 rounded-full ${lit("risky", "bg-end")}`} />
      <span className={`size-3 rounded-full ${lit("tight", "bg-accent")}`} />
      <span className={`size-3 rounded-full ${lit("safe", "bg-safe")}`} />
    </span>
  );
}
