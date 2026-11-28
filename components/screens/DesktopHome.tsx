"use client";

import { SCHEMES } from "@/lib/schemes";
import { CallButton } from "../call/CallButton";
import { EnToggle } from "../ui/Brand";
import { ProviderPill } from "../ui/ProviderPill";
import { greeting, HEADLINE, SchemeCard, StarterIcon, STARTERS, type HomeProps } from "./Home";

/** Laptop Home (design 13): the centre column. The left rail lives in the shell. */
export function DesktopHome(p: HomeProps) {
  return (
    <div className="bg-app relative flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-7 pb-7 pt-[22px]">
      <div className="flex gap-2.5 self-stretch justify-end">
        <ProviderPill />
        <EnToggle on={p.subtitles} onToggle={p.onSubtitles} size="md" />
      </div>
      <div className="flex w-full max-w-[820px] flex-col items-center">
        <p className="mt-9 text-[20px] text-ink-2">{greeting(p.name)}</p>
        <h1 className="text-gradient mt-1 text-center text-[40px] font-bold leading-[1.2]">{HEADLINE}</h1>
        {p.subtitles && <p className="mt-1 text-[16px] text-ink-3">How can we help you today?</p>}
        <div className="mt-6 grid w-full grid-cols-4 gap-3">
          {STARTERS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => p.onStarter(s.id)}
              className="shadow-hair flex min-h-[120px] flex-col gap-2.5 rounded-[20px] border border-line-2 bg-white p-4 text-left hover:border-brand-border"
            >
              <StarterIcon s={s} size={36} />
              <span className="text-[18px] font-semibold leading-[1.3]">{s.label}</span>
              <span className="text-[13px] text-ink-3">{p.subtitles ? s.en : s.tag}</span>
            </button>
          ))}
        </div>
        <div className="mt-[26px] flex w-full items-baseline justify-between">
          <h2 className="text-[20px] font-bold">सरकारी लोन योजनाएँ</h2>
          <button type="button" onClick={() => p.onScheme()} className="text-[15px] font-semibold text-primary">
            सब देखें ›
          </button>
        </div>
        <div className="mt-2.5 grid w-full grid-cols-3 gap-3">
          {SCHEMES.slice(0, 3).map((s) => (
            <SchemeCard key={s.id} s={s} wide onClick={() => p.onScheme(s.id)} />
          ))}
        </div>
      </div>
      <div className="mt-14 flex justify-center">
        <CallButton onClick={p.onCall} />
      </div>
    </div>
  );
}
