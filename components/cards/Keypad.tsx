"use client";

import { useState } from "react";
import type { SlotKey } from "@/lib/dialogue";
import { formatINR } from "@/lib/finance";

const LABEL: Partial<Record<SlotKey, { hi: string; en: string; money: boolean }>> = {
  "loan.principal": { hi: "कितने रुपये लिए", en: "Amount borrowed", money: true },
  "loan.instalment": { hi: "हर किस्त कितनी", en: "Each instalment", money: true },
  "loan.count": { hi: "कुल कितनी किस्तें", en: "Total instalments", money: false },
  "loan.fees": { hi: "फ़ीस कितनी", en: "Fees", money: true },
  "offer.principal": { hi: "ऑफ़र कितने का", en: "Offer amount", money: true },
  "offer.instalment": { hi: "हर किस्त कितनी", en: "Each instalment", money: true },
  "offer.count": { hi: "कुल कितनी किस्तें", en: "Total instalments", money: false },
  "offer.fees": { hi: "फ़ीस कितनी", en: "Fees", money: true },
  "need.amount": { hi: "कितने रुपये चाहिए", en: "Amount needed", money: true },
  "profile.dailyEarnings": { hi: "रोज़ की कमाई", en: "Daily earnings", money: true },
  "profile.dailyHouseholdSpend": { hi: "घर का रोज़ खर्च", en: "Daily home spend", money: true },
  "existing.instalment": { hi: "पुराने लोन की किस्त", en: "Existing instalment", money: true },
};

/** Fallback keypad after two misses on one number. */
export function Keypad({ slot, subtitles, onSubmit }: { slot: SlotKey; subtitles: boolean; onSubmit: (slot: SlotKey, value: number) => void }) {
  const [digits, setDigits] = useState("");
  const l = LABEL[slot] ?? { hi: "नंबर", en: "Number", money: false };
  const press = (d: string) => setDigits((x) => (x.length >= 8 ? x : (x + d).replace(/^0+(?=\d)/, "")));
  const value = digits ? Number(digits) : undefined;
  return (
    <section aria-label="नंबर दबाइए" className="animate-rise rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <p className="text-[15px] font-semibold text-ink-2">
        {l.hi}
        {subtitles && <span className="block text-[12px] font-normal">{l.en}</span>}
      </p>
      <p className="num mt-1 min-h-12 text-[36px] font-bold text-ink" aria-live="polite">
        {l.money ? "₹" : ""}
        {value !== undefined ? formatINR(value) : <span className="text-ink-2/40">0</span>}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Key key={d} onClick={() => press(d)}>
            {d}
          </Key>
        ))}
        <Key onClick={() => setDigits((x) => x.slice(0, -1))} label="मिटाइए">
          ⌫
        </Key>
        <Key onClick={() => press("0")}>0</Key>
        <button
          type="button"
          disabled={value === undefined}
          onClick={() => value !== undefined && onSubmit(slot, value)}
          className="min-h-14 rounded-2xl bg-call text-[18px] font-bold text-white disabled:opacity-40"
        >
          ठीक
        </button>
      </div>
    </section>
  );
}

function Key({ children, onClick, label }: { children: React.ReactNode; onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="num min-h-14 rounded-2xl border border-line bg-bg text-[24px] font-semibold text-ink active:bg-muted"
    >
      {children}
    </button>
  );
}
