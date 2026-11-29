"use client";

/**
 * Apna Credit · VoiceSphere (liquid glass, final look). From docs/design/voice-sphere/src/VoiceSphere.tsx.
 * WebGL with no dependencies; falls back to a static CSS sphere when WebGL is unavailable.
 *
 * <VoiceSphere state="listening" size={170} analyser={micAnalyser} />
 *
 * Level source (HANDOFF §5), wired in components/useConversation.ts with lib/voice-sphere/audio.ts:
 * the mic analyser while listening, the ElevenLabs playback analyser while speaking. Browser
 * speechSynthesis exposes no audio, so analyser is empty there and the built-in speech rhythm runs.
 */

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { VoiceSphereEngine, type VoiceSphereState } from "@/lib/voice-sphere/engine";
import { SphereStill } from "./SphereStill";

export type { VoiceSphereState };
/** Older name kept so existing imports keep working. */
export type SphereState = VoiceSphereState;

/** Default accessible names. The visible state word sits next to the sphere, not here. */
const LABELS: Record<VoiceSphereState, string> = {
  idle: "साक्षी",
  listening: "साक्षी सुन रही है…",
  speaking: "साक्षी बोल रही है…",
  thinking: "साक्षी सोच रही है…",
};

/** Browsers cap WebGL contexts (about 16). The app keeps at most this many spheres live at once. */
export const MAX_LIVE_SPHERES = 3;
let live = 0;

export interface VoiceSphereProps {
  state?: VoiceSphereState;
  /** Full component size in CSS px. The sphere is 74% of it; the rest is its glow. */
  size?: number;
  /** Mic analyser while listening, TTS analyser while speaking. Omit for the automatic level. */
  analyser?: AnalyserNode | null;
  /** Manual voice level 0..1. Overrides the analyser. null = automatic. */
  level?: number | null;
  /** Page colour directly behind the sphere. Tints the glass rim. */
  background?: string;
  /** Accessible name. Pass '' when a visible label next to it already says the state. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

type Mode = "live" | "css" | "still";

export function VoiceSphere({
  state = "idle",
  size = 150,
  analyser = null,
  level = null,
  background = "#EEE9FB",
  label,
  className,
  style,
}: VoiceSphereProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<VoiceSphereEngine | null>(null);
  const [mode, setMode] = useState<Mode>("live");

  // Create once per mount. Prop changes below are pushed into the running engine; state changes never remount.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (live >= MAX_LIVE_SPHERES) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the budget is only known after mount
      setMode("still");
      return;
    }
    const engine = new VoiceSphereEngine(canvas, { state, background });
    if (!engine.supported) {
      setMode("css");
      return;
    }
    live++;
    engine.setAnalyser(analyser);
    engine.setLevel(level);
    engineRef.current = engine;
    return () => {
      live--;
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => engineRef.current?.setState(state), [state]);
  useEffect(() => engineRef.current?.setAnalyser(analyser), [analyser]);
  useEffect(() => engineRef.current?.setLevel(level), [level]);
  useEffect(() => engineRef.current?.setBackground(background), [background]);

  const name = label ?? LABELS[state];
  const a11y = name ? { role: "img" as const, "aria-label": name } : { "aria-hidden": true as const };

  return (
    <div className={className} style={{ width: size, height: size, position: "relative", flex: "none", ...style }} data-state={state} data-mode={mode} {...a11y}>
      {mode === "css" ? (
        <CssSphere size={size} state={state} />
      ) : mode === "still" ? (
        <SphereStill size={size} state={state} background={background} />
      ) : (
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
      )}
    </div>
  );
}

/** Static fallback for devices without WebGL. Colours only, no motion. */
function CssSphere({ size, state }: { size: number; state: VoiceSphereState }) {
  const d = size * 0.74;
  const glow =
    state === "listening"
      ? "0 0 0 3px rgba(247,197,90,0.55), 0 0 28px rgba(247,197,90,0.45)"
      : state === "speaking"
        ? "0 0 0 4px rgba(142,107,232,0.25), 0 0 28px rgba(108,70,214,0.45)"
        : "0 0 24px rgba(108,70,214,0.30)";
  return (
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
      <div
        style={{
          width: d,
          height: d,
          borderRadius: "50%",
          background: "radial-gradient(circle at 32% 28%, #C9B8F8 0%, #8E6BE8 26%, #6C46D6 52%, #4C2AAE 78%, #2E0A56 100%)",
          boxShadow: glow,
        }}
      />
    </div>
  );
}

export default VoiceSphere;
