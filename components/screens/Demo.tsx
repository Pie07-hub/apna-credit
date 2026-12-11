"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckIcon, NextIcon, PauseIcon, PlayIcon } from "../Icons";
import { LogoTile } from "../ui/Brand";
import { BROWSER_RATE, hindiVoice, speakMs } from "../voice/capabilities";
import { AGENT, STATE_WORD } from "../voice/agent";
import { VoiceSphere } from "../voice/VoiceSphere";
import { buildDemo, DEMO_NAME, nextResult } from "./demoTimeline";

const USER_MS = 2400;
const GAP_MS = 500;

type AudioMode = "checking" | "files" | "tts" | "silent";

/** Demo clips present in public/audio: the static manifest the prerender writes, else the folder listing. */
async function demoFiles(): Promise<string[]> {
  for (const url of ["/audio/manifest.json", "/api/demo-audio"]) {
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) continue;
      const { files } = (await r.json()) as { files?: unknown };
      if (Array.isArray(files)) return files.filter((f): f is string => typeof f === "string");
    } catch {}
  }
  return [];
}

/**
 * Demo (design 7): the Ramesh script (data/demo-script.json) plays by itself in the call style. No mic, no keys.
 * Audio (Phase 5.1 A4): every line that has a pre-rendered file plays it (Sakshi's real voice, no provider
 * call); a line without one shows as captions only. Only when no file exists at all does Sakshi fall back
 * to the browser's Hindi voice, else silent captions.
 */
export function Demo({ onClose }: { onClose: (name: string) => void }) {
  const lines = useMemo(() => buildDemo(), []);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [subtitles, setSubtitles] = useState(true);
  const [mode, setMode] = useState<AudioMode>("checking");
  const [have, setHave] = useState<Set<string>>(() => new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const line = lines[i];

  useEffect(() => {
    let live = true;
    const wanted = new Set(lines.map((l) => l.audio).filter(Boolean) as string[]);
    demoFiles().then((files) => {
      if (!live) return;
      const present = new Set(files.filter((f) => wanted.has(f)));
      setHave(present);
      if (present.size) return setMode("files");
      setMode(hindiVoice() ? "tts" : "silent");
    });
    return () => {
      live = false;
    };
  }, [lines]);

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    audio.current?.pause();
    audio.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const advance = useCallback(() => setI((x) => (x < lines.length - 1 ? x + 1 : x)), [lines.length]);

  useEffect(() => {
    if (!playing || mode === "checking" || !line) return;
    const atEnd = i >= lines.length - 1;
    const done = () => {
      if (atEnd) return setPlaying(false);
      timer.current = setTimeout(advance, GAP_MS);
    };
    const fallbackMs = line.speaker === "app" ? speakMs(line.display) : USER_MS;
    if (mode === "files" && line.audio && have.has(line.audio)) {
      const a = new Audio(`/audio/${line.audio}`);
      audio.current = a;
      a.onended = done;
      a.onerror = () => (timer.current = setTimeout(done, fallbackMs));
      a.play().catch(() => (timer.current = setTimeout(done, fallbackMs)));
    } else if (mode === "tts" && line.speaker === "app") {
      const u = new SpeechSynthesisUtterance(line.speak);
      const v = hindiVoice();
      if (v) u.voice = v;
      u.lang = "hi-IN";
      u.rate = BROWSER_RATE;
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    } else {
      timer.current = setTimeout(done, fallbackMs);
    }
    return stop;
  }, [i, playing, mode, have, line, lines.length, advance, stop]);

  const close = () => {
    stop();
    onClose(DEMO_NAME);
  };
  const app = line?.speaker === "app";
  const route = line?.bridged ? "पुराना लोन → नया लोन" : line?.door === "naya" ? "नया लोन" : line?.door === "purana" ? "पुराना लोन" : "";

  return (
    <div className="bg-sheet flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-warm-line px-5 pb-3 pt-4">
        <div className="flex items-center gap-2.5">
          <LogoTile />
          <span className="text-[19px] font-bold">Apna Credit</span>
          <span className="num rounded-md bg-accent px-[7px] py-[3px] text-[11px] font-bold tracking-[.6px]">DEMO</span>
        </div>
        <button
          type="button"
          onClick={() => setSubtitles((x) => !x)}
          aria-pressed={subtitles}
          aria-label="English subtitles"
          className={`hit44 num h-[30px] whitespace-nowrap rounded-lg border-[1.5px] border-primary px-2.5 text-[12px] font-bold ${subtitles ? "bg-primary text-white" : "text-primary"}`}
        >
          {subtitles ? "English subtitles ✓" : "English subtitles"}
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-tint px-3 py-2.5">
          <div aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-[20px] font-bold text-accent">
            र
          </div>
          {/* The persona's own facts (brief 2.3); the demo's numbers all come from the engine below. */}
          <div className="leading-snug">
            <div className="text-[16px] font-bold">रमेश, 34 · कपड़ों की दुकान, लखनऊ</div>
            <div className="text-[13px] text-ink-2">Demo persona · earns ₹1,200/day · household ₹600/day</div>
          </div>
        </div>

        <div className="mt-5 flex justify-center">
          <VoiceSphere size={170} state={!playing ? "idle" : app ? "speaking" : "listening"} background="#F3EEFC" label="" />
        </div>
        <div className="mt-2 text-center text-[14px] text-ink-2" role="status">
          {!playing ? "रुका हुआ" : app ? `${AGENT} ${STATE_WORD.speaking}` : `${DEMO_NAME} बोल रहे हैं…`}
        </div>
        <div className="mx-5 mt-3 text-center" aria-live="polite">
          <span className="num inline-flex h-[22px] items-center rounded-md border border-[#CFC4F2] px-2 text-[11px] font-bold tracking-wide text-primary">CC</span>
          {line && (
            <>
              <p className={`mt-2 text-[18px] font-medium leading-normal ${app ? "" : "text-primary-2"}`}>
                {!app && <span className="text-[13px] font-semibold text-ink-3">{DEMO_NAME}: </span>}
                {line.display}
              </p>
              {subtitles && <p className="mt-1.5 text-[13px] leading-snug text-ink-3">{line.en}</p>}
            </>
          )}
        </div>
        <div className="mx-4 mt-4 flex items-center gap-2 rounded-xl bg-safe-bg px-3 py-2 text-[13px] text-[#14532D]">
          <CheckIcon className="size-4 shrink-0 text-safe" strokeWidth={2.4} />
          हर नंबर लाइव हिसाब से आता है · numbers from the live engine
        </div>
        {mode === "silent" && <p className="mx-4 mt-2 text-center text-[12px] text-ink-3">इस ब्राउज़र में हिंदी आवाज़ नहीं मिली, इसलिए सिर्फ़ कैप्शन।</p>}
      </div>

      <div className="shrink-0 px-4 pb-5 pt-3">
        <section aria-label="डेमो कंट्रोल" className="rounded-[18px] border border-warm-line bg-white px-3.5 py-3">
          <div className="flex justify-between text-[13px] text-ink-2">
            <span className="num">
              लाइन {line?.n ?? 0} / {lines.length}
            </span>
            <span>{route}</span>
          </div>
          <div aria-hidden className="mt-1.5 h-1.5 rounded-[3px] bg-[#EFE7DA]">
            <div className="h-1.5 rounded-[3px] bg-accent transition-[width]" style={{ width: `${((i + 1) / lines.length) * 100}%` }} />
          </div>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (playing) stop();
                setPlaying((x) => !x);
              }}
              aria-label={playing ? "रोकिए" : "चलाइए"}
              className="grid h-11 w-12 place-items-center rounded-xl border border-warm-line bg-bg text-primary"
            >
              {playing ? <PauseIcon className="size-[18px]" /> : <PlayIcon className="size-[18px]" />}
            </button>
            <button
              type="button"
              onClick={() => {
                stop();
                advance();
              }}
              aria-label="अगली लाइन"
              className="grid h-11 w-12 place-items-center rounded-xl border border-warm-line bg-bg text-primary"
            >
              <NextIcon className="size-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                stop();
                setI((x) => nextResult(lines, x));
              }}
              className="h-11 flex-1 rounded-xl bg-primary text-[15px] font-semibold text-white"
            >
              सीधे नतीजे पर जाएँ
            </button>
          </div>
        </section>
        <button
          type="button"
          onClick={close}
          className="mt-3 flex h-[52px] w-full items-center justify-center rounded-2xl border-[1.5px] border-end text-[17px] font-bold text-end"
        >
          डेमो बंद करें
        </button>
      </div>
    </div>
  );
}
