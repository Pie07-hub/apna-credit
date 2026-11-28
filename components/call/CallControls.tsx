import { EndCallIcon, MuteIcon, TranscriptIcon } from "../Icons";

/** In-call controls: बातचीत (transcript, call stays live), end call, mute. */
export function CallControls({
  muted,
  onTranscript,
  onEnd,
  onMute,
}: {
  muted: boolean;
  onTranscript: () => void;
  onEnd: () => void;
  onMute: () => void;
}) {
  return (
    <div className="flex items-start justify-center gap-[34px] pt-1.5 text-ink-2" role="toolbar" aria-label="कॉल कंट्रोल">
      <div className="flex flex-col items-center gap-1.5 pt-3">
        <button
          type="button"
          onClick={onTranscript}
          aria-label="लिखी बातचीत देखें"
          className="shadow-hair grid size-[62px] place-items-center rounded-full border border-line bg-white text-deep"
        >
          <TranscriptIcon className="size-6" />
        </button>
        <span className="text-[15px]">बातचीत</span>
      </div>
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={onEnd}
          aria-label="कॉल बंद करें"
          className="grid size-[86px] place-items-center rounded-full bg-end text-white shadow-[0_8px_24px_rgba(220,59,47,.30)] active:scale-95"
        >
          <EndCallIcon className="size-[34px]" strokeWidth={2.1} />
        </button>
        <span className="text-[15px] font-semibold text-ink">कॉल बंद</span>
      </div>
      <div className="flex flex-col items-center gap-1.5 pt-3">
        <button
          type="button"
          onClick={onMute}
          aria-pressed={muted}
          aria-label="म्यूट"
          className={`grid size-[62px] place-items-center rounded-full border ${
            muted ? "border-primary bg-primary text-white" : "border-line bg-white text-deep"
          }`}
        >
          <MuteIcon className="size-6" strokeWidth={1.9} />
        </button>
        <span className="text-[15px]">{muted ? "म्यूट है" : "म्यूट"}</span>
      </div>
    </div>
  );
}
