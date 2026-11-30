import { EndCallIcon, MicIcon } from "../Icons";
import { AgentName, STATE_WORD } from "../voice/agent";
import { VoiceSphere } from "../voice/VoiceSphere";
import type { VoiceSphereState } from "@/lib/voice-sphere/engine";

/** error: voice is not available, so the user answers by typing on the Fallback screen. */
export type BarState = VoiceSphereState | "error";

const MAP: Record<BarState, { w: string; sphere: VoiceSphereState; mic: string; ms: string; c: string }> = {
  listening: { w: STATE_WORD.listening, sphere: "listening", mic: "#F2A516", ms: "#2E0A56", c: "#8A5200" },
  speaking: { w: STATE_WORD.speaking, sphere: "speaking", mic: "#6C46D6", ms: "#FFFFFF", c: "#6C46D6" },
  thinking: { w: STATE_WORD.thinking, sphere: "thinking", mic: "#6C46D6", ms: "#FFFFFF", c: "#6C46D6" },
  idle: { w: STATE_WORD.idle, sphere: "idle", mic: "#6C46D6", ms: "#FFFFFF", c: "#5B5549" },
  error: { w: "लिखकर जवाब दीजिए", sphere: "idle", mic: "#6C46D6", ms: "#FFFFFF", c: "#B45309" },
};

/** The call bar (design v4.1 C): a white card with the live 48px sphere, Sakshi, CC, mic and end. */
export function CallBar({
  state,
  captions,
  onCaptions,
  onOpen,
  onEnd,
  onMic,
  micDisabled = !onMic,
  analyser = null,
}: {
  state: BarState;
  captions: boolean;
  onCaptions: () => void;
  onOpen?: () => void;
  onEnd: () => void;
  /** Tap to talk: listen, finish the turn, or stop Sakshi and listen. */
  onMic?: () => void;
  micDisabled?: boolean;
  /** Mic level while listening, TTS level while speaking. */
  analyser?: AnalyserNode | null;
}) {
  const v = MAP[state];
  return (
    <div className="flex h-[76px] w-full items-center gap-2 rounded-[28px] border border-line bg-white px-3 py-2 text-deep shadow-[0_10px_28px_rgba(46,10,86,.14)]">
      <button type="button" onClick={onOpen} disabled={!onOpen} aria-label="कॉल पर लौटें" className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <VoiceSphere size={48} state={v.sphere} background="#FFFFFF" label="" analyser={analyser} />
        <span className="min-w-0 whitespace-nowrap leading-tight">
          <AgentName size={17} tone="tint" />
          <span className="block text-[14px]" style={{ color: v.c }} role="status">
            {v.w}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onCaptions}
        aria-pressed={captions}
        aria-label="कैप्शन"
        className={`hit44 num h-[30px] w-10 shrink-0 rounded-lg border-[1.5px] border-[#CFC4F2] text-[12px] font-bold text-primary ${captions ? "bg-tint" : "bg-white"}`}
      >
        CC
      </button>
      <button
        type="button"
        onClick={onMic}
        disabled={micDisabled}
        aria-label={state === "listening" ? "बोलना पूरा हुआ" : state === "speaking" ? "बोलना रोकें और बोलिए" : "माइक दबाकर बोलिए"}
        aria-pressed={state === "listening"}
        title={micDisabled ? "इस ब्राउज़र में आवाज़ से जवाब नहीं हो सकता" : undefined}
        className="grid size-[46px] shrink-0 place-items-center rounded-full disabled:opacity-60"
        style={{ background: v.mic, color: v.ms }}
      >
        <MicIcon className="size-[22px]" strokeWidth={2.2} />
      </button>
      <button type="button" onClick={onEnd} aria-label="कॉल बंद करें" className="grid size-[46px] shrink-0 place-items-center rounded-full bg-[#DC2626] text-white">
        <EndCallIcon className="size-6" strokeWidth={2.2} />
      </button>
    </div>
  );
}
