"use client";

import { useEffect, useRef, useState } from "react";
import { getScheme, SCHEMES, SCHEMES_DISCLAIMER_HI, SCHEMES_LAST_CHECKED } from "@/lib/schemes";
import { BackIcon, ExternalIcon, PhoneIcon, SchemeGlyph } from "../Icons";

/**
 * Government schemes (design 3): all 8 as a sideways chip row, plus a bottom sheet for the selected one.
 * Facts come only from data/schemes.json. Nothing here promises eligibility.
 */
export function Schemes({ initial, onBack, onAsk }: { initial?: string; onBack: () => void; onAsk: (schemeId: string) => void }) {
  const [selected, setSelected] = useState(initial ?? SCHEMES[0].id);
  const [open, setOpen] = useState(true);
  const s = getScheme(selected) ?? SCHEMES[0];
  const sheet = useRef<HTMLElement>(null);
  const chipRow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chipRow.current?.querySelector<HTMLElement>(`[data-id="${selected}"]`)?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selected]);
  useEffect(() => {
    if (!open) return;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, selected]);

  return (
    <div className="bg-sheet relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="flex items-center gap-2.5 px-4 pb-2.5 pt-3.5">
        <button type="button" onClick={onBack} aria-label="पीछे" className="grid size-10 place-items-center text-deep">
          <BackIcon className="size-[22px]" strokeWidth={2.2} />
        </button>
        <h1 className="text-[20px] font-bold">सरकारी लोन योजनाएँ</h1>
      </header>
      <div ref={chipRow} role="tablist" aria-label="योजनाएँ" className="flex gap-2 overflow-x-auto px-4 pb-2 pt-[5px] [scrollbar-width:none]">
        {SCHEMES.map((x) => {
          const on = x.id === selected;
          return (
            <button
              key={x.id}
              data-id={x.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                setSelected(x.id);
                setOpen(true);
              }}
              className={`hit44 inline-flex h-[34px] shrink-0 items-center rounded-full border px-3 text-[14px] font-semibold ${
                on ? "border-primary bg-primary text-white" : "border-line bg-white text-deep"
              }`}
            >
              {x.name_hi}
            </button>
          );
        })}
      </div>

      {!open && (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-2">
          <ul className="grid gap-2.5">
            {SCHEMES.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(x.id);
                    setOpen(true);
                  }}
                  className="shadow-hair flex w-full items-center gap-3 rounded-[18px] border border-line-2 bg-white px-3.5 py-3 text-left"
                >
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-primary">
                    <SchemeGlyph icon={x.icon} className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <b className="block text-[16px]">{x.name_hi}</b>
                    <span className="num block text-[11px] font-bold text-safe">{x.for_hi}</span>
                    <span className="block text-[14px] leading-snug text-ink-2">{x.line_hi}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] text-ink-3">
            {SCHEMES_DISCLAIMER_HI} जानकारी <span className="num">{SCHEMES_LAST_CHECKED}</span> को सरकारी स्रोतों से जाँची गई।
          </p>
        </div>
      )}

      {open && (
        <>
          <button type="button" aria-label="बंद करें" onClick={() => setOpen(false)} className="absolute inset-x-0 bottom-0 top-[118px] bg-[rgba(46,10,86,.28)]" />
          <section
            ref={sheet}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="scheme-title"
            className="absolute inset-x-0 bottom-0 top-[138px] flex flex-col rounded-t-[28px] bg-white shadow-[0_-12px_40px_rgba(46,10,86,.12)] outline-none"
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-2.5">
              <div aria-hidden className="mx-auto mb-3.5 h-[5px] w-11 rounded-full bg-[#DCD6F0]" />
              <div className="flex items-center gap-3">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-tint text-primary">
                  <SchemeGlyph icon={s.icon} className="size-[22px]" />
                </span>
                <div>
                  <h2 id="scheme-title" className="text-[22px] font-bold leading-tight">
                    {s.name_hi}
                  </h2>
                  <div className="num text-[11px] font-bold tracking-[.4px] text-safe">{s.for_hi}</div>
                </div>
              </div>

              <h3 className="mb-1.5 mt-4 text-[15px] font-semibold text-ink-2">कितना मिल सकता है</h3>
              <div className="overflow-hidden rounded-2xl border border-line-2">
                {s.tiers.map((t, i) => (
                  <div key={t.label_hi} className={`flex justify-between gap-3 px-3.5 py-2.5 text-[16px] ${i < s.tiers.length - 1 ? "border-b border-line-2" : ""}`}>
                    <span>
                      <b>{t.label_hi}</b>
                      {t.note_hi && <span className="block text-[12px] text-ink-3">{t.note_hi}</span>}
                    </span>
                    <span className="num shrink-0 text-right">{t.amount_hi}</span>
                  </div>
                ))}
              </div>

              <ul className="mt-3 grid gap-2">
                {s.facts_hi.map((f) => (
                  <li key={f} className="rounded-[14px] bg-tint-3 px-3 py-2.5 text-[15px] font-semibold leading-snug">
                    {f}
                  </li>
                ))}
              </ul>
              <p className="mt-2.5 pb-4 text-[14px] leading-[1.45] text-ink-2">
                आवेदन: {s.apply_hi}। {SCHEMES_DISCLAIMER_HI}
              </p>
            </div>
            <div className="flex gap-2.5 border-t border-line-2 px-5 pb-[22px] pt-3">
              <button
                type="button"
                onClick={() => onAsk(s.id)}
                className="flex h-14 flex-[1.5] items-center justify-center gap-2 rounded-2xl bg-primary px-2 text-[17px] font-bold text-white active:bg-primary-hover"
              >
                <PhoneIcon className="size-[18px]" />
                मुझे मिल सकता है? पूछें
              </button>
              <a
                href={s.portal_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-14 flex-1 items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-primary text-[16px] font-bold text-primary"
              >
                पोर्टल
                <ExternalIcon className="size-[15px]" strokeWidth={2.4} />
                <span className="sr-only">(नई टैब में खुलेगा)</span>
              </a>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
