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
