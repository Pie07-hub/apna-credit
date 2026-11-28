"use client";

import { useRef, useState } from "react";
import { DoorCards } from "./DoorCards";
import { LogoMark, MicIcon, ShieldIcon } from "./Icons";
import { ProviderPill } from "./ProviderPill";
import { StarterChips } from "./StarterChips";
import { TextInput } from "./TextInput";

// Phase 1 shell: layout, tokens and the provider pill. The conversation is wired in Phase 2.
export function HomeScreen() {
  const [subtitles, setSubtitles] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col bg-bg md:my-6 md:min-h-[calc(100dvh-3rem)] md:overflow-hidden md:rounded-[32px] md:border md:border-line md:shadow-[0_8px_40px_rgba(43,42,107,0.08)]">
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line/70 bg-bg/95 px-4 py-3 backdrop-blur">
        <LogoMark className="size-9 shrink-0" />
        <span className="whitespace-nowrap text-[19px] font-bold text-primary">Apna Credit</span>
        <span className="ml-auto flex items-center gap-2">
          <ProviderPill />
          <button
            type="button"
            onClick={() => setSubtitles((s) => !s)}
            aria-pressed={subtitles}
            aria-label="English subtitles"
            className={`grid h-9 min-w-11 place-items-center rounded-lg border px-2 text-[13px] font-bold ${
              subtitles ? "border-primary bg-primary text-white" : "border-line bg-surface text-ink-2"
            }`}
          >
            EN
          </button>
        </span>
      </header>

      <main className="flex flex-1 flex-col gap-6 px-4 pb-36 pt-6">
        <section>
          <h1 className="text-[28px] font-bold leading-tight text-ink">Loan lene se pehle, ek baar poochiye.</h1>
          <p className="mt-1 text-[18px] font-semibold text-primary">Ab Bharat बनेगा financially smart.</p>
          {subtitles && (
            <p className="mt-1 text-[14px] text-ink-2">Before you take a loan, ask once. Now India gets financially smart.</p>
          )}
        </section>

        <DoorCards subtitles={subtitles} />

        <StarterChips
          subtitles={subtitles}
          onPick={(id) => {
            if (id === "type") inputRef.current?.focus();
          }}
        />

        <ul className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-2" aria-label="Bharosa">
          <li aria-hidden>
            <ShieldIcon className="size-4 text-call" />
          </li>
          <li>Apna Credit loan nahi deta</li>
          <li aria-hidden>·</li>
          <li>Aawaz save nahi hoti</li>
          <li aria-hidden>·</li>
          <li>Aadhaar/PAN nahi maangte</li>
        </ul>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[420px] px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 rounded-[var(--radius-bar)] bg-gradient-to-r from-primary to-primary-2 p-2 shadow-[0_10px_30px_rgba(43,42,107,0.35)]">
          <TextInput inputRef={inputRef} />
          <button
            type="button"
            disabled
            aria-label="Bolne ke liye dabaiye (pehle sahmati)"
            title="Sahmati ke baad mic chalega"
            className="grid size-16 shrink-0 place-items-center rounded-full bg-call text-white shadow-inner disabled:opacity-60"
          >
            <MicIcon className="size-7" />
          </button>
        </div>
      </div>
    </div>
  );
}
