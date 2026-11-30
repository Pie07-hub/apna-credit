"use client";

import { SCHEMES, type Scheme } from "@/lib/schemes";
import { CallButton } from "../call/CallButton";
import { BookIcon, CoinIcon, GovIcon, HistoryIcon, SchemeGlyph, VideoIcon } from "../Icons";
import { useSaved } from "../saved";
import { Brand, EnToggle } from "../ui/Brand";
import { ProviderPill } from "../ui/ProviderPill";

export type StarterAction = "naya" | "purana" | "schemes" | "demo";

export const STARTERS: { id: StarterAction; label: string; en: string; tag: string; Icon: typeof CoinIcon; gold?: boolean }[] = [
  { id: "naya", label: "नए लोन की जानकारी चाहिए?", en: "Need a new loan?", tag: "नया लोन", Icon: CoinIcon, gold: true },
  { id: "purana", label: "पुराने लोन के बारे में समझना है।", en: "Understand a loan you have", tag: "पुराना लोन", Icon: HistoryIcon },
  { id: "schemes", label: "सरकारी लोन योजनाओं के बारे में जानें।", en: "Government loan schemes", tag: "सरकारी योजनाएँ", Icon: GovIcon },
  { id: "demo", label: "डेमो वीडियो देखें।", en: "Watch the demo", tag: "बिना माइक", Icon: VideoIcon },
];

const HOME_SCHEMES = SCHEMES.slice(0, 3);

export interface HomeProps {
  name?: string;
  subtitles: boolean;
  onSubtitles: () => void;
  onStarter: (a: StarterAction) => void;
  onScheme: (id?: string) => void;
  onCall: () => void;
  /** "मेरे हिसाब": results saved on this phone. */
  onSaved?: () => void;
}

export function greeting(name?: string) {
  return name ? `नमस्ते ${name} जी,` : "नमस्ते जी,";
}
export const HEADLINE = "बताइए, आज आपकी क्या सहायता कर सकते हैं?";

/** Home (design 2): greeting, 4 starters, schemes carousel, the big call button. No typing box. */
export function Home(p: HomeProps) {
  return (
    <div className="bg-app flex min-h-0 flex-1 flex-col overflow-y-auto">
      <header className="flex items-center justify-between px-[18px] pt-4">
        <Brand />
        <span className="flex items-center gap-2">
          <ProviderPill short />
          <EnToggle on={p.subtitles} onToggle={p.onSubtitles} />
        </span>
      </header>
      <section className="px-5 pt-[18px]">
        <div className="text-[18px] text-ink-2">{greeting(p.name)}</div>
        <h1 className="text-gradient mt-0.5 text-[24px] font-bold leading-[1.2]">{HEADLINE}</h1>
        {p.subtitles && <p className="mt-1 text-[14px] text-ink-3">How can we help you today?</p>}
      </section>
      <nav aria-label="शुरू करें" className="mx-4 mt-[18px] grid grid-cols-2 gap-2.5">
        {STARTERS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => p.onStarter(s.id)}
            className="shadow-hair flex min-h-[106px] flex-col gap-1.5 rounded-[20px] border border-line-2 bg-white px-3.5 py-[13px] text-left active:bg-tint-2"
          >
            <StarterIcon s={s} />
            <span className="text-[16px] font-semibold leading-[1.3]">{s.label}</span>
            {p.subtitles && <span className="text-[12px] text-ink-3">{s.en}</span>}
          </button>
        ))}
      </nav>
      {p.onSaved && <SavedEntry onClick={p.onSaved} />}
      <section aria-labelledby="schemes-title" className="mt-[18px]">
        <div className="flex items-baseline justify-between px-[18px]">
          <h2 id="schemes-title" className="text-[18px] font-bold">
            सरकारी लोन योजनाएँ
          </h2>
          <button type="button" onClick={() => p.onScheme()} className="min-h-10 text-[14px] font-semibold text-primary">
            सब देखें ›
          </button>
        </div>
        <div className="mt-1 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
          {HOME_SCHEMES.map((s) => (
            <SchemeCard key={s.id} s={s} onClick={() => p.onScheme(s.id)} />
          ))}
        </div>
      </section>
      <div className="mt-auto flex justify-center pb-4 pt-4">
        <CallButton onClick={p.onCall} />
      </div>
    </div>
  );
}

/** "मेरे हिसाब" on Home, with how many are saved on this phone. */
export function SavedEntry({ onClick }: { onClick: () => void }) {
  const n = useSaved().length;
  return (
    <button
      type="button"
      onClick={onClick}
      className="shadow-hair mx-4 mt-2.5 flex min-h-[52px] items-center gap-3 rounded-[16px] border border-line-2 bg-white px-3.5 text-left active:bg-tint-2"
    >
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-tint text-primary">
        <BookIcon className="size-[19px]" />
      </span>
      <span className="flex-1 text-[16px] font-semibold">मेरे हिसाब</span>
      <span className="num text-[14px] text-ink-3">{n ? `${n} सेव` : "कोई नहीं"} ›</span>
    </button>
  );
}

export function StarterIcon({ s, size = 32 }: { s: (typeof STARTERS)[number]; size?: number }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-[10px] ${s.gold ? "bg-accent-soft text-[#B9730A]" : "bg-tint text-primary"}`}
      style={{ width: size, height: size }}
    >
      <s.Icon className="size-[19px]" />
    </span>
  );
}

export function SchemeCard({ s, onClick, wide }: { s: Scheme; onClick: () => void; wide?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shadow-hair flex min-h-[132px] shrink-0 snap-start flex-col gap-1 rounded-[18px] border border-line-2 bg-white px-3.5 py-3 text-left ${wide ? "w-full" : "w-[214px]"}`}
    >
      <span className="flex items-center gap-2">
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-tint text-primary">
          <SchemeGlyph icon={s.icon} className="size-4" />
        </span>
        <b className="text-[16px] leading-tight">{s.name_hi}</b>
      </span>
      <span className="num text-[11px] font-bold tracking-[.4px] text-safe">{s.for_hi}</span>
      <span className="text-[14px] leading-[1.35] text-ink-2">{s.line_hi}</span>
    </button>
  );
}
