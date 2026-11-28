import type { Card } from "@/lib/dialogue";
import { amt, FREQ_HI, inst, pctSmall, pctSmallEn, rate, UNIT_HI } from "./fmt";
import { CardShell, Row } from "./Shell";

type OfferCard = Extract<Card, { type: "offer" }>;

/** Door 1: what the offer really costs, fees included. */
export function Offer({ card, subtitles }: { card: OfferCard; subtitles: boolean }) {
  const { row } = card;
  const { cost, terms } = row;
  return (
    <CardShell title="इस ऑफ़र का असली खर्च" en="What this offer really costs" subtitles={subtitles}>
      <div className="rounded-2xl bg-risky-bg px-4 py-3 text-risky">
        <p className="text-[15px] font-semibold">फ़ीस मिलाकर</p>
        <p className="num text-[36px] font-bold leading-none">
          ≈{rate(cost.nominalAnnualPct)}
          <span className="text-[18px] font-semibold"> / ₹100 / साल</span>
        </p>
        <p className="num mt-1 text-[13px]">{subtitles ? pctSmallEn(cost.nominalAnnualPct) : pctSmall(cost.nominalAnnualPct)}</p>
      </div>
      <div className="mt-3 divide-y divide-line">
        <Row k="हाथ में" en="In hand" v={amt(cost.cashReceived)} subtitles={subtitles} />
        <Row
          k={`किस्त, ${FREQ_HI[terms.frequency]}`}
          en="Instalment"
          v={`${amt(terms.instalment)} × ${terms.count}`}
          subtitles={subtitles}
        />
        <Row k="रोज़ के हिसाब से" en="Per day" v={`≈${inst(cost.dailyEquivalent)}`} subtitles={subtitles} />
        <Row k="कुल लौटाएँगे" en="Total repay" v={amt(cost.totalRepay)} subtitles={subtitles} />
      </div>
      <p className="mt-2 text-[13px] text-ink-2">
        {terms.count} {UNIT_HI[terms.frequency]} · सिर्फ़ तुलना के लिए
        {subtitles && <span className="block">For comparison only</span>}
      </p>
      {card.appRbiNote && (
        <p className="mt-2 rounded-xl bg-tight-bg px-3 py-2 text-[14px] text-tight">
          ऐप से लेने से पहले देखिए कि वो RBI की डिजिटल लेंडिंग ऐप सूची में है या नहीं।
          {subtitles && <span className="block text-[12px]">Before borrowing from an app, check it is on RBI&apos;s digital lending app list.</span>}
        </p>
      )}
    </CardShell>
  );
}
