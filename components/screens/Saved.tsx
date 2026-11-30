"use client";

import { rupees } from "@/lib/finance";
import { clearResults, deleteResult, useSaved, type SavedResult } from "../saved";
import { BackIcon } from "../Icons";

const FREQ = { daily: "रोज़", weekly: "हर हफ़्ते", monthly: "हर महीने" } as const;

/** "मेरे हिसाब": results saved on this phone. Empty by default; each can be deleted, or all at once. */
export function Saved({ onBack }: { onBack: () => void }) {
  const list = useSaved();
  return (
    <div className="bg-sheet flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2.5 px-4 pb-2.5 pt-3.5">
        <button type="button" onClick={onBack} aria-label="पीछे" className="grid size-11 place-items-center text-deep">
          <BackIcon className="size-[22px]" strokeWidth={2.2} />
        </button>
        <h1 className="flex-1 text-[20px] font-bold">मेरे हिसाब</h1>
        {list.length > 0 && (
          <button
            type="button"
            onClick={() => window.confirm("सारे सेव किए हिसाब मिटा दें?") && clearResults()}
            className="min-h-11 rounded-full px-3 text-[15px] font-semibold text-[var(--color-end)]"
          >
            सब मिटाएँ
          </button>
        )}
      </header>
      <main className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 pb-6">
        <p className="text-[14px] text-ink-3">सिर्फ़ इसी phone पर रखे हैं। कोई आवाज़ या बातचीत सेव नहीं होती।</p>
        {list.length === 0 && (
          <p className="mt-6 rounded-[18px] border border-line-2 bg-white px-4 py-5 text-center text-[16px] text-ink-2">
            अभी कोई हिसाब सेव नहीं है। कॉल के आख़िर में साक्षी पूछेंगी कि सेव करना है या नहीं।
          </p>
        )}
        {list.map((r) => (
          <SavedCard key={r.id} r={r} />
        ))}
      </main>
    </div>
  );
}

function SavedCard({ r }: { r: SavedResult }) {
  const date = new Date(r.savedAt).toLocaleDateString("hi-IN", { day: "numeric", month: "short", year: "numeric" });
  const terms =
    r.principal !== undefined
      ? `${rupees(r.principal)}${r.instalment !== undefined && r.frequency ? `, ${FREQ[r.frequency]} ${rupees(r.instalment)}` : ""}${r.count !== undefined ? `, ${r.count} किस्तें` : ""}`
      : undefined;
  return (
    <article className="shadow-hair rounded-[18px] border border-line-2 bg-white px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[13px] text-ink-3">{date}</div>
          <h2 className="text-[17px] font-bold">{r.door === "purana" ? "पुराना loan" : `नया loan${r.amount !== undefined ? `, ${rupees(r.amount)}` : ""}`}</h2>
        </div>
        <button
          type="button"
          onClick={() => deleteResult(r.id)}
          aria-label={`${date} का हिसाब मिटाएँ`}
          className="min-h-11 shrink-0 rounded-full border border-line px-3 text-[14px] font-semibold text-ink-2"
        >
          मिटाएँ
        </button>
      </div>
      <dl className="mt-1.5 space-y-1 text-[15px] leading-snug">
        {terms && (
          <Row k={r.door === "purana" ? "loan" : "offer"}>
            <span className="num">{terms}</span>
          </Row>
        )}
        {r.per100Year !== undefined && (
          <Row k="सालाना खर्च">
            हर ₹100 पे साल का लगभग <b className="num">{rupees(r.per100Year)}</b>
          </Row>
        )}
        {r.recommendation && (
          <Row k="बैंक से पूछें">
            {r.recommendation}
            {r.recRatePct !== undefined && <span className="num text-ink-3"> (सैंपल रेट: हर ₹100 पे साल का लगभग {rupees(r.recRatePct)})</span>}
          </Row>
        )}
        {r.saving !== undefined && r.saving > 0 && (
          <Row k="बचत">
            लगभग <b className="num text-safe">{rupees(r.saving)}</b>
          </Row>
        )}
      </dl>
    </article>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-[92px] shrink-0 text-ink-3">{k}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
