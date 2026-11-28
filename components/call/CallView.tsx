"use client";

import { useState } from "react";
import type { Reply, SlotKey } from "@/lib/dialogue";
import { CardView, isVisible } from "../cards/CardView";
import { BackIcon, SendIcon } from "../Icons";
import { EnToggle } from "../ui/Brand";
import type { Conversation, TurnState } from "../useConversation";
import { VoiceSphere, type SphereState } from "../voice/VoiceSphere";
import { CallBar, type BarState } from "./CallBar";
import { CallControls } from "./CallControls";
import { CallTimer } from "./CallTimer";
import { KeypadSheet, keypadSlot } from "./KeypadSheet";
import { Waveform } from "./Waveform";

export interface CallProps {
  conv: Conversation;
  since: number;
  subtitles: boolean;
  onSubtitles: () => void;
  /** Voice input failed or is not available: typing shows on the Fallback screen. */
  fallback: boolean;
  onTranscript: () => void;
  onEnd: () => void;
  onHome: () => void;
}

const STATUS: Record<TurnState, string> = {
  idle: "अपना क्रेडिट तैयार है",
  thinking: "अपना क्रेडिट सोच रहा है…",
  speaking: "अपना क्रेडिट बोल रहा है…",
  listening: "अपना क्रेडिट सुन रहा है…",
};
const SHORT: Record<TurnState, string> = { idle: "तैयार", thinking: "सोच रहा है…", speaking: "बोल रहा है…", listening: "सुन रहा है…" };

const sphereState = (t: TurnState): SphereState => (t === "idle" ? "idle" : t);

const RESULT_CARDS = new Set(["cost", "offer", "afford", "options", "nextSteps", "safety", "note"]);

/** The in-call view (design 4, 5, 6 and 8): one stage at a time, voice first. */
export function CallView(p: CallProps) {
  const { conv } = p;
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const cards = conv.lastReplies.flatMap((r) => r.reply.cards).filter(isVisible);
  const last = conv.last;
  const turn = conv.turn;

  const controls = (
    <div className="shrink-0 pb-[18px]">
      <CallControls muted={muted} onMute={() => setMuted((m) => !m)} onTranscript={p.onTranscript} onEnd={p.onEnd} />
    </div>
  );

  if (turn !== "thinking" && cards.some((c) => c.type === "readBack")) {
    return (
      <Stage>
        <MiniHeader turn={turn} since={p.since} />
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <p className="mx-1.5 mt-5 text-[20px] leading-normal">
            <BoldQuestion text={last?.display ?? ""} />
            {p.subtitles && last && <span className="mt-1 block text-[14px] text-ink-3">{last.en}</span>}
          </p>
          <div className="mt-4">
            {cards.map((c, i) => (
              <CardView key={i} card={c} subtitles={p.subtitles} actions={actionsFor(p, true)} />
            ))}
          </div>
          <p className="mx-2 mt-2.5 text-center text-[14px] text-ink-3">“हाँ” के बाद ही हिसाब होगा। गलती हो तो बोलिए, जैसे “नहीं, 250 रोज़”</p>
        </div>
        {controls}
      </Stage>
    );
  }

  if (turn !== "thinking" && cards.some((c) => RESULT_CARDS.has(c.type))) {
    return (
      <Stage>
        <MiniHeader turn={turn} since={p.since} />
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4 pt-4">
          {cards.map((c, i) => (
            <CardView key={i} card={c} subtitles={p.subtitles} actions={actionsFor(p, true)} />
          ))}
          {captions && last && (
            <p className="mx-2.5 text-center text-[17px] leading-snug text-deep">
              {last.display}
              {p.subtitles && <span className="mt-1 block text-[14px] text-ink-3">{last.en}</span>}
            </p>
          )}
          <Pills reply={last} onPick={(t) => conv.send({ type: "text", text: t })} />
        </div>
        {controls}
      </Stage>
    );
  }

  if (p.fallback && turn !== "thinking") return <Fallback {...p} captions={captions} onCaptions={() => setCaptions((c) => !c)} />;

  // Listening (design 4): sphere, status, waveform, captions, controls. Nothing else.
  return (
    <Stage>
      <header className="flex items-start justify-between px-5 pt-[18px]">
        <div className="leading-tight">
          <div className="text-[18px] font-bold text-deep">अपना क्रेडिट</div>
          <div className="text-[14px] text-ink-2">आपका लोन साथी</div>
        </div>
        <div className="flex items-center gap-2.5">
          <EnToggle on={p.subtitles} onToggle={p.onSubtitles} />
          <CallTimer since={p.since} className="text-[24px] font-medium" />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto">
        <div className="mt-[clamp(16px,6vh,72px)]">
          <VoiceSphere size={240} state={sphereState(turn)} decorative={false} />
        </div>
        <div className="mt-6 flex flex-col items-center gap-2">
          <span className="text-[15px] text-ink-2" role="status">
            {STATUS[turn]}
          </span>
          <Waveform active={turn === "listening" || turn === "speaking"} />
        </div>
        <div className="mx-[22px] mt-4 pb-4 text-center">
          <button
            type="button"
            onClick={() => setCaptions((c) => !c)}
            aria-pressed={captions}
            aria-label="कैप्शन"
            className="num inline-flex h-[22px] items-center rounded-md border border-[#CFC4F2] px-2 text-[11px] font-bold tracking-wide text-primary"
          >
            CC
          </button>
          {captions && last && turn !== "thinking" && (
            <>
              <p className="mt-2.5 text-[20px] font-medium leading-normal text-ink">{last.display}</p>
              {p.subtitles && <p className="mt-1.5 text-[14px] text-ink-3">{last.en}</p>}
            </>
          )}
        </div>
      </div>
      {controls}
    </Stage>
  );
}

function Stage({ children }: { children: React.ReactNode }) {
  return <div className="bg-callview flex min-h-0 flex-1 flex-col">{children}</div>;
}

function MiniHeader({ turn, since }: { turn: TurnState; since: number }) {
  return (
    <header className="flex items-center gap-3 px-5 pt-4">
      <VoiceSphere size={48} state={sphereState(turn)} />
      <div className="flex-1 leading-tight">
        <div className="text-[17px] font-bold text-deep">अपना क्रेडिट</div>
        <div className="text-[14px] text-primary" role="status">
          {SHORT[turn]}
        </div>
      </div>
      <CallTimer since={since} className="text-[20px]" />
    </header>
  );
}

/** "तो: ... सही है?" with the question in violet bold, as in the design. */
function BoldQuestion({ text }: { text: string }) {
  const q = "सही है?";
  if (!text.endsWith(q)) return <>{text}</>;
  return (
    <>
      {text.slice(0, -q.length)}
      <b className="text-primary">{q}</b>
    </>
  );
}

export function Pills({ reply, onPick, align = "center" }: { reply?: Reply; onPick: (t: string) => void; align?: "center" | "start" }) {
  if (!reply?.chips.length) return null;
  return (
    <div className={`flex flex-wrap gap-2 ${align === "center" ? "justify-center" : ""}`} role="group" aria-label="जल्दी जवाब">
      {reply.chips.map((c, i) => (
        <button
          key={c}
          type="button"
          onClick={() => onPick(c)}
          className={`h-11 rounded-full bg-white px-4 text-[15px] ${i === 0 ? "border-[1.5px] border-primary font-semibold text-primary" : "border border-line text-ink"}`}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

function actionsFor(p: CallProps, active: boolean) {
  return {
    active,
    onYes: () => p.conv.send({ type: "yes" }),
    onChange: () => p.conv.send({ type: "text", text: "बदलो" }),
    shareText: p.conv.lastReplies.map((r) => r.reply.display).join("\n"),
  };
}

const barState = (t: TurnState): BarState => (t === "thinking" ? "thinking" : t === "speaking" ? "speaking" : "error");

/** Fallback (design 8): voice is not available, so the user types, taps a reply or uses the keypad. */
function Fallback(p: CallProps & { captions: boolean; onCaptions: () => void }) {
  const { conv } = p;
  const last = conv.last;
  const [text, setText] = useState("");
  const slot: SlotKey | undefined = last?.keypadFor ?? last?.expects;
  const showPad = keypadSlot(slot);
  const send = (t: string) => conv.send({ type: "text", text: t });
  return (
    <div className="bg-sheet flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2.5 border-b border-line-2 bg-[rgba(251,250,254,.85)] px-4 pb-2.5 pt-3.5">
        <button type="button" onClick={p.onHome} aria-label="होम पर जाएँ" className="grid size-10 place-items-center text-deep">
          <BackIcon className="size-[22px]" strokeWidth={2.2} />
        </button>
        <VoiceSphere size={28} state="idle" />
        <span className="flex-1 text-[19px] font-bold text-primary">अपना क्रेडिट</span>
        <span className="inline-flex h-[30px] items-center gap-1.5 rounded-full border border-[#F3D9A8] bg-tight-bg px-2.5 text-[12px] text-accent-ink">
          <span aria-hidden className="size-[7px] rounded-full bg-accent" />
          {VOICE_REASON}
        </span>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <main className="flex flex-col gap-2.5 px-4 pt-3.5">
          {last && (
            <div className="max-w-[330px]">
              <div className="mb-1 ml-1 flex items-center gap-1.5 text-[12px] font-semibold text-primary">
                <span aria-hidden className="size-2.5 rounded-full" style={{ background: "radial-gradient(circle at 35% 30%, #FFE7B0, #F2A516 40%, #6C46D6)" }} />
                Apna Credit
              </div>
              <div className="rounded-[18px_18px_18px_6px] border border-warm-line bg-white px-3.5 py-2.5 text-[17px] leading-snug">
                {p.captions ? <b>{last.display}</b> : <b>…</b>} <span className="text-ink-2">लिखिए, या नीचे दबाइए।</span>
                {p.subtitles && p.captions && <span className="mt-1 block text-[14px] text-ink-3">{last.en}</span>}
              </div>
            </div>
          )}
          {last && last.chips.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {last.chips.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => send(c)}
                  className={`h-[42px] rounded-full bg-white px-3.5 text-[16px] ${i === 0 ? "border-[1.5px] border-primary font-semibold text-primary" : "border border-warm-line"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text.trim();
              if (!t) return;
              send(t);
              setText("");
            }}
          >
            <label htmlFor="fb-text" className="sr-only">
              यहाँ लिखिए
            </label>
            <input
              id="fb-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="यहाँ लिखिए…"
              autoComplete="off"
              enterKeyHint="send"
              className="h-12 min-w-0 flex-1 rounded-[14px] border-[1.5px] border-[#D9CFBE] bg-white px-3.5 text-[17px] outline-none focus-visible:border-primary focus-visible:outline-none"
            />
            <button type="submit" aria-label="भेजिए" disabled={!text.trim()} className="grid size-12 place-items-center rounded-[14px] bg-primary text-accent disabled:opacity-50">
              <SendIcon className="size-5" strokeWidth={2.4} />
            </button>
          </form>
        </main>
        <div className="px-4 py-3">
          <CallBar state={barState(conv.turn)} captions={p.captions} onCaptions={p.onCaptions} onOpen={p.onTranscript} onEnd={p.onEnd} />
        </div>
      </div>
      {showPad && slot && (
        <KeypadSheet key={`${conv.batch}-${slot}`} slot={slot} onValue={(s, v) => conv.send({ type: "keypad", slot: s, value: v })} onText={send} />
      )}
    </div>
  );
}

const VOICE_REASON = "आवाज़ इनपुट अभी नहीं";
