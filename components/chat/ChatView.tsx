"use client";

import { useEffect, useRef } from "react";
import { CardView } from "../cards/CardView";
import { Keypad } from "../cards/Keypad";
import { Composer, CtrlButton, QuickReplies, STATE_WORD, VoiceCircle } from "../call/parts";
import type { ViewProps } from "../call/InCallView";
import { PhoneDownIcon, PhoneIcon } from "../Icons";
import type { Item } from "../useConversation";

/** The chat view: the whole thread with inline cards. CallBar while a call is live, ChatBar otherwise. */
export function ChatView(p: ViewProps & { callLive: boolean; onBackToCall: () => void; onStartCall: () => void }) {
  const end = useRef<HTMLDivElement>(null);
  const latestBatch = p.lastReplies[0]?.batch;
  const last = p.lastReplies.at(-1)?.reply;
  const shareText = p.lastReplies.map((r) => r.reply.display).join("\n");

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [p.items.length, p.thinking]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {p.items.map((it) => (it.who === "user" ? <UserBubble key={it.id} item={it} /> : <AgentTurn key={it.id} item={it} active={it.batch === latestBatch} {...p} shareText={shareText} />))}
        {p.thinking && (
          <p className="text-[15px] text-ink-2" role="status">
            {STATE_WORD.thinking.hi}
          </p>
        )}
        {!p.thinking && last?.keypadFor && <Keypad key={last.keypadFor} slot={last.keypadFor} subtitles={p.subtitles} onSubmit={p.onKeypad} />}
        {!p.thinking && last && !last.cards.some((c) => c.type === "readBack") && <QuickReplies chips={last.chips} onPick={p.onText} />}
        <div ref={end} />
      </div>

      {p.callLive ? (
        <CallBar thinking={p.thinking} subtitles={p.subtitles} onText={p.onText} onBack={p.onBackToCall} onEnd={p.onEnd} />
      ) : (
        <ChatBar thinking={p.thinking} onText={p.onText} onStartCall={p.onStartCall} />
      )}
    </div>
  );
}

function UserBubble({ item }: { item: Extract<Item, { who: "user" }> }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-[20px] rounded-br-md bg-primary px-4 py-2.5 text-[17px] leading-snug text-white">
        {item.via === "voice" && <span className="mb-0.5 block text-[12px] font-semibold text-white/75">आवाज़</span>}
        {item.text}
      </div>
    </div>
  );
}

function AgentTurn({
  item,
  active,
  subtitles,
  onYes,
  onChange,
  shareText,
}: { item: Extract<Item, { who: "app" }>; active: boolean; shareText: string } & ViewProps) {
  const { reply } = item;
  return (
    <div className="animate-rise space-y-3">
      <p className="text-[18px] leading-relaxed text-ink">
        {reply.display}
        {subtitles && <span className="mt-1 block text-[14px] leading-snug text-ink-2">{reply.en}</span>}
      </p>
      {reply.cards.map((c, i) => (
        <CardView key={`${c.type}-${i}`} card={c} subtitles={subtitles} layout="chat" actions={{ active, onYes, onChange, shareText }} />
      ))}
    </div>
  );
}

/** Shown in the chat view while a call is live: the voice placeholder, state word, back to call, end. */
function CallBar({
  thinking,
  subtitles,
  onText,
  onBack,
  onEnd,
}: {
  thinking: boolean;
  subtitles: boolean;
  onText: (t: string) => void;
  onBack: () => void;
  onEnd: () => void;
}) {
  const w = STATE_WORD[thinking ? "thinking" : "listening"];
  return (
    <div className="px-3 pb-3">
      <div className="mb-2 flex">
        <Composer onSend={onText} disabled={thinking} />
      </div>
      <div className="flex items-center gap-3 rounded-[var(--radius-bar)] bg-gradient-to-r from-primary to-primary-2 p-2 pl-3 text-white shadow-[0_8px_24px_rgba(43,42,107,0.25)]">
        <button type="button" onClick={onBack} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left" aria-label="कॉल पर लौटें">
          <VoiceCircle size={40} listening={!thinking} />
          <span className="min-w-0">
            <span className="block text-[16px] font-bold">अपना क्रेडिट</span>
            <span className="block text-[13px] text-white/80" role="status">
              {w.hi}
              {subtitles && ` · ${w.en}`}
            </span>
          </span>
        </button>
        <CtrlButton label="कॉल खत्म करें" tone="end" onClick={onEnd}>
          <PhoneDownIcon className="size-6" />
        </CtrlButton>
      </div>
    </div>
  );
}

/** Shown when no call is live: type, or start a call again. */
function ChatBar({ thinking, onText, onStartCall }: { thinking: boolean; onText: (t: string) => void; onStartCall: () => void }) {
  return (
    <div className="flex items-center gap-2 border-t border-line/70 bg-bg/95 px-3 py-3">
      <Composer onSend={onText} disabled={thinking} />
      <button
        type="button"
        onClick={onStartCall}
        aria-label="कॉल शुरू करें"
        className="grid size-12 shrink-0 place-items-center rounded-full bg-call text-white"
      >
        <PhoneIcon className="size-5" />
      </button>
    </div>
  );
}
