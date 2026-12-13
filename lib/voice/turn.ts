// Turn timing (Phase 5.1 A2, A3). Pure, so the waits and choices are tested without a browser.

import type { AnswerType } from "../dialogue/answer-types";
import { FILLERS, type Filler } from "./voice-cache";

/** Silence that ends a turn, by the answer the question expects. No question pending: 1200 ms. */
export function silenceMsFor(t: AnswerType | undefined): number {
  switch (t) {
    case "yes_no":
      return 700;
    case "amount":
    case "count":
    case "frequency":
    case "period_only":
    case "multi_select":
      return 900;
    case "amount_with_period":
      return 1100;
    default:
      return 1200;
  }
}

/** A filler plays only if the reply's first audio is not ready this long after the turn ends. */
export const FILLER_AFTER_MS = 700;

export interface FillerContext {
  /** The last filler played, so the same one never comes twice running. */
  last?: Filler;
  /** The LLM helper is reading this turn: "जी, एक सेकंड।" is allowed. */
  understanding: boolean;
  /** The call's greeting, or a button tap such as the read-back's हाँ: never a filler. */
  greetingOrTap: boolean;
  /** The reply's audio has started (or is ready to): never a filler. */
  replyStarted: boolean;
}

export function pickFiller(c: FillerContext): Filler | null {
  if (c.greetingOrTap || c.replyStarted) return null;
  const pool = FILLERS.filter((f) => f !== c.last && (c.understanding || f !== "जी, एक सेकंड।"));
  if (c.understanding && c.last !== "जी, एक सेकंड।") return "जी, एक सेकंड।";
  return pool[0] ?? null;
}

/** Late merge (A2): the first part of a turn and what the user added before Sakshi's reply started. */
export function mergeTurnText(first: string, second: string): string {
  const a = first.replace(/[.…।]+\s*$/u, "").trim();
  const b = second.replace(/^\s*[.…]+/u, "").trim();
  return `${a} ${b}`.replace(/\s+/g, " ").trim();
}

/** The user spoke again: merge only while the reply's audio has not started. */
export function canLateMerge(s: { replyAudioStarted: boolean; live: boolean }): boolean {
  return s.live && !s.replyAudioStarted;
}

export function median(xs: number[]): number | undefined {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return undefined;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

/**
 * After Sakshi speaks: open the mic by itself? Yes, in stage mode too (Phase 5.3 0), unless the hidden
 * tap-to-talk fallback (?ptt=1) is on for a very loud hall. Never when muted.
 */
export function autoListen(s: { handsFree: boolean; muted: boolean; stage: boolean; ptt?: boolean }): boolean {
  return s.handsFree && !s.muted && !(s.stage && s.ptt === true);
}

/** In stage mode the mic opens this long after her audio ends, so the hall speaker's tail is not heard. */
export const STAGE_LISTEN_DELAY_MS = 300;
/** Finale fix: the mic opens only this long after her last audio ends, in every mode. */
export const MIC_REOPEN_MS = 400;
export function listenDelayMs(stage: boolean): number {
  void stage; // the same gap in stage mode and on a phone
  return MIC_REOPEN_MS;
}

/** The big "बोलने के लिए दबाइए" button: only in stage mode with tap-to-talk (?ptt=1). */
export function showStageMic(s: { stage: boolean; ptt: boolean; voiceInput: boolean; speaking: boolean }): boolean {
  return s.stage && s.ptt && s.voiceInput && !s.speaking;
}

/** Voice barge-in while she speaks. Off in stage mode (a tap still interrupts) and when BARGE_IN=false. */
export function voiceBargeIn(s: { stage: boolean; bargeIn: boolean | undefined; voiceInput: boolean; muted: boolean }): boolean {
  // Finale fix (Payash's rule): while Sakshi speaks the mic takes no input at all, whatever BARGE_IN says.
  // Only a tap on "बोलना रोकें" or the sphere interrupts her.
  void s;
  return false;
}

/** Finale fix: no capture, standby recording, late-merge tail or STT while she speaks (greeting, replies, fillers). */
export function micListensWhileSpeaking(): boolean {
  return false;
}

// ---------- Phase 5.3 (I-2): a silent mic must never look like a frozen app ----------

/** No speech at all for this long ends the turn early (the 15 s cap stays for someone mid-sentence). */
export const NO_SPEECH_MS = 8_000;

/** True when a turn has heard nothing for NO_SPEECH_MS since it started. */
export function endForNoSpeech(sinceStartMs: number, speechHeard: boolean): boolean {
  return !speechHeard && sinceStartMs >= NO_SPEECH_MS;
}

/**
 * After an empty or noise-only turn, with n empty turns in a row (this one included):
 * 1 → listen again quietly; 2 → say the no-voice line and open the text box; 3+ → stop auto-listening
 * until a tap. "एक मिनट रुकिए" (waiting) keeps listening quietly.
 */
export type EmptyAction = "listen" | "noVoice" | "rest";
export function afterEmptyTurn(n: number, waiting = false): EmptyAction {
  if (waiting || n <= 1) return "listen";
  return n === 2 ? "noVoice" : "rest";
}

// ---------- Finale A1: a turn can never hang on "thinking" or wait for ever for audio ----------

/** A turn may sit in "thinking" at most this long; then it is cancelled and the mic reopens. */
export const THINK_WATCHDOG_MS = 8_000;
/** If no audio has started this long after a line was sent to the voice, the browser voice says it. */
export const SPEAK_START_MS = 6_000;
/** A filler ("जी।") may hold the reply back at most this long. */
export const FILLER_MAX_MS = 1_500;
/** Said after the watchdog cancels a stuck turn. Every slot is kept. */
export const WATCHDOG_LINE = "माफ़ कीजिए, एक बार फिर बोलिए।";

/** True when the watchdog must fire: still "thinking" with the same turn token, past the limit. */
export function watchdogDue(turn: string, sameToken: boolean, sinceMs: number): boolean {
  return turn === "thinking" && sameToken && sinceMs >= THINK_WATCHDOG_MS;
}

/** True when the voice has not started the line in time and the browser voice should take over. */
export function speakStalled(started: boolean, sinceMs: number): boolean {
  return !started && sinceMs >= SPEAK_START_MS;
}

export const VOICE_ERROR_KINDS = ["stt-timeout", "stt-fail", "tts-timeout", "tts-fail", "watchdog", "mic-denied", "play-failed"] as const;
export type VoiceErrorKind = (typeof VOICE_ERROR_KINDS)[number];

/** Map a provider failure reason to the kind the server logs. */
export function voiceErrorKind(stage: "stt" | "tts", reason: string): VoiceErrorKind {
  return /timeout/i.test(reason) ? `${stage}-timeout` : `${stage}-fail`;
}

// ---------- Finale A2: a text box whenever typing is the answer ----------

/** Typing is the answer (mic denied or failing, no speech-to-text) or an extra option (voice failures). */
export function needsTextBox(inputMode: "voice" | "text", textAssist: boolean): boolean {
  return inputMode === "text" || textAssist;
}

// ---------- Finale A5: the result card stays on screen ----------

const PIN_TYPES = new Set(["cost", "offer", "afford", "options"]);
/**
 * The result cards to keep above the question: those of the latest reply that had any, while a result
 * stands. A newer result replaces them; a reopened read-back (no result) clears them.
 */
export function pinnedResultCards<C extends { type: string }>(items: { who: string; reply?: { cards: C[] } }[], hasResult: boolean): C[] {
  if (!hasResult) return [];
  for (let i = items.length - 1; i >= 0; i--) {
    const cards = items[i].reply?.cards.filter((c) => PIN_TYPES.has(c.type)) ?? [];
    if (cards.length) return cards;
  }
  return [];
}

// ---------- Finale fix: hall noise after she stops ----------

/** The first 300 ms after the mic opens measure the background level. */
export const NOISE_PROBE_MS = 300;
/** Speech must be this many times louder than the background. */
export const NOISE_FACTOR = 2.5;
/** At least this much speech above the threshold before it counts as a turn. */
export const MIN_TURN_SPEECH_MS = 300;

export interface HallVad {
  probeMs: number;
  noiseSum: number;
  noiseN: number;
  /** Speech threshold once the probe is over. */
  threshold: number;
  /** Silence threshold once the probe is over. */
  quiet: number;
  speechMs: number;
}

export function hallVadInit(speechRms: number, silenceRms: number): HallVad {
  return { probeMs: 0, noiseSum: 0, noiseN: 0, threshold: speechRms, quiet: silenceRms, speechMs: 0 };
}

/**
 * One detector frame. During the probe nothing counts as speech; after it the threshold is
 * max(SPEECH_RMS, 2.5 × background) and silence is anything under max(SILENCE_RMS, 1.25 × background).
 */
export function hallVadStep(v: HallVad, rms: number, dtMs: number, speechRms: number, silenceRms: number): { state: HallVad; speech: boolean; silent: boolean } {
  if (v.probeMs < NOISE_PROBE_MS) {
    const n = { ...v, probeMs: v.probeMs + dtMs, noiseSum: v.noiseSum + rms, noiseN: v.noiseN + 1 };
    if (n.probeMs >= NOISE_PROBE_MS) {
      const bg = n.noiseSum / n.noiseN;
      n.threshold = Math.max(speechRms, NOISE_FACTOR * bg);
      n.quiet = Math.max(silenceRms, 1.25 * bg);
    }
    return { state: n, speech: false, silent: false };
  }
  const speech = rms > v.threshold;
  return { state: speech ? { ...v, speechMs: v.speechMs + dtMs } : v, speech, silent: rms < v.quiet };
}

/** Enough speech above the hall's threshold to be a turn. */
export const isTurnSpeech = (speechMs: number) => speechMs >= MIN_TURN_SPEECH_MS;

// ---------- Finale F1: hall voices while she listens (Sarvam path) ----------

/** Continuous speech needed to start a turn: 400 ms, or 250 ms at a yes/no question (a short "हाँ"). */
export const START_RUN_MS = 400;
export const START_RUN_YES_NO_MS = 250;
/** Gaps shorter than this inside a run do not break it. */
export const RUN_GAP_MS = 120;
/** Speech threshold: max(SPEECH_RMS, 3 × the live background). */
export const LIVE_NOISE_FACTOR = 3;
/** Background follows non-speech frames slowly, up or down. */
export const BG_ALPHA = 0.05;
/** Once the caller speaks, silence is below 40% of their own average speech level (or the old quiet level). */
export const CALLER_QUIET_FRACTION = 0.4;
/** A loud stretch shorter than this after the caller started (a hall spike) does not reset the silence clock. */
export const LOUD_RESET_MS = 150;

/** Finale Part C: the door question, right after her intro, needs 700 ms of continuous speech. */
export const START_RUN_DOOR_MS = 700;

export function startRunMsFor(t: AnswerType | undefined, ask?: string): number {
  if (ask === "door") return START_RUN_DOOR_MS;
  return t === "yes_no" ? START_RUN_YES_NO_MS : START_RUN_MS;
}

/** Finale Part C: no filler at the door question. */
export function fillerAllowedAt(ask: string | undefined): boolean {
  return ask !== "door";
}

/**
 * Finale Part C: a voice turn that rules and helper both missed, the first time at a question, gets no reply:
 * she keeps listening at the same question. A second miss in a row there gets the usual line.
 * `prev` is the question of the last silent miss. Typed and chip turns are never silent.
 */
export function silentMiss(prev: string | undefined, t: { via: "voice" | "text"; text: string; missed: boolean; ask?: string }): { silent: boolean; next?: string } {
  if (t.via !== "voice" || !t.text.trim() || !t.missed || !t.ask) return { silent: false };
  if (prev === t.ask) return { silent: false };
  return { silent: true, next: t.ask };
}

export interface ListenVad {
  probeMs: number;
  probeSum: number;
  probeN: number;
  bg: number;
  runMs: number;
  gapMs: number;
  started: boolean;
  /** Speech frames counted once started (the starting run included). */
  speechMs: number;
  voiceSum: number;
  voiceN: number;
  runSum: number;
  runN: number;
  quietMs: number;
  loudMs: number;
}

export function listenVadInit(): ListenVad {
  return { probeMs: 0, probeSum: 0, probeN: 0, bg: 0, runMs: 0, gapMs: 0, started: false, speechMs: 0, voiceSum: 0, voiceN: 0, runSum: 0, runN: 0, quietMs: 0, loudMs: 0 };
}

/**
 * One 50 ms frame. Returns the new state; `state.started` once a continuous run of speech was heard,
 * and `ended` once the caller has been quiet for silenceMs after starting (hall chatter or spikes do not
 * keep the turn open).
 */
export function listenVadStep(
  v0: ListenVad,
  rms: number,
  dtMs: number,
  o: { speechRms: number; silenceRms: number; startRunMs: number; silenceMs: number },
): { state: ListenVad; ended: boolean } {
  const v = { ...v0 };
  if (v.probeMs < NOISE_PROBE_MS) {
    v.probeMs += dtMs;
    v.probeSum += rms;
    v.probeN++;
    if (v.probeMs >= NOISE_PROBE_MS) v.bg = v.probeSum / v.probeN;
    return { state: v, ended: false };
  }
  const threshold = Math.max(o.speechRms, LIVE_NOISE_FACTOR * v.bg);
  const above = rms > threshold;
  if (!above) v.bg += BG_ALPHA * (rms - v.bg);
  if (!v.started) {
    if (above) {
      v.runMs += dtMs + (v.runMs > 0 ? v.gapMs : 0);
      v.gapMs = 0;
      v.runSum += rms;
      v.runN++;
      if (v.runMs >= o.startRunMs) {
        v.started = true;
        v.speechMs = v.runMs;
        v.voiceSum = v.runSum;
        v.voiceN = v.runN;
      }
    } else {
      v.gapMs += dtMs;
      if (v.gapMs >= RUN_GAP_MS) Object.assign(v, { runMs: 0, gapMs: 0, runSum: 0, runN: 0 });
    }
    return { state: v, ended: false };
  }
  const quiet = Math.max(o.silenceRms, 1.25 * v.bg, CALLER_QUIET_FRACTION * (v.voiceSum / Math.max(1, v.voiceN)));
  if (rms >= quiet) {
    v.loudMs += dtMs;
    if (above) {
      v.speechMs += dtMs;
      v.voiceSum += rms;
      v.voiceN++;
    }
    if (v.loudMs >= LOUD_RESET_MS) v.quietMs = 0;
    else v.quietMs += dtMs;
  } else {
    v.loudMs = 0;
    v.quietMs += dtMs;
  }
  return { state: v, ended: v.quietMs >= o.silenceMs };
}

// ---------- Finale Part D: the greeting plays in full ----------

/**
 * The mic is opened before the greeting plays, so Chrome's echo-cancelled capture starting cannot cut a
 * sentence. Waits up to waitMs; a denial or a timeout carries on (the text box path is unchanged).
 */
export async function micBeforeGreeting<M>(mic: Promise<M | null>, waitMs: number): Promise<"ready" | "denied" | "wait"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = new Promise<"wait">((r) => (timer = setTimeout(() => r("wait"), waitMs)));
  const got = await Promise.race([mic.then((m) => (m ? ("ready" as const) : ("denied" as const))).catch(() => "denied" as const), wait]);
  clearTimeout(timer);
  return got;
}

/** One sentence: if play() fails, report it and play the same file once more before any fallback. */
export async function playWithRetry(play: () => Promise<void>, onFail: () => void, beforeRetry: () => Promise<void> = async () => {}): Promise<void> {
  try {
    return await play();
  } catch {
    onFail();
    await beforeRetry();
    return play();
  }
}
