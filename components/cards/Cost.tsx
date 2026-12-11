"use client";

import { useState } from "react";
import type { Door2Result } from "@/lib/dialogue";
import { about, amt, approx, FREQ_HI, pct1, rate, UNIT_HI } from "./fmt";
import { SampleTag } from "./Shell";
import { ShareButton } from "./ShareButton";
import { shareOldLoan } from "@/lib/dialogue";

const EN_UNIT = { daily: "days", weekly: "weeks", monthly: "months" } as const;

/** Door 2: what the running loan really costs (the wow). Every value comes from the engine result. */
export function Cost({ result, subtitles }: { result: Door2Result; subtitles: boolean }) {
  const [open, setOpen] = useState(false);
  const { cost, benchmark, balance, terms } = result;
  // Phase 5.3 (I-4): "पप्पू भाई का लोन", or "आपका लोन" with no name (never "आपका का लोन").
  const title = result.lenderName ? `${result.lenderName} का लोन` : "आपका लोन";
  const max = Math.max(cost.totalInterest, benchmark.benchmarkInterest, 1);
  const paidFrac = terms.paid !== undefined ? terms.paid / terms.count : undefined;
  return (
    <section aria-labelledby="cost-title" className="animate-rise shadow-soft overflow-hidden rounded-[22px] border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-[#F5E3E3] bg-cost-bg px-4 py-3.5">
        <div>
          <h2 id="cost-title" className="m-0 text-[19px] font-bold">
            {title}
          </h2>
          {/* Phase 4.5: the flat figure is over the whole loan, so its period is said; never "सैकड़ा" or a year. */}
          <div className="text-[14px] text-ink-2">
            सुनने में:{" "}
            <span className="num font-semibold text-ink-3">
              {cost.count} {UNIT_HI[cost.frequency]} में {Math.round(cost.flatPer100Term)}%
            </span>
            {subtitles && (
              <span className="block text-[12px]">
                Sounds like {Math.round(cost.flatPer100Term)}% over {cost.count} {EN_UNIT[cost.frequency]}
              </span>
            )}
          </div>
        </div>
        <div className="text-right leading-[1.05]">
          <div className="num text-[40px] font-bold tracking-tight text-risky">{rate(cost.nominalAnnualPct)}</div>
          <div className="text-[12px] text-[#9B4A4A]">
            हर ₹100 / साल · ≈{pct1(cost.nominalAnnualPct)}
            {subtitles && <span className="block">per ₹100 a year</span>}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 px-4 pt-1">
        <Cell k="लिए" en="Got" v={amt(cost.cashReceived)} subtitles={subtitles} />
        <Cell k="लौटाएँगे" en="Repay" v={amt(cost.totalRepay)} subtitles={subtitles} border />
        <Cell k="ब्याज" en="Interest" v={amt(cost.totalInterest)} subtitles={subtitles} border red />
      </div>
      <div className="px-4 pt-2">
        <div className="text-[13px] text-ink-2">
          इन्हीं {cost.count} {UNIT_HI[cost.frequency]} का ब्याज
        </div>
        <div className="mt-1.5 grid grid-cols-[92px_minmax(0,1fr)] items-center gap-y-2 text-[14px]">
          <span>{result.lenderName ?? "यह लोन"}</span>
          <Bar frac={cost.totalInterest / max} cls="bg-end" value={amt(cost.totalInterest)} />
          <span>
            बैंक <span className="text-[12px] text-ink-3">(सैंपल)</span>
          </span>
          <Bar frac={benchmark.benchmarkInterest / max} cls="bg-safe" value={approx(benchmark.benchmarkInterest)} />
        </div>
      </div>
      {!benchmark.isFair && (
        <div className="mx-4 mt-3 rounded-[14px] bg-accent-soft px-3 py-2.5 text-[18px] font-bold text-accent-ink">
          आप लगभग <span className="num">{about(benchmark.overpay)}</span> ज़्यादा दे रहे हैं
          {subtitles && <span className="block text-[13px] font-normal">You pay about {about(benchmark.overpay)} more</span>}
        </div>
      )}
      {balance && (
        <>
          <div className="mx-4 mt-2.5 flex justify-between text-[15px]">
            <span>
              बाकी <b className="num">{amt(balance.remainingAmount)}</b>
            </span>
            <span>
              <b className="num">{balance.remainingCount}</b> {UNIT_HI[balance.frequency]} और
            </span>
          </div>
          {paidFrac !== undefined && (
            <div aria-hidden className="mx-4 mt-1.5 h-1.5 rounded-[3px] bg-[#EFE7F8]">
              <div className="h-1.5 rounded-[3px] bg-primary" style={{ width: `${Math.round(paidFrac * 100)}%` }} />
            </div>
          )}
        </>
      )}
      <div className="mx-4 mt-3">
        <ShareButton text={shareOldLoan(result)} subtitles={subtitles} />
      </div>
      <div className="mt-2.5 flex items-center justify-between border-t border-[#EFEAF8] px-4 py-2.5 text-[13px]">
        <SampleTag subtitles={subtitles} />
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="min-h-10 text-[15px] font-bold text-primary">
          {open ? "हिसाब छुपाइए ↑" : "हिसाब देखिए →"}
        </button>
      </div>
      {open && (
        <div className="border-t border-[#EFEAF8] bg-tint-3 px-4 py-3 text-[14px] leading-relaxed text-ink-2">
          <Fact k="सालाना दर" v={pct1(cost.nominalAnnualPct)} />
          <Fact k="चक्रवृद्धि सालाना दर" v={pct1(cost.effectiveAnnualPct)} />
          <Fact k={`हर किस्त, ${FREQ_HI[terms.frequency]}`} v={amt(terms.instalment)} />
          <Fact k="बैंक सैंपल किस्त" v={amt(Math.round(benchmark.benchmarkInstalment))} />
          <p className="mt-2">
            तरीका: हाथ में आए पैसे और हर किस्त की तारीख से असली दर निकाली, फिर उसे साल भर की किस्तों से गुणा किया। बैंक सैंपल में वही पैसा, वही
            किस्तें, {pct1(benchmark.samplePct)} सालाना घटते बैलेंस पर।
          </p>
          {subtitles && (
            <p className="mt-1 text-[12px]">
              Method: the true rate (IRR) from the cash received and each instalment date, times instalments per year. The bank sample uses the same
              cash and instalments at {pct1(benchmark.samplePct)} a year on a reducing balance.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Cell({ k, en, v, subtitles, border, red }: { k: string; en: string; v: string; subtitles: boolean; border?: boolean; red?: boolean }) {
  return (
    <div className={`py-2.5 ${border ? "border-l border-[#EFEAF8] pl-3" : ""}`}>
      <div className="text-[13px] text-ink-2">
        {k}
        {subtitles && <span className="ml-1 text-[11px] text-ink-3">{en}</span>}
      </div>
      <div className={`num text-[19px] font-bold ${red ? "text-risky" : ""}`}>{v}</div>
    </div>
  );
}

function Bar({ frac, cls, value }: { frac: number; cls: string; value: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex-1">
        <span className={`block h-3 rounded-md ${cls}`} style={{ width: `${Math.max(4, Math.min(100, frac * 100))}%` }} />
      </span>
      <b className="num">{value}</b>
    </span>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span>{k}</span>
      <span className="num font-semibold text-ink">{v}</span>
    </div>
  );
}
