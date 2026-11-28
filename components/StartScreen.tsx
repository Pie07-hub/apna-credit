"use client";

import type { Door } from "@/lib/nlu";
import { BagIcon, LedgerIcon } from "./Icons";

/** Temporary start screen. Welcome, Home and the Orb arrive with the v3 design. */
export function StartScreen({ onPick, subtitles }: { onPick: (door: Door) => void; subtitles: boolean }) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 px-4 py-8">
      <button
        type="button"
        onClick={() => onPick("naya")}
        className="flex min-h-24 items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-5 text-left active:bg-muted"
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-primary/8 text-primary">
          <BagIcon className="size-7" />
        </span>
        <span className="text-[24px] font-bold text-ink">
          नया लोन
          {subtitles && <span className="block text-[14px] font-normal text-ink-2">New loan</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={() => onPick("purana")}
        className="flex min-h-24 items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-5 text-left active:bg-muted"
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-primary/8 text-primary">
          <LedgerIcon className="size-7" />
        </span>
        <span className="text-[24px] font-bold text-ink">
          पुराना लोन
          {subtitles && <span className="block text-[14px] font-normal text-ink-2">Existing loan</span>}
        </span>
      </button>
      <p className="text-center text-[13px] text-ink-2">अपना क्रेडिट लोन नहीं देता · आवाज़ सेव नहीं होती</p>
    </div>
  );
}
