"use client";

import { useState } from "react";
import type { SlotKey } from "@/lib/dialogue";
import { formatINR } from "@/lib/finance";

const LABEL: Partial<Record<SlotKey, { hi: string; money: boolean; count?: boolean }>> = {
  "loan.principal": { hi: "कितने रुपये लिए", money: true },
  "loan.instalment": { hi: "हर किस्त कितनी", money: true },
  "loan.count": { hi: "कुल कितने", money: false, count: true },
  "loan.fees": { hi: "फ़ीस कितनी", money: true },
  "offer.principal": { hi: "ऑफ़र कितने का", money: true },
  "offer.instalment": { hi: "हर किस्त कितनी", money: true },
  "offer.count": { hi: "कुल कितने", money: false, count: true },
  "offer.fees": { hi: "फ़ीस कितनी", money: true },
  "need.amount": { hi: "कितने रुपये चाहिए", money: true },
  "profile.dailyEarnings": { hi: "रोज़ की कमाई", money: true },
  "profile.dailyHouseholdSpend": { hi: "घर का रोज़ खर्च", money: true },
  "existing.instalment": { hi: "पुराने लोन की किस्त", money: true },
};

/** Slots the keypad can answer. */
export const keypadSlot = (slot?: SlotKey): slot is SlotKey => !!slot && slot in LABEL;

const UNITS = [
  { hi: "दिन", word: "दिन" },
  { hi: "हफ़्ते", word: "हफ़्ते" },
  { hi: "महीने", word: "महीने" },
];

/**
 * The Fallback number keypad. A count with a unit goes to the machine as text ("100 दिन") so it is
 * parsed like speech; every other number goes in as a keypad value for its slot.
 */
export function KeypadSheet({
  slot,
  onValue,
  onText,
}: {
  slot: SlotKey;
  onValue: (slot: SlotKey, value: number) => void;
  onText: (t: string) => void;
}) {
  const l = LABEL[slot] ?? { hi: "नंबर", money: false };
  const [digits, setDigits] = useState("");
  const [unit, setUnit] = useState(0);
  const press = (d: string) => setDigits((x) => (x + d).replace(/^0+(?=\d)/, "").slice(0, 8));
  const value = digits ? Number(digits) : undefined;
  const submit = () => {
    if (value === undefined || value <= 0) return;
    if (l.count) onText(`${value} ${UNITS[unit].word}`);
    else onValue(slot, value);
    setDigits("");
  };
  return (
    <section aria-label="नंबर पैड" className="rounded-t-3xl border-t border-warm-line bg-white px-4 pb-[18px] pt-3.5 shadow-[0_-6px_24px_rgba(28,26,23,.08)]">
      <div className="flex items-baseline justify-between">
        <span className="text-[15px] text-ink-2">{l.hi}</span>
        <span aria-live="polite">
          <span className="num text-[34px] font-bold">
            {l.money ? "₹" : ""}
            {value !== undefined ? formatINR(value) : <span className="text-ink-2/40">0</span>}
          </span>
          {l.count && <span className="text-[18px] font-semibold"> {UNITS[unit].hi}</span>}
        </span>
      </div>
      {l.count && (
        <div role="radiogroup" aria-label="इकाई" className="mt-2 grid grid-cols-3 gap-1.5 rounded-[14px] bg-muted p-1">
          {UNITS.map((u, i) => (
            <button
              key={u.hi}
              type="button"
              role="radio"
              aria-checked={unit === i}
              onClick={() => setUnit(i)}
              className={`h-[38px] rounded-[10px] text-[16px] ${unit === i ? "bg-primary font-semibold text-white" : ""}`}
            >
              {u.hi}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            className="num h-[54px] rounded-[14px] border border-warm-line bg-bg text-[24px] font-semibold text-ink active:bg-muted"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          aria-label="मिटाइए"
          onClick={() => setDigits((x) => x.slice(0, -1))}
          className="num h-[54px] rounded-[14px] border border-warm-line bg-bg text-[24px] font-semibold text-ink active:bg-muted"
        >
          ⌫
        </button>
      </div>
      <button
        type="button"
        disabled={!value}
        onClick={submit}
        className="mt-2.5 h-[52px] w-full rounded-2xl bg-call text-[19px] font-bold text-white disabled:opacity-40"
      >
        ठीक है
      </button>
    </section>
  );
}
