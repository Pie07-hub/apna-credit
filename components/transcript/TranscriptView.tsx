"use client";

import { useEffect, useRef, useState } from "react";
import { CardView, isVisible } from "../cards/CardView";
import { Safety } from "../cards/Safety";
import { CallBar, type BarState } from "../call/CallBar";
import { CallButtonCompact } from "../call/CallButton";
import { Pills } from "../call/CallView";
import { BackIcon, MicIcon, ShieldAlertIcon } from "../Icons";
import type { AppItem, Conversation, Item } from "../useConversation";
import { VoiceSphere } from "../voice/VoiceSphere";

const barState = (t: Conversation["turn"], fallback: boolean): BarState =>
  t === "thinking" ? "thinking" : t === "speaking" ? "speaking" : fallback ? "error" : "listening";

/**
 * The transcript view (design 9 to 12): the same call, written down, with its cards.
 * No text input here. While the call is live the mini CallBar sits at the bottom; after it ends, the compact CallButton.
 */
export function TranscriptView({
  conv,
  callLive,
  fallback,
  subtitles,
  onBack,
  onOpenCall,
  onEnd,
  onCallAgain,
}: {
  conv: Conversation;
  callLive: boolean;
  fallback: boolean;
  subtitles: boolean;
  onBack: () => void;
  onOpenCall: () => void;
  onEnd: () => void;
  onCallAgain: () => void;
}) {
  const end = useRef<HTMLDivElement>(null);
  const [safety, setSafety] = useState(false);
  const [captions, setCaptions] = useState(true);
  const latest = conv.batch;
  const shareText = conv.lastReplies.map((r) => r.reply.display).join("\n");

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [conv.items.length]);

  return (
    <div className="bg-sheet flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2.5 border-b border-line-2 bg-[rgba(251,250,254,.85)] px-4 pb-2.5 pt-3.5">
        <button type="button" onClick={onBack} aria-label="पीछे" className="grid size-10 place-items-center text-deep">
          <BackIcon className="size-[22px]" strokeWidth={2.2} />
        </button>
        <VoiceSphere size={28} state="idle" />
        <span className="flex-1 leading-tight">
          <span className="block text-[18px] font-bold text-deep">कॉल की बातचीत</span>
          <span className="text-[13px] text-ink-3">जो बोला गया, वही यहाँ लिखा है</span>
        </span>
        <button
          type="button"
          onClick={() => setSafety((s) => !s)}
          aria-pressed={safety}
          aria-label="सुरक्षा और हेल्पलाइन"
          className="grid size-10 place-items-center rounded-full border border-line bg-white text-ink-2"
        >
          <ShieldAlertIcon className="size-[18px]" />
        </button>
      </header>

      <main className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
        {safety && <Safety kind="red_flag" subtitles={subtitles} />}
        {conv.items.map((it) =>
          it.who === "user" ? (
            <UserLine key={it.id} item={it} />
          ) : (
            <AgentLine
              key={it.id}
              item={it}
              subtitles={subtitles}
              actions={{
                active: callLive && it.batch === latest,
                onYes: () => conv.send({ type: "yes" }),
                onChange: () => conv.send({ type: "text", text: "बदलो" }),
                shareText,
              }}
            />
          ),
        )}
        {conv.turn === "thinking" && <p className="pl-9 text-[15px] text-ink-3">सोच रहा है…</p>}
        {callLive && conv.turn !== "thinking" && !conv.last?.cards.some((c) => c.type === "readBack") && (
          <Pills reply={conv.last} align="start" onPick={(t) => conv.send({ type: "text", text: t })} />
        )}
        <div ref={end} />
      </main>

      <div className="shrink-0 px-4 pb-[18px] pt-2">
        {callLive ? (
          <CallBar state={barState(conv.turn, fallback)} captions={captions} onCaptions={() => setCaptions((c) => !c)} onOpen={onOpenCall} onEnd={onEnd} />
        ) : (
          <CallButtonCompact onClick={onCallAgain} />
        )}
      </div>
    </div>
  );
}

function UserLine({ item }: { item: Extract<Item, { who: "user" }> }) {
  return (
    <div className="ml-auto max-w-[300px] rounded-[18px] bg-[#EEEAF6] px-3.5 pb-2.5 pt-2">
      <div className="num flex items-center gap-1 text-[11px] font-bold tracking-wide text-ink-3">
        {item.via === "voice" ? (
          <>
            <MicIcon className="size-3" strokeWidth={2.4} />
            आवाज़
          </>
        ) : (
          "लिखा हुआ"
        )}
      </div>
      <div className="mt-0.5 text-[16px] leading-snug">{item.text}</div>
    </div>
  );
}

function AgentLine({ item, subtitles, actions }: { item: AppItem; subtitles: boolean; actions: Parameters<typeof CardView>[0]["actions"] }) {
  const { reply } = item;
  const cards = reply.cards.filter(isVisible);
  return (
    <div className="space-y-3">
      <div className="flex gap-2.5">
        <span aria-hidden className="mt-0.5 size-[26px] shrink-0 rounded-full" style={{ background: "radial-gradient(circle at 35% 30%, #A58BF0, #6C46D6 50%, #2E0A56)" }} />
        <div>
          <div className="text-[14px] font-semibold text-primary">अपना क्रेडिट</div>
          <div className="text-[17px] leading-snug">{reply.display}</div>
          {subtitles && <div className="mt-0.5 text-[14px] leading-snug text-ink-3">{reply.en}</div>}
        </div>
      </div>
      {cards.map((c, i) => (
        <CardView key={i} card={c} subtitles={subtitles} actions={actions} />
      ))}
    </div>
  );
}
