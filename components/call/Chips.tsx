"use client";

// Quick replies under Sakshi's question. Every chip is at least 44 px tall. The assets question is
// multi-choice: pick any, then "ठीक है"; "कुछ नहीं" and "छोड़िए" answer at once.

import { useState } from "react";
import type { Reply } from "@/lib/dialogue";

const MULTI = ["सोना", "FD", "ज़मीन/मकान"];

export function Chips({ reply, onPick, align = "center" }: { reply?: Reply; onPick: (t: string) => void; align?: "center" | "start" }) {
  const [picked, setPicked] = useState<{ for?: Reply; set: string[] }>({ set: [] });
  if (!reply?.chips.length) return null;
  const multi = MULTI.every((m) => reply.chips.includes(m));
  const chosen = picked.for === reply ? picked.set : [];
  const confirm = reply.chips.includes("हाँ, सही है");
  return (
    <div className={`flex flex-wrap gap-2 ${align === "center" ? "justify-center" : ""}`} role="group" aria-label="जल्दी जवाब">
      {reply.chips.map((c, i) => {
        const toggle = multi && MULTI.includes(c);
        const on = chosen.includes(c);
        const strong = toggle ? on : i === 0 && !multi;
        return (
          <button
            key={c}
            type="button"
            aria-pressed={toggle ? on : undefined}
            onClick={() => {
              if (!toggle) return onPick(c);
              setPicked({ for: reply, set: on ? chosen.filter((x) => x !== c) : [...chosen, c] });
            }}
            className={`${confirm ? "h-12" : "h-11"} min-w-11 rounded-full px-4 text-[16px] ${
              strong
                ? confirm && i === 0
                  ? "bg-call font-bold text-white"
                  : "border-[1.5px] border-primary bg-tint font-semibold text-primary"
                : "border border-line bg-white text-ink"
            }`}
          >
            {on ? `✓ ${c}` : c}
          </button>
        );
      })}
      {multi && chosen.length > 0 && (
        <button type="button" onClick={() => onPick(`${chosen.join(" और ")} है`)} className="h-11 rounded-full bg-primary px-5 text-[16px] font-bold text-white">
          ठीक है
        </button>
      )}
    </div>
  );
}
