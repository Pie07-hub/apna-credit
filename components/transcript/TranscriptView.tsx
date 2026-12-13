"use client";

import { useEffect, useRef, useState } from "react";
import { transcriptText } from "@/lib/voice/transcript";
import { CardView, isVisible } from "../cards/CardView";
import { Safety } from "../cards/Safety";
import { CallBar, type BarState } from "../call/CallBar";
import { TypeBox } from "../call/TypeBox";
import { needsTextBox } from "@/lib/voice/turn";
import { CallButtonCompact } from "../call/CallButton";
import { Chips } from "../call/Chips";
import { BackIcon, MicIcon, ShieldAlertIcon } from "../Icons";
import type { AppItem, Conversation, Item } from "../useConversation";
import { AGENT, STATE_WORD } from "../voice/agent";
import { SphereStill } from "../voice/SphereStill";
import { useChain } from "../voice/status";
import { sttProvider } from "@/lib/voice/chain";
import { CopyDebugTranscript, DebugTimings } from "../DebugPanel";
import { useDebug } from "../debug";

const barState = (t: Conversation["turn"], fallback: boolean): BarState =>
  t === "thinking" ? "thinking" : t === "speaking" ? "speaking" : fallback ? "error" : t === "listening" ? "listening" : "idle";

/**
 * The transcript view (design 9 to 12): the same call, written down, with its cards.
 * While the call is live the mini CallBar sits at the bottom, with the text box above it whenever typing is the
 * answer (Finale A2); after it ends, the compact CallButton.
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
  const canTalk = sttProvider(useChain()) !== "text";
  const [safety, setSafety] = useState(false);
  const [captions, setCaptions] = useState(true);
  const latest = conv.batch;
  const shareText = conv.lastReplies.map((r) => r.reply.display).join("\n");

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [conv.items.length]);

  const debug = useDebug();
  return (
    <div className="bg-sheet flex min-h-0 flex-1 flex-col" data-turn={conv.turn} data-transcript>
      <header className="flex items-center gap-2.5 border-b border-line-2 bg-[rgba(251,250,254,.85)] px-4 pb-2.5 pt-3.5">
        <button type="button" onClick={onBack} aria-label="पीछे" className="grid size-10 place-items-center text-deep">
          <BackIcon className="size-[22px]" strokeWidth={2.2} />
        </button>
        <SphereStill size={40} state="idle" background="#FBFAFE" />
        <span className="flex-1 leading-tight">
          <span className="block text-[18px] font-bold text-deep">कॉल की बातचीत</span>
          <span className="text-[13px] text-ink-3">जो बोला गया, वही यहाँ लिखा है</span>
        </span>
        {debug ? <CopyDebugTranscript /> : process.env.NODE_ENV === "development" && <CopyTranscript items={conv.items} />}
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
        {conv.turn === "thinking" && <p className="pl-10 text-[15px] text-ink-3">
            {AGENT} {STATE_WORD.thinking}
          </p>}
        {callLive && conv.turn !== "thinking" && !conv.last?.cards.some((c) => c.type === "readBack") && (
          <Chips reply={conv.last} align="start" onPick={(t) => conv.send({ type: "text", text: t })} />
        )}
        <DebugTimings />
        <div ref={end} />
      </main>

      <div className="shrink-0 px-4 pb-[18px] pt-2">
        {/* Finale A2: "लिखकर जवाब दीजिए" never shows without a box to write in. */}
        {callLive && (fallback || needsTextBox(conv.inputMode, conv.textAssist)) && conv.turn !== "speaking" && (
          <div className="-mx-4">
            <TypeBox onSend={(t) => conv.send({ type: "text", text: t })} id="transcript-text" />
          </div>
        )}
        {callLive ? (
          <CallBar
            state={barState(conv.turn, fallback || conv.inputMode === "text")}
            captions={captions}
            onCaptions={() => setCaptions((c) => !c)}
            onOpen={onOpenCall}
            onEnd={onEnd}
            onMic={canTalk ? conv.tapMic : undefined}
            analyser={conv.analyser}
          />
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
        <SphereStill size={30} state="speaking" background="#FFFFFF" className="mt-0.5" />
        <div>
          <div className="text-[14px] font-semibold text-primary">{AGENT}</div>
          <div className="text-[17px] leading-snug">
            {reply.display}
            {/* Interrupted mid-sentence (barge-in). */}
            {item.cut && <span aria-label="बीच में रोका">…</span>}
          </div>
          {subtitles && <div className="mt-0.5 text-[14px] leading-snug text-ink-3">{reply.en}</div>}
        </div>
      </div>
      {cards.map((c, i) => (
        <CardView key={i} card={c} subtitles={subtitles} actions={actions} />
      ))}
    </div>
  );
}

/**
 * Development only: copy the call (already redacted) and per-turn timings to the clipboard, so a test
 * call can be reviewed. Nothing is written to disk or the server. Not in production builds.
 */
function CopyTranscript({ items }: { items: Item[] }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    const timings = (window as unknown as { __apnaTimings?: Record<string, unknown>[] }).__apnaTimings ?? [];
    await navigator.clipboard.writeText(transcriptText(items, timings));
    setDone(true);
    setTimeout(() => setDone(false), 2000);
  };
  return (
    <button type="button" onClick={copy} className="h-11 rounded-full border border-dashed border-ink-3 bg-white px-3 text-[13px] text-ink-2">
      {done ? "Copied" : "Copy transcript"}
    </button>
  );
}
