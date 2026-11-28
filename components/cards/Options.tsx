import { getOption, type OptionId, type RankResult } from "@/lib/recommend";
import { amt, approx, inst, rate, SPEED_EN, SPEED_HI, VERDICT } from "./fmt";
import { CardShell, SampleTag } from "./Shell";

/** Formal options, best first, then grey comparison-only rows. Every rate is a sample. */
export function Options({ rank, subtitles }: { rank: RankResult; subtitles: boolean }) {
  return (
    <CardShell title="आपके लिए रास्ते" en="Your options" subtitles={subtitles}>
      <ul className="grid gap-3">
        {rank.options.map((o, i) => {
          const v = o.afford ? VERDICT[o.afford.verdict] : undefined;
          const saving = i === 0 ? rank.comparison.find((c) => c.kind === "offer")?.savingVsTop : undefined;
          return (
            <li key={o.id} className={`relative rounded-2xl border p-3 ${i === 0 ? "border-call/40 bg-safe-bg/40" : "border-line"}`}>
              {i === 0 && (
                <span className="absolute -top-2.5 right-3 rounded-[var(--radius-chip)] bg-call px-2.5 py-0.5 text-[13px] font-bold text-white">
                  सबसे सही
                </span>
              )}
              <p className="text-[18px] font-bold text-ink">
                {o.record.name_hi}
                {subtitles && <span className="block text-[13px] font-normal text-ink-2">{o.record.name_en}</span>}
              </p>
              <p className="num mt-1 text-[20px] font-bold text-ink">
                ≈{rate(o.effectiveRatePct)} <span className="text-[14px] font-semibold text-ink-2">/ ₹100 / साल</span>
              </p>
              <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-[14px] text-ink-2">
                <dt>किस्त, हर महीने</dt>
                <dd className="num text-right font-semibold text-ink">{inst(o.loan.instalment)}</dd>
                <dt>रोज़ के हिसाब से</dt>
                <dd className="num text-right font-semibold text-ink">≈{inst(o.loan.dailyEquivalent)}</dd>
                <dt>समय</dt>
                <dd className="num text-right text-ink">{o.months} महीने</dd>
                <dt>पैसा कब तक</dt>
                <dd className="text-right text-ink">{subtitles ? SPEED_EN[o.record.speed] : SPEED_HI[o.record.speed]}</dd>
                <dt>गिरवी</dt>
                <dd className="text-right text-ink">{o.record.collateral === "gold" ? "सोना" : "कुछ नहीं"}</dd>
              </dl>
              {o.goldNeededDisplay !== undefined && (
                <p className="num mt-1 text-[14px] text-tight">≈{amt(o.goldNeededDisplay)} के गहने चाहिए</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-7 items-center gap-1 rounded-[var(--radius-chip)] bg-safe-bg px-2.5 text-[13px] font-semibold text-safe">
                  ✓ पात्र
                </span>
                {v && (
                  <span className={`inline-flex min-h-7 items-center gap-1 rounded-[var(--radius-chip)] px-2.5 text-[13px] font-semibold ${v.bg} ${v.fg}`}>
                    {v.icon} {v.hi}
                  </span>
                )}
              </div>
              {saving && saving.saving > 0 && (
                <p className="mt-2 text-[15px] font-semibold text-safe">
                  ऑफ़र के मुकाबले <span className="num">{approx(saving.saving)}</span> की बचत
                  {subtitles && <span className="block text-[12px] font-normal">About {approx(saving.saving)} saved versus the offer</span>}
                </p>
              )}
            </li>
          );
        })}

        {rank.comparison.map((c) => {
          const v = c.afford ? VERDICT[c.afford.verdict] : undefined;
          return (
            <li key={c.kind} className="rounded-2xl border border-line bg-muted p-3 text-ink-2">
              <p className="text-[16px] font-semibold">
                {c.kind === "offer" ? "जो ऑफ़र मिला" : (c.lenderName ?? "उधार")} · सिर्फ़ तुलना के लिए
                {subtitles && <span className="block text-[12px] font-normal">{c.kind === "offer" ? "The offer you got" : "Informal loan"}, comparison only</span>}
              </p>
              <p className="num mt-1 text-[18px] font-bold">
                ≈{rate(c.cost.nominalAnnualPct)} <span className="text-[13px] font-semibold">/ ₹100 / साल</span>
              </p>
              <p className="num text-[14px]">
                रोज़ के हिसाब से ≈{inst(c.cost.dailyEquivalent)}
                {v && (
                  <span className={`ml-2 rounded-[var(--radius-chip)] px-2 py-0.5 text-[12px] font-semibold ${v.bg} ${v.fg}`}>
                    {v.icon} {v.hi}
                  </span>
                )}
              </p>
            </li>
          );
        })}

        {rank.ineligible.map((x) => (
          <li key={x.id} className="rounded-2xl border border-dashed border-line px-3 py-2 text-[14px] text-ink-2">
            <span className="font-semibold">{getOption(x.id as OptionId).name_hi}</span>: {subtitles ? x.reason_en : x.reason_hi}
          </li>
        ))}
      </ul>
      <SampleTag subtitles={subtitles} />
    </CardShell>
  );
}
