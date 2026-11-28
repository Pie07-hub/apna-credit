"use client";

import { useState } from "react";
import type { Door2Result } from "@/lib/dialogue";
import { amt, approx, FREQ_HI, pct1, pctSmall, pctSmallEn, rate, UNIT_HI } from "./fmt";
import { CardShell, Row, SampleTag } from "./Shell";

/** Door 2 result. "hero" is the in-call layout: the real-cost badge first and large. */
export function Cost({ result, subtitles, variant = "inline" }: { result: Door2Result; subtitles: boolean; variant?: "inline" | "hero" }) {
  const [open, setOpen] = useState(false);
  const { cost, benchmark, balance, terms } = result;
  const lender = result.lenderName ?? "ये लोन";
  const hero = variant === "hero";
  const max = Math.max(cost.totalInterest, benchmark.benchmarkInterest, 1);
  return (
    <CardShell title="लोन का असली खर्च" en="What this loan really costs" subtitles={subtitles}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-[15px] text-ink-2">
          सुनने में: <s className="num font-semibold">{rate(cost.flatPer100Term)} सैकड़ा</s>
          {subtitles && <span className="block text-[12px]">Sounds like: {rate(cost.flatPer100Term)} per 100</span>}
        </p>
      </div>
      <div className={`mt-2 rounded-2xl bg-risky-bg px-4 py-3 text-risky ${hero ? "py-5" : ""}`}>
        <p className="text-[15px] font-semibold">असल में</p>
        <p className={`num font-bold leading-none ${hero ? "text-[44px]" : "text-[36px]"}`}>
          {rate(cost.nominalAnnualPct)}
          <span className="text-[18px] font-semibold"> / ₹100 / साल</span>
        </p>
        <p className="num mt-1 text-[13px]">{subtitles ? pctSmallEn(cost.nominalAnnualPct) : pctSmall(cost.nominalAnnualPct)}</p>
      </div>

      <div className="mt-3 divide-y divide-line">
        <Row k="लिए" en="Received" v={amt(cost.cashReceived)} subtitles={subtitles} />
        <Row k="लौटाएँगे" en="Will repay" v={amt(cost.totalRepay)} subtitles={subtitles} />
        <Row k="ब्याज" en="Interest" v={amt(cost.totalInterest)} subtitles={subtitles} strong />
      </div>

      <div className="mt-3 space-y-2" aria-label="ब्याज की तुलना">
        <Bar label={lender} value={amt(cost.totalInterest)} frac={cost.totalInterest / max} cls="bg-risky" />
        <Bar label="बैंक सैंपल" value={approx(benchmark.benchmarkInterest)} frac={benchmark.benchmarkInterest / max} cls="bg-safe" />
      </div>
      {!benchmark.isFair && (
        <p className="mt-3 text-[17px] font-semibold text-ink">
          आप <span className="num">{approx(benchmark.overpay)}</span> ज़्यादा दे रहे हैं।
          {subtitles && <span className="block text-[13px] font-normal text-ink-2">You are paying about {approx(benchmark.overpay)} more.</span>}
        </p>
      )}

      {balance && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Stat k="बाकी" v={amt(balance.remainingAmount)} />
          <Stat k="बाकी समय" v={`${balance.remainingCount} ${UNIT_HI[balance.frequency]}`} />
        </div>
      )}

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="mt-3 min-h-12 w-full rounded-xl border border-line px-3 text-left text-[15px] font-semibold text-primary"
      >
        {open ? "हिसाब छुपाइए" : "हिसाब देखिए"}
      </button>
      {open && (
        <div className="mt-2 rounded-xl bg-muted p-3 text-[14px] leading-relaxed text-ink-2">
          <Row k="सालाना दर (नाममात्र)" en="Nominal annual rate" v={pct1(cost.nominalAnnualPct)} subtitles={subtitles} />
          <Row k="सालाना दर (चक्रवृद्धि)" en="Effective annual rate" v={pct1(cost.effectiveAnnualPct)} subtitles={subtitles} />
          <Row k={`हर किस्त, ${FREQ_HI[terms.frequency]}`} en="Each instalment" v={amt(terms.instalment)} subtitles={subtitles} />
          <Row k="बैंक सैंपल किस्त" en="Bank sample instalment" v={amt(Math.round(benchmark.benchmarkInstalment))} subtitles={subtitles} />
          <p className="mt-2">
            तरीका: हाथ में आए पैसे और हर किस्त की तारीख से असली दर निकाली (IRR), फिर उसे साल भर की किस्तों से गुणा किया। बैंक सैंपल में वही
            पैसा, वही किस्तें, {pct1(benchmark.samplePct)} सालाना घटते बैलेंस पर।
          </p>
          {subtitles && (
            <p className="mt-1 text-[12px]">
              Method: the true rate (IRR) from the cash received and each instalment date, times instalments per year. The bank sample uses the same
              cash and instalments at {pct1(benchmark.samplePct)} a year on a reducing balance.
            </p>
          )}
          <SampleTag subtitles={subtitles} />
        </div>
      )}
    </CardShell>
  );
}

function Bar({ label, value, frac, cls }: { label: string; value: string; frac: number; cls: string }) {
  return (
    <div>
      <div className="flex justify-between text-[14px] text-ink-2">
        <span>{label}</span>
        <span className="num font-semibold text-ink">{value}</span>
      </div>
      <div className="mt-1 h-3 rounded-full bg-muted">
        <div className={`h-3 rounded-full ${cls}`} style={{ width: `${Math.max(4, Math.min(100, frac * 100))}%` }} />
      </div>
    </div>
  );
}

export function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-muted px-3 py-2">
      <p className="text-[13px] text-ink-2">{k}</p>
      <p className="num text-[22px] font-bold text-ink">{v}</p>
    </div>
  );
}
