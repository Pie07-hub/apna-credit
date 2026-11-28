import type { Card } from "@/lib/dialogue";
import { amt, inst, lenderLabel, pct1, rate, UNIT_HI } from "./fmt";
import { Leader } from "./Shell";

type OfferCard = Extract<Card, { type: "offer" }>;

/** Door 1: what the offer really costs once the fee is counted. Comparison only, never a recommendation. */
export function Offer({ card, subtitles }: { card: OfferCard; subtitles: boolean }) {
  const { row } = card;
  const { cost, terms } = row;
  const who = lenderLabel(row.lenderType, row.lenderName);
  return (
    <section aria-labelledby="offer-title" className="animate-rise shadow-hair overflow-hidden rounded-[20px] border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-[#F5E3E3] bg-cost-bg px-3.5 py-3">
        <div>
          <h2 id="offer-title" className="m-0 text-[18px] font-bold">
            {who ? `${who} का ऑफ़र` : "लोन का ऑफ़र"}
          </h2>
          <div className="num text-[13px] text-ink-2">
            {amt(terms.principal)}
            {terms.fees > 0 && <>, फ़ीस {amt(terms.fees)} कटेगी</>}
          </div>
        </div>
        <div className="text-right leading-[1.05]">
          <div className="num text-[34px] font-bold text-risky">{rate(cost.nominalAnnualPct)}</div>
          <div className="text-[12px] text-[#9B4A4A]">हर ₹100 / साल · ≈{pct1(cost.nominalAnnualPct)}</div>
        </div>
      </div>
      <dl className="m-0 px-3.5 pb-1.5 pt-0.5">
        <Leader size="md" k="हाथ में" en="In hand" v={amt(cost.cashReceived)} subtitles={subtitles} />
        <Leader size="md" k="किस्त" en="Instalment" v={`${amt(terms.instalment)}`} unit={`× ${terms.count} ${UNIT_HI[terms.frequency]}`} subtitles={subtitles} />
        <Leader size="md" k="रोज़ के हिसाब से" en="Per day" v={`≈${inst(cost.dailyEquivalent)}`} subtitles={subtitles} />
      </dl>
      <p className="border-t border-line-2 px-3.5 py-2 text-[12px] text-ink-3">
        सिर्फ़ तुलना के लिए
        {subtitles && <span> · For comparison only</span>}
      </p>
      {card.appRbiNote && (
        <p className="mx-3.5 mb-3 rounded-xl bg-tight-bg px-3 py-2 text-[14px] text-tight">
          ऐप से लेने से पहले देखिए कि वो RBI की डिजिटल लेंडिंग ऐप सूची में है या नहीं।
          {subtitles && <span className="block text-[12px]">Before borrowing from an app, check it is on RBI&apos;s digital lending app list.</span>}
        </p>
      )}
    </section>
  );
}
