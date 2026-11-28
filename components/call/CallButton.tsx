"use client";

import { useEffect, useState } from "react";
import { PhoneIcon } from "../Icons";
import { useReducedMotion } from "../ui/useReducedMotion";

const LABELS = ["कॉल शुरू करें", "एक्सपर्ट से जुड़ें"];
const SWAP_MS = 3000;

const ORB = "radial-gradient(circle at 32% 28%, #A58BF0 0%, #7B5AE0 30%, #6C46D6 55%, #4C2AAE 100%)";

function Bubble({ children, tail }: { children: React.ReactNode; tail: "down" | "right" }) {
  return (
    <span className="relative inline-flex h-9 items-center whitespace-nowrap rounded-full border border-[#E3DAF8] bg-white px-4 text-[17px] font-bold text-primary-2 shadow-[0_6px_18px_rgba(46,10,86,.10)]">
      {children}
      <span
        aria-hidden
        className={`absolute size-2.5 rotate-45 bg-white ${
          tail === "down"
            ? "bottom-[-6px] left-1/2 -ml-[5px] border-b border-r border-[#E3DAF8]"
            : "right-[-6px] top-1/2 -mt-[5px] border-r border-t border-[#E3DAF8]"
        }`}
      />
    </span>
  );
}

/** The big call button on Home and the laptop. Its label swaps every 3s unless motion is reduced. */
export function CallButton({ onClick }: { onClick: () => void }) {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setI((x) => (x + 1) % LABELS.length), SWAP_MS);
    return () => clearInterval(t);
  }, [reduced]);
  const label = reduced ? LABELS[0] : LABELS[i];
  return (
    <div className="flex flex-col items-center">
      <Bubble tail="down">
        <span key={label} className="motion-safe:animate-rise" aria-live="off">
          {label}
        </span>
      </Bubble>
      <div className="relative mt-2.5 grid size-[116px] place-items-center">
        <span aria-hidden className="absolute inset-0 rounded-full border-[1.5px] border-primary/15 bg-primary/[.04] motion-safe:animate-[breathe_4s_ease-in-out_infinite]" />
        <span aria-hidden className="absolute inset-[10px] rounded-full border-[1.5px] border-primary/25 motion-safe:animate-[breathe_4s_ease-in-out_.6s_infinite]" />
        <button
          type="button"
          onClick={onClick}
          aria-label="कॉल शुरू करें"
          className="relative grid size-[82px] place-items-center rounded-full text-white shadow-[0_10px_26px_rgba(108,70,214,.42),inset_-4px_-8px_16px_rgba(46,10,86,.30)] active:scale-95"
          style={{ background: ORB }}
        >
          <PhoneIcon className="size-8" />
        </button>
      </div>
    </div>
  );
}

/** Compact variant for the transcript view after the call ends. */
export function CallButtonCompact({ label = "फिर से कॉल करें", onClick }: { label?: string; onClick: () => void }) {
  return (
    <div className="flex h-[72px] items-center justify-end gap-3">
      <Bubble tail="right">
        <span className="text-[16px]">{label}</span>
      </Bubble>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="grid size-[66px] shrink-0 place-items-center rounded-full text-white shadow-[0_0_0_7px_rgba(108,70,214,.10),0_8px_20px_rgba(108,70,214,.38)] active:scale-95"
        style={{ background: ORB }}
      >
        <PhoneIcon className="size-[26px]" />
      </button>
    </div>
  );
}
