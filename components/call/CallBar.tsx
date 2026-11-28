import { EndCallIcon, MicIcon } from "../Icons";

export type BarState = "listening" | "speaking" | "thinking" | "idle" | "error";

const MAP: Record<BarState, { w: string; orb: string; mic: string; ms: string; c: string }> = {
  listening: { w: "सुन रहा है…", orb: "0 0 0 4px rgba(242,165,22,.40), 0 0 0 9px rgba(242,165,22,.16)", mic: "#F2A516", ms: "#4C2AAE", c: "#FDE2A6" },
  speaking: { w: "बोल रहा है…", orb: "0 0 18px 4px rgba(242,165,22,.65)", mic: "rgba(255,255,255,.18)", ms: "#FFFFFF", c: "rgba(255,255,255,.78)" },
  thinking: { w: "सोच रहा है…", orb: "0 0 0 3px rgba(255,255,255,.18)", mic: "rgba(255,255,255,.18)", ms: "#FFFFFF", c: "rgba(255,255,255,.78)" },
  idle: { w: "माइक दबाइए", orb: "none", mic: "rgba(255,255,255,.18)", ms: "#FFFFFF", c: "rgba(255,255,255,.78)" },
  error: { w: "लिखकर जवाब दीजिए", orb: "0 0 0 3px rgba(242,165,22,.9)", mic: "rgba(255,255,255,.18)", ms: "#FFFFFF", c: "#FDE2A6" },
};

/** The mini call bar: shown in the transcript view and on Fallback while a call is live. */
export function CallBar({
  state,
  captions,
  onCaptions,
  onOpen,
  onEnd,
  micDisabled = true,
}: {
  state: BarState;
  captions: boolean;
  onCaptions: () => void;
  onOpen?: () => void;
  onEnd: () => void;
  micDisabled?: boolean;
}) {
  const v = MAP[state];
  return (
    <div className="flex h-[76px] w-full items-center gap-2.5 rounded-[28px] bg-[linear-gradient(135deg,#7B5AE0_0%,#6C46D6_45%,#4C2AAE_100%)] px-3 py-2.5 text-white shadow-[0_8px_24px_rgba(108,70,214,.30)]">
      <button type="button" onClick={onOpen} disabled={!onOpen} aria-label="कॉल पर लौटें" className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <span
          aria-hidden
          className="flex size-[46px] shrink-0 items-center justify-center gap-1 rounded-full"
          style={{ background: "radial-gradient(circle at 34% 30%, #FFE7B0 0%, #F2A516 34%, #A58BF0 72%, #4C2AAE 100%)", boxShadow: v.orb }}
        >
          {state === "thinking" && (
            <>
              <span className="size-1.5 rounded-full bg-white" />
              <span className="size-1.5 rounded-full bg-white/70" />
              <span className="size-1.5 rounded-full bg-white/40" />
            </>
          )}
        </span>
        <span className="min-w-0 whitespace-nowrap leading-tight">
          <span className="block text-[17px] font-bold">Apna Credit</span>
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
        className={`num h-[30px] w-10 shrink-0 rounded-lg border-[1.5px] border-white/75 text-[12px] font-bold ${captions ? "bg-white/20" : ""}`}
      >
        CC
      </button>
      <button
        type="button"
        disabled={micDisabled}
        aria-label="माइक दबाकर बोलिए"
        title={micDisabled ? "आवाज़ से बात अगले चरण में जुड़ेगी" : undefined}
        className="grid size-12 shrink-0 place-items-center rounded-full disabled:opacity-60"
        style={{ background: v.mic, color: v.ms }}
      >
        <MicIcon className="size-[22px]" strokeWidth={2.2} />
      </button>
      <button type="button" onClick={onEnd} aria-label="कॉल बंद करें" className="grid size-12 shrink-0 place-items-center rounded-full bg-[#DC2626]">
        <EndCallIcon className="size-6" strokeWidth={2.2} />
      </button>
    </div>
  );
}
