/** The ₹ tile and wordmark from the design header. */
export function LogoTile({ size = 32 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="num grid shrink-0 place-items-center font-bold text-accent"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.31,
        fontSize: size * 0.53,
        background: "linear-gradient(160deg, #7B5AE0 0%, #6C46D6 42%, #2E0A56 100%)",
      }}
    >
      ₹
    </span>
  );
}

export function Brand({ size = 32 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoTile size={size} />
      <span className="whitespace-nowrap text-[19px] font-bold text-primary">Apna Credit</span>
    </span>
  );
}

/** The English subtitles toggle (Phase 5.3 I-7: labelled for what it does). Replies stay in Hindi. */
export function EnToggle({ on, onToggle, size = "sm" }: { on: boolean; onToggle: () => void; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label="English subtitles"
      className={`hit44 num whitespace-nowrap rounded-[10px] border-[1.5px] border-primary px-2.5 text-[12px] font-bold ${size === "md" ? "h-[34px]" : "h-8"} ${
        on ? "bg-primary text-white" : "bg-transparent text-primary"
      }`}
    >
      {on ? "English subtitles ✓" : "English subtitles"}
    </button>
  );
}
