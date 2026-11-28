"use client";

import { useState } from "react";
import type { RankedOption } from "@/lib/recommend";
import { getScheme } from "@/lib/schemes";
import { CheckIcon, CopyIcon, ExternalIcon, ShareIcon, ShieldIcon } from "../Icons";
import { amt, SPEED_HI } from "./fmt";

/** What to carry and where to ask. shareText is the machine's own reply text, never retyped here. */
export function NextSteps({
  option,
  schemeId,
  subtitles,
  shareText,
}: {
  option: RankedOption;
  schemeId?: string;
  subtitles: boolean;
  shareText: string;
}) {
  const r = option.record;
  const scheme = getScheme(schemeId);
  const [have, setHave] = useState<Set<number>>(new Set());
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
        /* cancelled: fall back to copy */
      }
    }
    await copy();
  };
  const toggle = (i: number) =>
    setHave((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <>
      <section aria-labelledby="ns-title" className="animate-rise rounded-[20px] border border-warm-line bg-surface p-4">
        <div className="text-[13px] font-semibold text-safe">अगला कदम</div>
        <h2 id="ns-title" className="mt-0.5 text-[22px] font-bold">
          {r.name_hi}: कैसे मिलेगा
        </h2>
        <h3 className="mb-1.5 mt-3.5 text-[15px] font-semibold text-ink-2">ये कागज़ तैयार रखिए</h3>
        <ul className="m-0 list-none p-0">
          {r.docs.map((d, i) => (
            <li key={d} className={i < r.docs.length - 1 ? "border-b border-[#E9DFCF]" : ""}>
              <button type="button" role="checkbox" aria-checked={have.has(i)} onClick={() => toggle(i)} className="flex w-full items-start gap-3 py-2.5 text-left text-[17px]">
                <span
                  aria-hidden
                  className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-[7px] ${have.has(i) ? "bg-safe text-white" : "border-2 border-[#C9BFAE]"}`}
                >
                  {have.has(i) && <CheckIcon className="size-3.5" strokeWidth={3.2} />}
                </span>
                <span>
                  {d}
                  {subtitles && r.docs_en[i] && <span className="block text-[13px] text-ink-4">{r.docs_en[i]}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div className="rounded-[14px] bg-muted px-3 py-2.5">
            <div className="text-[12px] text-ink-2">कहाँ</div>
            <div className="text-[15px] font-semibold leading-snug">{r.where_hi}</div>
          </div>
          <div className="rounded-[14px] bg-muted px-3 py-2.5">
            <div className="text-[12px] text-ink-2">कितना समय</div>
            <div className="text-[15px] font-semibold leading-snug">{SPEED_HI[r.speed]}</div>
          </div>
        </div>
        <p className="mt-2.5 text-[15px] text-ink-2">
          ब्याज दर बैंक में ही पक्की कीजिए। {r.name_hi} <span className="num">{amt(r.max_amt)}</span> तक।
        </p>

        {scheme && (
          <div className="mt-3 rounded-[14px] border border-brand-border bg-tint-2 p-3">
            <p className="text-[15px] font-semibold text-deep">{scheme.name_hi}: बैंक या पोर्टल पर पात्रता पूछिए।</p>
            <a
              href={scheme.portal_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl border-[1.5px] border-primary bg-white px-3 text-[15px] font-bold text-primary"
            >
              पोर्टल <ExternalIcon className="size-4" strokeWidth={2.4} />
            </a>
          </div>
        )}

        <div className="mt-3 flex gap-2.5 rounded-[14px] bg-[#F2F0EC] p-3 text-[14px] leading-snug text-ink-2">
          <ShieldIcon className="mt-0.5 size-5 shrink-0" />
          <span>
            ये सिर्फ़ जानकारी है, लोन की गारंटी नहीं। अपना क्रेडिट लोन नहीं देता, और आपकी तरफ़ से अप्लाई नहीं करता।
            {subtitles && <span className="block text-[12px]">Information only, not a loan guarantee. Apna Credit does not lend or apply for you.</span>}
          </span>
        </div>
      </section>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={share}
          className="flex h-[54px] flex-[1.3] items-center justify-center gap-2 rounded-2xl bg-safe text-[18px] font-bold text-white"
        >
          <ShareIcon className="size-5" strokeWidth={2.2} />
          शेयर करें
        </button>
        <button
          type="button"
          onClick={copy}
          aria-live="polite"
          className="flex h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-primary bg-white text-[18px] font-bold text-primary"
        >
          <CopyIcon className="size-[18px]" strokeWidth={2.2} />
          {copied ? "कॉपी हुआ" : "कॉपी"}
        </button>
      </div>
    </>
  );
}
