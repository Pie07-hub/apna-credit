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
export function listenDelayMs(stage: boolean): number {
  return stage ? STAGE_LISTEN_DELAY_MS : 0;
}

/** The big "बोलने के लिए दबाइए" button: only in stage mode with tap-to-talk (?ptt=1). */
export function showStageMic(s: { stage: boolean; ptt: boolean; voiceInput: boolean; speaking: boolean }): boolean {
  return s.stage && s.ptt && s.voiceInput && !s.speaking;
}

/** Voice barge-in while she speaks. Off in stage mode (a tap still interrupts) and when BARGE_IN=false. */
export function voiceBargeIn(s: { stage: boolean; bargeIn: boolean | undefined; voiceInput: boolean; muted: boolean }): boolean {
  return !s.stage && s.bargeIn !== false && s.voiceInput && !s.muted;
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

export const VOICE_ERROR_KINDS = ["stt-timeout", "stt-fail", "tts-timeout", "tts-fail", "watchdog", "mic-denied"] as const;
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
