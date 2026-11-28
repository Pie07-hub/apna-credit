"use client";

import { useState } from "react";
import type { RankedOption } from "@/lib/recommend";
import { SPEED_EN, SPEED_HI } from "./fmt";
import { CardShell } from "./Shell";

/** What to carry and where to ask. shareText is the engine-built reply text, never retyped here. */
export function NextSteps({ option, subtitles, shareText }: { option: RankedOption; subtitles: boolean; shareText: string }) {
  const r = option.record;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Apna Credit", text: shareText });
        return;
      } catch {
        /* cancelled: fall through to copy */
      }
    }
    await copy();
  };
  return (
    <CardShell title="आगे क्या करें" en="Next steps" subtitles={subtitles}>
      <p className="text-[15px] font-semibold text-ink">ये कागज़ तैयार रखिए</p>
      <ul className="mt-2 grid gap-1.5">
        {r.docs.map((d, i) => (
          <li key={d} className="flex items-start gap-2 text-[16px] text-ink">
            <span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border-2 border-call text-[12px] text-call">
              ✓
            </span>
            <span>
              {d}
              {subtitles && r.docs_en[i] && <span className="block text-[12px] text-ink-2">{r.docs_en[i]}</span>}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-xl bg-muted p-3 text-[15px] text-ink">
        <p>
          <span className="font-semibold">कहाँ: </span>
          {r.where_hi}
          {subtitles && <span className="block text-[12px] text-ink-2">{r.where_en}</span>}
        </p>
        <p className="mt-1">
          <span className="font-semibold">कितना समय: </span>
          {subtitles ? SPEED_EN[r.speed] : SPEED_HI[r.speed]}
        </p>
      </div>
      <p className="mt-3 text-[13px] leading-snug text-ink-2">
        ये सिर्फ़ जानकारी है, लोन की गारंटी नहीं। अपना क्रेडिट लोन नहीं देता। ब्याज दर बैंक से पक्की कीजिए।
        {subtitles && <span className="block">Information only, not a loan guarantee. Apna Credit does not lend. Confirm the rate with the bank.</span>}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={share} className="min-h-12 rounded-[var(--radius-chip)] bg-primary px-4 text-[16px] font-bold text-white">
          शेयर करें
        </button>
        <button
          type="button"
          onClick={copy}
          aria-live="polite"
          className="min-h-12 rounded-[var(--radius-chip)] border border-line bg-surface px-4 text-[16px] font-bold text-ink"
        >
          {copied ? "कॉपी हो गया" : "कॉपी करें"}
        </button>
      </div>
    </CardShell>
  );
}
