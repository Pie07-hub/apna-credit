"use client";

import { useState } from "react";
import type { SlotKey } from "@/lib/dialogue";
import type { Door } from "@/lib/nlu";
import { InCallView } from "./call/InCallView";
import { ChatView } from "./chat/ChatView";
import { LogoMark } from "./Icons";
import { ProviderPill } from "./ProviderPill";
import { StartScreen } from "./StartScreen";
import { useConversation } from "./useConversation";

type View = "start" | "call" | "chat";

/** One page, three views. The session lives in browser memory only and is gone on reload. */
export function AppShell() {
  const conv = useConversation();
  const [view, setView] = useState<View>("start");
  const [callLive, setCallLive] = useState(false);
  const [subtitles, setSubtitles] = useState(false);

  const start = (door: Door) => {
    conv.send({ type: "start", door });
    setCallLive(true);
    setView("call");
  };
  const common = {
    items: conv.items,
    lastReplies: conv.lastReplies,
    thinking: conv.thinking,
    subtitles,
    onText: (t: string) => conv.send({ type: "text", text: t }),
    onYes: () => conv.send({ type: "yes" }),
    onChange: () => conv.send({ type: "text", text: "बदलो" }),
    onKeypad: (slot: SlotKey, value: number) => conv.send({ type: "keypad", slot, value }),
    onEnd: () => {
      setCallLive(false);
      setView("chat");
    },
  };

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[420px] flex-col bg-bg md:my-6 md:h-[calc(100dvh-3rem)] md:overflow-hidden md:rounded-[32px] md:border md:border-line md:shadow-[0_8px_40px_rgba(43,42,107,0.08)]">
      <header className="flex items-center gap-2 border-b border-line/70 bg-bg/95 px-4 py-3">
        <button
          type="button"
          className="flex items-center gap-2"
          aria-label="शुरू से"
          onClick={() => {
            conv.reset();
            setCallLive(false);
            setView("start");
          }}
        >
          <LogoMark className="size-9 shrink-0" />
          <span className="whitespace-nowrap text-[19px] font-bold text-primary">Apna Credit</span>
        </button>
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

      {view === "start" && <StartScreen onPick={start} subtitles={subtitles} />}
      {view === "call" && <InCallView {...common} onChat={() => setView("chat")} />}
      {view === "chat" && (
        <ChatView
          {...common}
          callLive={callLive}
          onBackToCall={() => setView("call")}
          onStartCall={() => {
            setCallLive(true);
            setView("call");
          }}
        />
      )}
    </div>
  );
}
