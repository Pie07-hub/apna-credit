import type { AffordResult } from "@/lib/finance";

export type Verdict = AffordResult["verdict"];

/** Design v4.1 E: tick, alert or cross in the verdict colour. The same set is used in every verdict pill. */
export const VERDICT_STYLE: Record<Verdict, { ring: string; fill: string; ink: string; step: string }> = {
  safe: { ring: "#15803D", fill: "#E8F5EC", ink: "#15803D", step: "आराम से" },
  tight: { ring: "#F2A516", fill: "#FEF3E2", ink: "#B45309", step: "थोड़ा तंग" },
  risky: { ring: "#DC2626", fill: "#FDECEC", ink: "#B91C1C", step: "मुश्किल" },
};

export function VerdictGlyph({ verdict, size = 14, color, strokeWidth = 3.2 }: { verdict: Verdict; size?: number; color?: string; strokeWidth?: number }) {
  const c = color ?? VERDICT_STYLE[verdict].ink;
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {verdict === "safe" ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : verdict === "tight" ? <><path d="M12 5v9" /><path d="M12 19v.5" /></> : <path d="M7 7l10 10M17 7L7 17" />}
    </svg>
  );
}

/** The round badge: 46px on the afford card, small in pills. */
export function VerdictBadge({ verdict, size = 46 }: { verdict: Verdict; size?: number }) {
  const s = VERDICT_STYLE[verdict];
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full border-2"
      style={{ width: size, height: size, borderColor: s.ring, background: size >= 40 ? s.fill : "#FFFFFF" }}
      data-verdict={verdict}
    >
      <VerdictGlyph verdict={verdict} size={Math.round(size * 0.52)} strokeWidth={size >= 40 ? 3 : 3.2} />
    </span>
  );
}

const STEPS: Verdict[] = ["safe", "tight", "risky"];

/** The 3-step strip: the current step filled and outlined in its colour, the other two grey. */
export function VerdictStrip({ verdict }: { verdict: Verdict }) {
  return (
    <div role="img" aria-label={`तीन में से ${STEPS.indexOf(verdict) + 1}: ${VERDICT_STYLE[verdict].step}`} className="mt-2.5 grid grid-cols-3 gap-1.5">
      {STEPS.map((k) => {
        const on = k === verdict;
        const s = VERDICT_STYLE[k];
        return (
          <span
            key={k}
            data-on={on || undefined}
            className="flex h-[34px] items-center justify-center gap-[5px] rounded-[10px] text-[14px]"
            style={
              on
                ? { border: `2px solid ${s.ring}`, background: s.fill, color: s.ink, fontWeight: 700 }
                : { border: "1px solid #E8E4F4", background: "#FFFFFF", color: "#9A93AE" }
            }
          >
            <VerdictGlyph verdict={k} color={on ? s.ink : "#9A93AE"} strokeWidth={on ? 3.2 : 3} />
            {s.step}
          </span>
        );
      })}
    </div>
  );
}
