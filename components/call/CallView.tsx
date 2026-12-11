"use client";

import { DebugStrip } from "../DebugPanel";
import { useState } from "react";
import { sttProvider } from "@/lib/voice/chain";
import type { SlotKey } from "@/lib/dialogue";
import { CardView, isVisible } from "../cards/CardView";
import { BackIcon, MicIcon, SendIcon } from "../Icons";
import { EnToggle } from "../ui/Brand";
import type { Conversation, TurnState } from "../useConversation";
import { AGENT, AGENT_ROLE, AgentName, STATE_WORD } from "../voice/agent";
import { SphereStill } from "../voice/SphereStill";
import { useChain } from "../voice/status";
import { VoiceSphere, type SphereState } from "../voice/VoiceSphere";
import { CallBar, type BarState } from "./CallBar";
import { CallControls } from "./CallControls";
import { Chips } from "./Chips";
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


/** Sphere state from the call (HANDOFF §5). While typing on Fallback with nothing pending the sphere rests. */
const sphereState = (t: TurnState, fallback = false): SphereState => (t === "idle" ? "idle" : t === "listening" && fallback ? "idle" : t);
const STATUS_COLOR: Record<SphereState, string> = { idle: "#5B5549", listening: "#8A5200", speaking: "#6C46D6", thinking: "#6C46D6" };

const RESULT_CARDS = new Set(["cost", "offer", "afford", "options", "nextSteps", "safety", "note"]);

/** The in-call view (design 4, 5, 6 and 8): one stage at a time, voice first. */
export function CallView(p: CallProps) {
  const { conv } = p;
  const [captions, setCaptions] = useState(true);
  const cards = conv.lastReplies.flatMap((r) => r.reply.cards).filter(isVisible);
  const last = conv.last;
  const turn = conv.turn;
  // Stage mode (Phase 5.1 B): captions 1.4x for projectors.
  const big = conv.stage;

  const controls = (
    <div className="shrink-0 pb-[18px]">
      <DebugStrip />
      {conv.textAssist && turn !== "speaking" && <AssistBar conv={conv} />}
      {turn === "speaking" && <StopSpeaking onClick={conv.bargeIn} />}
      {conv.stage && turn !== "speaking" && conv.inputMode === "voice" && <StageMic conv={conv} />}
      <CallControls muted={conv.muted} onMute={() => conv.setMuted(!conv.muted)} onTranscript={p.onTranscript} onEnd={p.onEnd} />
    </div>
  );

  if (turn !== "thinking" && cards.some((c) => c.type === "readBack")) {
    return (
      <Stage turn={turn}>
        <MiniHeader turn={turn} since={p.since} onStop={conv.bargeIn} />
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {/* The card first: what to check and the buttons stay on screen while Sakshi reads it out. */}
          <div className="pt-3">
            {cards.map((c, i) => (
              <CardView key={i} card={c} subtitles={p.subtitles} actions={actionsFor(p, true)} />
            ))}
          </div>
          <p className={`mx-1.5 mt-4 leading-normal ${big ? "text-[24px]" : "text-[17px]"}`}>
            <BoldQuestion text={last?.display ?? ""} />
            {p.subtitles && last && <span className="mt-1 block text-[14px] text-ink-3">{last.en}</span>}
          </p>
          <p className="mx-2 mt-2.5 text-center text-[14px] text-ink-3">“हाँ” के बाद ही हिसाब होगा। गलती हो तो बोलिए, जैसे “नहीं, 250 रोज़”</p>
        </div>
        {controls}
      </Stage>
    );
  }

  if (turn !== "thinking" && cards.some((c) => RESULT_CARDS.has(c.type))) {
    return (
      <Stage turn={turn}>
        <MiniHeader turn={turn} since={p.since} onStop={conv.bargeIn} />
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4 pt-4">
          {cards.map((c, i) => (
            <CardView key={i} card={c} subtitles={p.subtitles} actions={actionsFor(p, true)} />
          ))}
          {captions && last && (
            <p className={`mx-2.5 text-center leading-snug text-deep ${big ? "text-[24px]" : "text-[17px]"}`}>
              {last.display}
              {p.subtitles && <span className="mt-1 block text-[14px] text-ink-3">{last.en}</span>}
            </p>
          )}
        </div>
        {last && last.chips.length > 0 && (
          <div className="shrink-0 px-4 pb-2 pt-1">
            <Chips reply={last} onPick={(t) => conv.send({ type: "text", text: t })} />
          </div>
        )}
        {controls}
      </Stage>
    );
  }

  if (p.fallback && turn !== "thinking") return <Fallback {...p} captions={captions} onCaptions={() => setCaptions((c) => !c)} />;

  // Listening and Call start (design 4.1, screens 4 and 5): sphere, status, waveform, captions, controls,
  // and the quick replies for the question just asked.
  const st = sphereState(turn);
  return (
    <Stage turn={turn}>
      <header className="flex items-start justify-between px-5 pt-[18px]">
        <div className="leading-tight">
          <AgentName size={18} />
          <div className="text-[14px] text-ink-2">
            {AGENT_ROLE}
            {conv.stage && (
              <span className="ml-2 rounded-md bg-accent px-1.5 py-px text-[12px] font-bold text-deep" aria-label="मंच मोड">
                मंच
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <EnToggle on={p.subtitles} onToggle={p.onSubtitles} />
          <CallTimer since={p.since} className="text-[24px] font-medium" />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto">
        <button
          type="button"
          onClick={turn === "speaking" ? conv.bargeIn : undefined}
          aria-label={turn === "speaking" ? "बोलना रोकें" : `${AGENT}`}
          tabIndex={turn === "speaking" ? 0 : -1}
          className="mt-[clamp(16px,7vh,92px)] rounded-full"
        >
          <VoiceSphere size={170} state={st} background="#ECE4FB" label="" analyser={conv.analyser} />
        </button>
        <div className="mt-6 flex flex-col items-center gap-2">
          <span className="text-[16px] font-semibold" style={{ color: STATUS_COLOR[st] }} role="status">
            {st === "idle" ? (conv.muted ? `${AGENT} · म्यूट है` : AGENT) : `${AGENT} ${STATE_WORD[st]}`}
          </span>
          <Waveform active={turn === "listening" || turn === "speaking"} />
        </div>
        <div className="mx-[22px] mt-4 pb-4 text-center">
          <button
            type="button"
            onClick={() => setCaptions((c) => !c)}
            aria-pressed={captions}
            aria-label="कैप्शन"
            className="hit44 num inline-flex h-[22px] items-center rounded-md border border-[#CFC4F2] px-2 text-[11px] font-bold tracking-wide text-primary"
          >
            CC
          </button>
          {captions && last && turn !== "thinking" && (
            <>
              <p className={`mt-2.5 font-medium leading-normal text-ink ${big ? "text-[28px]" : "text-[20px]"}`}>{last.display}</p>
              {p.subtitles && <p className={`mt-1.5 text-ink-3 ${big ? "text-[20px]" : "text-[14px]"}`}>{last.en}</p>}
            </>
          )}
          {turn === "listening" && conv.interim && (
            <p className={`mt-3 leading-snug text-primary-2 ${big ? "text-[25px]" : "text-[18px]"}`} aria-live="polite" data-testid="interim">
              {conv.interim}
            </p>
          )}
          {turn !== "thinking" && last && (
            <div className="mt-3.5">
              <Chips reply={last} onPick={(t) => conv.send({ type: "text", text: t })} />
            </div>
          )}
        </div>
      </div>
      {controls}
    </Stage>
  );
}

/**
 * Phase 4.2 C3: after two voice failures in a row, a text box joins the mic as an extra option. The mic stays
 * primary: it reopens by itself after every reply, and its button here retries at once.
 */
function AssistBar({ conv }: { conv: Conversation }) {
  const [text, setText] = useState("");
  return (
    <form
      className="mx-4 mb-2 flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t) return;
        conv.send({ type: "text", text: t });
        setText("");
      }}
    >
      <button type="button" onClick={conv.tapMic} aria-label="बोलकर जवाब दीजिए" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-deep">
        <MicIcon className="size-5" strokeWidth={2.2} />
      </button>
      <label htmlFor="assist-text" className="sr-only">
        चाहें तो यहाँ लिखिए
      </label>
      <input
        id="assist-text"
        name="assist-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="चाहें तो यहाँ लिखिए…"
        autoComplete="off"
        enterKeyHint="send"
        className="h-12 min-w-0 flex-1 rounded-[14px] border-[1.5px] border-[#D9CFBE] bg-white px-3.5 text-[17px] outline-none focus-visible:border-primary"
      />
      <button type="submit" aria-label="भेजिए" disabled={!text.trim()} className="grid size-12 place-items-center rounded-[14px] bg-primary text-accent disabled:opacity-50">
        <SendIcon className="size-5" strokeWidth={2.4} />
      </button>
    </form>
  );
}

/**
 * Stage mode (Phase 5.1 B): tap to talk. One tap opens the mic; the turn ends on the silence wait or a
 * second tap. While she is still thinking, a tap adds to the same turn.
 */
function StageMic({ conv }: { conv: Conversation }) {
  const listening = conv.turn === "listening";
  return (
    <div className="mb-3 flex justify-center">
      <button
        type="button"
        onClick={conv.tapMic}
        aria-pressed={listening}
        className={`flex h-16 items-center gap-3 rounded-full px-7 text-[19px] font-bold shadow-[0_8px_24px_rgba(46,10,86,.18)] ${
          listening ? "bg-accent text-deep" : "bg-primary text-white"
        }`}
      >
        <MicIcon className="size-6" strokeWidth={2.2} />
        {listening ? "बोल दिया? दबाइए" : "बोलने के लिए दबाइए"}
      </button>
    </div>
  );
}

/** Tap to stop her; with BARGE_IN on, talking over her works too (best with headphones). */
function StopSpeaking({ onClick }: { onClick: () => void }) {
  return (
    <div className="mb-2 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        className="h-11 rounded-full border-[1.5px] border-[#CFC4F2] bg-white px-4 text-[15px] font-semibold text-primary"
      >
        बोलना रोकें
      </button>
    </div>
  );
}

function Stage({ children, turn }: { children: React.ReactNode; turn: TurnState }) {
  return (
    <div className="bg-callview flex min-h-0 flex-1 flex-col" data-turn={turn}>
      {children}
    </div>
  );
}

function MiniHeader({ turn, since, onStop }: { turn: TurnState; since: number; onStop: () => void }) {
  const st = sphereState(turn);
  return (
    <header className="flex items-center gap-3 px-5 pt-4">
      {/* Tapping the sphere interrupts her on every screen (A2.7). */}
      <button
        type="button"
        onClick={turn === "speaking" ? onStop : undefined}
        aria-label={turn === "speaking" ? "बोलना रोकें" : AGENT}
        tabIndex={turn === "speaking" ? 0 : -1}
        className="grid size-12 shrink-0 place-items-center rounded-full"
      >
        <SphereStill size={48} state={st} background="#E6DDFB" />
      </button>
      <div className="flex-1 leading-tight">
        <AgentName size={17} />
        <div className="text-[14px]" style={{ color: STATUS_COLOR[st] }} role="status">
          {st === "idle" ? AGENT_ROLE : STATE_WORD[st]}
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
  const canTalk = sttProvider(useChain()) !== "text";
  const last = conv.last;
  const [text, setText] = useState("");
  const slot: SlotKey | undefined = last?.keypadFor ?? last?.expects;
  const showPad = keypadSlot(slot);
  const send = (t: string) => conv.send({ type: "text", text: t });
  return (
    <div className="bg-sheet flex min-h-0 flex-1 flex-col" data-turn={conv.turn} data-fallback>
      <header className="flex items-center gap-2.5 border-b border-line-2 bg-[rgba(251,250,254,.85)] px-4 pb-2.5 pt-3.5">
        <button type="button" onClick={p.onHome} aria-label="होम पर जाएँ" className="grid size-10 place-items-center text-deep">
          <BackIcon className="size-[22px]" strokeWidth={2.2} />
        </button>
        <SphereStill size={40} state="idle" background="#FBFAFE" />
        <span className="flex-1">
          <AgentName size={18} tone="tint" />
        </span>
        <span className="inline-flex h-[30px] items-center gap-1.5 rounded-full border border-[#F3D9A8] bg-tight-bg px-2.5 text-[12px] text-accent-ink">
          <span aria-hidden className="size-[7px] rounded-full bg-accent" />
          {conv.textReason === "denied" ? "माइक की अनुमति नहीं मिली" : VOICE_REASON}
        </span>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <main className="flex flex-col gap-2.5 px-4 pt-3.5">
          {last && (
            <div className="max-w-[330px]">
              <div className="mb-1 ml-1 flex items-center gap-1.5 text-[12px] font-semibold text-primary">
                <SphereStill size={22} state="idle" background="#FFFFFF" />
                {AGENT}
              </div>
              <div className="rounded-[18px_18px_18px_6px] border border-warm-line bg-white px-3.5 py-2.5 text-[17px] leading-snug">
                {p.captions ? <b>{last.display}</b> : <b>…</b>} <span className="text-ink-2">लिखिए, या नीचे दबाइए।</span>
                {p.subtitles && p.captions && <span className="mt-1 block text-[14px] text-ink-3">{last.en}</span>}
              </div>
            </div>
          )}
          <Chips reply={last} onPick={send} align="start" />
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
              name="fb-text"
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
          <CallBar
            state={barState(conv.turn)}
            captions={p.captions}
            onCaptions={p.onCaptions}
            onOpen={p.onTranscript}
            onEnd={p.onEnd}
            onMic={canTalk ? conv.tapMic : undefined}
            analyser={conv.analyser}
          />
        </div>
      </div>
      {showPad && slot && (
        <KeypadSheet key={`${conv.batch}-${slot}`} slot={slot} onValue={(s, v) => conv.send({ type: "keypad", slot: s, value: v })} onText={send} />
      )}
    </div>
  );
}

/** Only when this browser cannot listen at all (no speech-to-text): the one case typing is the main input. */
const VOICE_REASON = "यहाँ बोलकर जवाब नहीं दे सकते";
