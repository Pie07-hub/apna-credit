"use client";

import { useEffect, useRef, useState } from "react";
import type { Card, SlotKey } from "@/lib/dialogue";
import { CardView } from "../cards/CardView";
import { Keypad } from "../cards/Keypad";
import { ChipPill, slotChipList } from "../cards/SlotChips";
import { ChatIcon, KeyboardIcon, MicIcon, PhoneDownIcon } from "../Icons";
import type { Item } from "../useConversation";
import { Composer, CtrlButton, QuickReplies, STATE_WORD, VoiceCircle, type CallState } from "./parts";

type AppItem = Extract<Item, { who: "app" }>;

export interface ViewProps {
  items: Item[];
  lastReplies: AppItem[];
  thinking: boolean;
  subtitles: boolean;
  onText: (t: string) => void;
  onYes: () => void;
  onChange: () => void;
  onKeypad: (slot: SlotKey, value: number) => void;
  onEnd: () => void;
}

/** Points around the circle for the listening constellation, as [x%, y%]. */
const ORBIT: [number, number][] = [
  [50, 6],
  [84, 28],
  [84, 72],
  [50, 94],
  [16, 72],
  [16, 28],
];

/** The in-call view: voice visual, listening constellation, live caption, the current card, controls. */
export function InCallView(p: ViewProps & { onChat: () => void }) {
  const [captions, setCaptions] = useState(true);
  const [typing, setTyping] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const state: CallState = p.thinking ? "thinking" : "listening";
  const last = p.lastReplies.at(-1)?.reply;
  const cards = p.lastReplies.flatMap((r) => r.reply.cards);
  const chipsCard = cards.find((c): c is Extract<Card, { type: "slotChips" }> => c.type === "slotChips");
  const mainCards = cards.filter((c) => c.type !== "slotChips");
  // With a result on screen the voice visual shrinks to one row, so the card leads.
  const compact = !p.thinking && mainCards.length > 0;
  const lastUser = [...p.items].reverse().find((i): i is Extract<Item, { who: "user" }> => i.who === "user");
  const shareText = p.lastReplies.map((r) => r.reply.display).join("\n");

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [p.lastReplies]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {compact ? (
        <div className="flex items-center justify-center gap-3 pt-3">
          <VoiceCircle listening={state === "listening"} />
          <StateWord state={state} subtitles={p.subtitles} />
        </div>
      ) : (
        <>
          <div className="relative mx-auto mt-3 h-[210px] w-full max-w-[360px]" aria-label="अब तक की बातें">
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <VoiceCircle listening={state === "listening"} />
            </div>
            {chipsCard &&
              slotChipList(chipsCard)
                .slice(0, ORBIT.length)
                .map((c, i) => (
                  <span
                    key={c.key}
                    className="absolute -translate-x-1/2 -translate-y-1/2 animate-rise"
                    style={{ left: `${ORBIT[i][0]}%`, top: `${ORBIT[i][1]}%`, animationDelay: `${i * 60}ms` }}
                  >
                    <ChipPill chip={c} subtitles={p.subtitles} />
                  </span>
                ))}
          </div>
          <div className="mt-2 text-center">
            <StateWord state={state} subtitles={p.subtitles} />
          </div>
        </>
      )}

      <div ref={scroller} className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4">
        {p.thinking && lastUser && <p className="text-center text-[15px] text-ink-2">“{lastUser.text}”</p>}
        {compact ? (
          <>
        {!p.thinking &&
          mainCards.map((c, i) => (
            <CardView
              key={`${c.type}-${i}`}
              card={c}
              subtitles={p.subtitles}
              layout="call"
              actions={{ active: true, onYes: p.onYes, onChange: p.onChange, shareText }}
            />
          ))}
        {!p.thinking && captions && (
          <div className="space-y-2" aria-label="कैप्शन">
            {p.lastReplies.map((r, i) => (
              <p
                key={r.id}
                className={`animate-rise text-center leading-snug ${i === p.lastReplies.length - 1 ? "text-[20px] font-semibold text-ink" : "text-[16px] text-ink-2"}`}
              >
                {r.reply.display}
                {p.subtitles && <span className="mt-0.5 block text-[14px] font-normal text-ink-2">{r.reply.en}</span>}
              </p>
            ))}
          </div>
        )}
          </>
        ) : (
          <>
        {!p.thinking && captions && (
          <div className="space-y-2" aria-label="कैप्शन">
            {p.lastReplies.map((r, i) => (
              <p
                key={r.id}
                className={`animate-rise text-center leading-snug ${i === p.lastReplies.length - 1 ? "text-[20px] font-semibold text-ink" : "text-[16px] text-ink-2"}`}
              >
                {r.reply.display}
                {p.subtitles && <span className="mt-0.5 block text-[14px] font-normal text-ink-2">{r.reply.en}</span>}
              </p>
            ))}
          </div>
        )}
        {!p.thinking &&
          mainCards.map((c, i) => (
            <CardView
              key={`${c.type}-${i}`}
              card={c}
              subtitles={p.subtitles}
              layout="call"
              actions={{ active: true, onYes: p.onYes, onChange: p.onChange, shareText }}
            />
          ))}
          </>
        )}
        {!p.thinking && last?.keypadFor && <Keypad key={last.keypadFor} slot={last.keypadFor} subtitles={p.subtitles} onSubmit={p.onKeypad} />}
        {!p.thinking && last && !mainCards.some((c) => c.type === "readBack") && (
          <div className="flex justify-center">
            <QuickReplies chips={last.chips} onPick={p.onText} />
          </div>
        )}
      </div>

      <div className="border-t border-line/70 bg-bg/95 px-4 pb-4 pt-3">
        {typing && (
          <div className="mb-3 flex">
            <Composer onSend={p.onText} disabled={p.thinking} />
          </div>
        )}
        <div className="flex items-center justify-between" role="toolbar" aria-label="कॉल कंट्रोल">
          <CtrlButton label="टाइप करके" pressed={typing} onClick={() => setTyping((t) => !t)}>
            <KeyboardIcon className="size-5" />
          </CtrlButton>
          <CtrlButton label="चैट देखें" onClick={p.onChat}>
            <ChatIcon className="size-5" />
          </CtrlButton>
          <CtrlButton label="माइक: आवाज़ अगले चरण में जुड़ेगी" tone="mic" size={64} disabled>
            <MicIcon className="size-7" />
          </CtrlButton>
          <CtrlButton label="कैप्शन" pressed={captions} onClick={() => setCaptions((c) => !c)}>
            CC
          </CtrlButton>
          <CtrlButton label="कॉल खत्म करें" tone="end" onClick={p.onEnd}>
            <PhoneDownIcon className="size-6" />
          </CtrlButton>
        </div>
      </div>
    </div>
  );
}

function StateWord({ state, subtitles }: { state: CallState; subtitles: boolean }) {
  return (
    <p className="text-[15px] font-semibold text-voice" role="status">
      अपना क्रेडिट · {STATE_WORD[state].hi}
      {subtitles && <span className="block text-[12px] font-normal text-ink-2">{STATE_WORD[state].en}</span>}
    </p>
  );
}
