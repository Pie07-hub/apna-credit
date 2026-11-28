import type { Card } from "@/lib/dialogue";
import { CardShell } from "./Shell";

type SafetyCard = Extract<Card, { type: "safety" }>;

const LINES: Record<SafetyCard["kind"], { tel: string; hi: string; en: string }[]> = {
  red_flag: [
    { tel: "112", hi: "धमकी या मार-पीट: पुलिस", en: "Threats or violence: police" },
    { tel: "1930", hi: "लोन ऐप परेशान करे: साइबर हेल्पलाइन", en: "Loan app harassment: cyber helpline" },
  ],
  distress: [
    { tel: "14416", hi: "टेली-मानस, मुफ़्त, दिन-रात", en: "Tele-MANAS, free, day or night" },
    { tel: "112", hi: "तुरंत मदद", en: "Emergency help" },
  ],
};

/** Calm card with tap-to-call helplines. */
export function Safety({ card, subtitles }: { card: SafetyCard; subtitles: boolean }) {
  const red = card.kind === "red_flag";
  return (
    <CardShell
      tone="calm"
      title={red ? "आप सुरक्षित रहें" : "आप अकेले नहीं हैं"}
      en={red ? "Stay safe" : "You are not alone"}
      subtitles={subtitles}
    >
      <ul className="grid gap-2">
        {LINES[card.kind].map((l) => (
          <li key={l.tel}>
            <a
              href={`tel:${l.tel}`}
              className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-2 text-ink"
            >
              <span className="text-[15px]">
                {l.hi}
                {subtitles && <span className="block text-[12px] text-ink-2">{l.en}</span>}
              </span>
              <span className="num rounded-[var(--radius-chip)] bg-call px-3 py-1 text-[18px] font-bold text-white">{l.tel}</span>
            </a>
          </li>
        ))}
      </ul>
      {red && (
        <p className="mt-2 text-[13px] text-ink-2">
          शिकायत: cybercrime.gov.in · sachet.rbi.org.in
        </p>
      )}
    </CardShell>
  );
}
