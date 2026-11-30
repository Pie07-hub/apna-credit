// Voice barge-in (Phase 4.1 A2.7): a light voice-activity detector on the open mic while Sakshi speaks.
// Pure functions, so the threshold logic is tested without a browser. Echo cancellation stays on in
// getUserMedia; with headphones the mic hears only the user.

export const VAD = {
  /** User speech must stay above the threshold this long before Sakshi stops. */
  minSpeechMs: 250,
  /** Ignore the start of each sentence: the speaker's own onset can leak into the mic. */
  ignoreMs: 400,
  /** Lowest threshold (RMS of float samples) and how far above the noise floor speech must be. */
  floor: 0.02,
  ratio: 3,
};

/** Highest level the noise estimate learns from, so speech is never mistaken for the room. */
const NOISE_CAP = 0.05;

export interface VadState {
  /** Time above the threshold, decaying when below. */
  aboveMs: number;
  /** Running estimate of the background level. */
  noise: number;
}

export function vadInit(): VadState {
  return { aboveMs: 0, noise: VAD.floor / VAD.ratio };
}

export function vadThreshold(s: VadState): number {
  return Math.max(VAD.floor, s.noise * VAD.ratio);
}

/** One frame: the mic level, the frame length and how long the current sentence has been playing. */
export function vadStep(s: VadState, rms: number, dtMs: number, sinceSentenceMs: number): { state: VadState; fire: boolean } {
  const th = vadThreshold(s);
  const quiet = rms <= th;
  // Learn the room level fast in each sentence's ignore window, then slowly (barely while speech is on).
  const alpha = sinceSentenceMs < VAD.ignoreMs ? 0.2 : quiet ? 0.05 : 0.005;
  // A room is quiet next to a voice: one frame can teach the noise level at most NOISE_CAP.
  const noise = s.noise * (1 - alpha) + Math.min(rms, NOISE_CAP) * alpha;
  if (sinceSentenceMs < VAD.ignoreMs) return { state: { aboveMs: 0, noise }, fire: false };
  const aboveMs = quiet ? Math.max(0, s.aboveMs - dtMs) : s.aboveMs + dtMs;
  return { state: { aboveMs, noise }, fire: aboveMs >= VAD.minSpeechMs };
}

/** RMS of a block of float samples. */
export function rmsOf(buf: Float32Array): number {
  let sum = 0;
  for (const v of buf) sum += v * v;
  return Math.sqrt(sum / (buf.length || 1));
}

// ---------- turn transitions ----------

export type Turn = "idle" | "thinking" | "speaking" | "listening";
export type TurnEvent = "reply" | "audioStart" | "audioEnd" | "bargeIn" | "heard" | "mute" | "unmute" | "end";

/**
 * What the call does next. Barge-in (voice or a tap) goes from speaking straight to listening, so the
 * user's words are read against the question that was pending.
 */
export function nextTurn(t: Turn, e: TurnEvent, opts: { handsFree: boolean; muted: boolean }): Turn {
  switch (e) {
    case "reply":
      return "thinking";
    case "audioStart":
      return "speaking";
    case "audioEnd":
      return opts.handsFree && !opts.muted ? "listening" : "idle";
    case "bargeIn":
      return t === "speaking" || t === "thinking" ? (opts.muted ? "idle" : "listening") : t;
    case "heard":
      return "thinking";
    case "mute":
      return t === "listening" ? "idle" : t;
    case "unmute":
      return t === "idle" && opts.handsFree ? "listening" : t;
    case "end":
      return "idle";
  }
}
