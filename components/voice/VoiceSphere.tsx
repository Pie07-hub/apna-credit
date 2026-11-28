import "./VoiceSphere.css";

export type SphereState = "idle" | "listening" | "speaking" | "thinking";

const LABEL: Record<SphereState, string> = {
  idle: "तैयार",
  listening: "सुन रहा है",
  speaking: "बोल रहा है",
  thinking: "सोच रहा है",
};

/**
 * The voice visual. Pure CSS, no library; motion only when the user has not asked for reduced motion.
 * Every screen uses this one component, so its look can be swapped in one place.
 */
export function VoiceSphere({ size, state = "idle", decorative = true }: { size: number; state?: SphereState; decorative?: boolean }) {
  const border = size > 80 ? 1.5 : 1;
  const sphere = size * 0.58;
  return (
    <span
      className="vs-root"
      data-state={state}
      style={{ width: size, height: size }}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `अपना क्रेडिट ${LABEL[state]}`}
    >
      <span className="vs-ring vs-ring1" style={{ borderWidth: border }} />
      <span className="vs-ring vs-ring2" style={{ borderWidth: border }} />
      <span className="vs-ring vs-ring3" style={{ borderWidth: border }} />
      {state === "listening" && (
        <>
          <span className="vs-ripple" />
          <span className="vs-ripple vs-ripple2" />
        </>
      )}
      <span className="vs-sphere">
        <span className="vs-gloss" />
        <span className="vs-mark" style={{ fontSize: sphere * 0.42 }}>
          ₹
        </span>
      </span>
    </span>
  );
}
