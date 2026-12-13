import { shareDocs, shareNewLoan, type Card } from "@/lib/dialogue";
import { ShareButton } from "./ShareButton";
import { VerdictBadge } from "./Verdict";
import { approvalEase, EASE_EN, getOption, type OptionId, type RankedOption, type RankInput } from "@/lib/recommend";
import { StarIcon, RupeeIcon } from "../Icons";
import { about, amt, COLLATERAL_HI, inst, lenderLabel, per100, rate, SPEED_HI, VERDICT } from "./fmt";

type OptionsCard = Extract<Card, { type: "options" }>;

/** The cheapest right path: formal options first, then grey comparison-only rows. Every rate is a sample. */
export function Options({ card, subtitles }: { card: OptionsCard; subtitles: boolean }) {
  const { rank, input } = card;
  const [top, ...rest] = rank.options;
  const offerSaving = rank.comparison.find((c) => c.kind === "offer")?.savingVsTop;
  return (
    <>
      <section aria-labelledby="opt-title" className="animate-rise rounded-[20px] border border-warm-line bg-surface px-3.5 pb-3 pt-3.5">
        <h2 id="opt-title" className="mx-0.5 text-[20px] font-bold">
          <span className="num">{amt(input.amount)}</span> का सबसे सस्ता, सही रास्ता
        </h2>
        <p className="mx-0.5 mt-0.5 text-[13px] text-ink-4">
          {input.purpose === "business" ? "दुकान या काम के लिए" : "घर के काम के लिए"}
          {input.profile && (
            <>
              {" "}
              · आपकी कमाई <span className="num">{amt(input.profile.dailyEarnings)}</span> रोज़ के हिसाब से
            </>
          )}
        </p>

        {top && (
          <article className="relative mt-3 rounded-[18px] border-2 border-safe bg-[#FBFEFC] px-3.5 pb-3 pt-3.5">
            <span className="absolute -top-3 right-3.5 inline-flex h-6 items-center gap-1 rounded-full bg-safe px-2.5 text-[13px] font-bold text-white">
              <StarIcon className="size-3 text-accent" />
              सबसे सही
            </span>
            <h3 className="m-0 text-[19px] font-bold">
              {top.record.name_hi} <span className="text-[14px] font-medium text-ink-2">(बैंक)</span>
              {subtitles && <span className="block text-[12px] font-normal text-ink-3">{top.record.name_en}</span>}
            </h3>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
              <span className="num text-[30px] font-bold text-safe">≈{rate(top.effectiveRatePct)}</span>
              <span className="text-[15px]">हर ₹100 पे, हर साल</span>
              <span className="text-[12px] text-ink-4">सैंपल</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-2.5 gap-y-1.5 text-[15px]">
              <span>
                किस्त <b className="num">{inst(top.loan.instalment)}</b> × {top.months}
              </span>
              <span>
                रोज़ <b className="num">≈{inst(top.loan.dailyEquivalent)}</b>
              </span>
              <span>{COLLATERAL_HI[top.record.collateral]}</span>
              <span>{SPEED_HI[top.record.speed]}</span>
            </div>
            <p className="mt-1.5 text-[14px] text-ink-2" data-testid="why">
              {top.record.why_hi}
              {subtitles && <span className="block text-[12px] text-ink-3">{top.record.why_en}</span>}
            </p>
            {top.goldNeededDisplay !== undefined && (
              <p className="mt-1.5 text-[14px] text-tight">
                लगभग <span className="num">{amt(top.goldNeededDisplay)}</span> के गहने गिरवी रखने होंगे
              </p>
            )}
            {top.afford && <VerdictLine verdict={top.afford.verdict} per={top.afford.burdenPer100} />}
            <EaseChip o={top} input={input} subtitles={subtitles} />
          </article>
        )}

        {rest.map((o) => (
          <div key={o.id} className="mt-2.5 rounded-[14px] border border-line px-3 py-2.5 text-[14px]">
            <div className="flex items-center justify-between gap-2">
              <span>
                <b>{o.record.name_hi}</b> · <span className="num">≈{rate(o.effectiveRatePct)}</span> हर ₹100 / साल
              </span>
              <span className="num shrink-0">रोज़ ≈{inst(o.loan.dailyEquivalent)}</span>
            </div>
            <p className="mt-0.5 text-[13px] text-ink-2">{subtitles ? o.record.why_en : o.record.why_hi}</p>
            <EaseChip o={o} input={input} subtitles={subtitles} />
          </div>
        ))}

        {rank.ineligible.map((x) => (
          <div key={x.id} className="mt-2.5 flex items-center justify-between gap-2 rounded-[14px] bg-[#F7F3EC] px-3 py-2.5 text-[14px] text-ink-4">
            <span>
              <b className="text-ink-2">{getOption(x.id as OptionId).name_hi}</b> · {subtitles ? x.reason_en : x.reason_hi}
            </span>
            <span className="shrink-0">लागू नहीं</span>
          </div>
        ))}

        {rank.comparison.length > 0 && (
          <>
            <div className="mt-3 text-[12px] font-semibold tracking-wide text-ink-4">
              {rank.comparison.every((c) => c.lenderType === "bank" || c.lenderType === "nbfc") ? "सिर्फ़ तुलना के लिए" : "इनसे बचिए, असली सालाना लागत"}
              {subtitles && " · avoid: their real yearly cost"}
            </div>
            <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 text-[15px] text-ink-2">
              {rank.comparison.map((c, i) => {
                const v = c.afford ? VERDICT[c.afford.verdict] : undefined;
                const name = c.kind === "offer" ? `${lenderLabel(c.lenderType) || "लोन"} का ऑफ़र` : `${c.lenderName ?? "उधार"} जैसा`;
                const b = i < rank.comparison.length - 1 ? "border-b border-[#E9DFCF]" : "";
                return (
                  <div key={c.kind} className="contents">
                    <span className={`py-2 ${b}`}>{name}</span>
                    <span className={`num py-2 font-bold text-risky ${b}`}>≈{rate(c.cost.nominalAnnualPct)}</span>
                    <span className={`num py-2 ${b}`}>
                      रोज़ ≈{inst(c.cost.dailyEquivalent)}
                      {v && <span className={`font-semibold ${v.fg}`}> · {v.short}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
        <p className="mx-0.5 mt-1.5 text-[12px] text-ink-4">सैंपल रेट, बैंक से पक्का करें · हम किसी प्राइवेट लेंडर की सलाह नहीं देते</p>
        {top && (
          <div className="mt-2.5">
            <ShareButton text={shareNewLoan(rank)!} subtitles={subtitles} />
          </div>
        )}
      </section>

      {/* Finale B2: the papers to keep ready for the top option, as a card the user can share. */}
      {top && top.record.docs.length > 0 && (
        <section aria-labelledby="docs-title" className="animate-rise shadow-soft rounded-[22px] border border-line bg-surface px-4 py-3.5" data-testid="docs-card">
          <h3 id="docs-title" className="m-0 text-[17px] font-bold">
            कागज़ तैयार रखिए
            {subtitles && <span className="ml-1.5 text-[13px] font-normal text-ink-3">Keep these papers ready</span>}
          </h3>
          <ul className="mt-2 space-y-1.5 text-[16px]">
            {top.record.docs.map((d, i) => (
              <li key={d} className="flex gap-2">
                <span aria-hidden className="text-safe">✓</span>
                <span>
                  {d}
                  {subtitles && top.record.docs_en?.[i] && <span className="block text-[12px] text-ink-3">{top.record.docs_en[i]}</span>}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2.5">
            <ShareButton text={shareDocs(rank)!} subtitles={subtitles} />
          </div>
        </section>
      )}

      {offerSaving && offerSaving.saving > 0 && (
        <div className="animate-rise flex items-center gap-2.5 rounded-2xl bg-accent-soft px-3.5 py-3">
          <RupeeIcon className="size-[26px] shrink-0 text-tight" />
          <span className="text-[17px] leading-snug text-accent-ink">
            इन्हीं {offerSaving.months} महीनों में भी लगभग <b className="num">{about(offerSaving.saving)}</b> बचेंगे
            {subtitles && <span className="block text-[13px]">You save about {about(offerSaving.saving)} even over the same {offerSaving.months} months</span>}
          </span>
        </div>
      )}
    </>
  );
}

function VerdictLine({ verdict, per }: { verdict: "safe" | "tight" | "risky"; per: number }) {
  const v = VERDICT[verdict];
  return (
    <div className={`mt-2.5 flex items-center gap-2 rounded-xl px-2.5 py-2 text-[15px] font-semibold ${v.bg} ${v.fg}`}>
      <VerdictBadge verdict={verdict} size={22} />
      {v.hi}: हर ₹100 कमाई में से <span className="num">{per100(per)}</span>
    </div>
  );
}

/** Finale F3: how easy approval may be, marked as an estimate. Nothing shown when the data has no fact for it. */
function EaseChip({ o, input, subtitles }: { o: RankedOption; input: RankInput; subtitles: boolean }) {
  const l = approvalEase(o, input);
  if (!l) return null;
  const tone = l.ease === "आसान" ? "bg-safe/10 text-safe" : l.ease === "मुश्किल" ? "bg-[#F7F3EC] text-ink-2" : "bg-[#FFF6E0] text-ink-2";
  return (
    <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold ${tone}`} data-testid="ease">
      मंज़ूरी: {l.ease}
      {subtitles && ` (${EASE_EN[l.ease]})`}
      <span className="font-normal text-ink-4">· अनुमान</span>
    </span>
  );
}
