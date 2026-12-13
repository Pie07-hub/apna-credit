"use client";

// Finale A1: tell the server a voice step failed. Kind, the question's name and a duration only, never words.
import type { VoiceErrorKind } from "@/lib/voice/turn";

let currentAsk = "none";
/** The hook keeps this in step with the question being asked, so the speaker can report without knowing it. */
export function setReportAsk(ask: string | undefined) {
  currentAsk = ask ?? "none";
}

export function reportVoiceError(kind: VoiceErrorKind, ms = 0, ask = currentAsk) {
  try {
    const body = JSON.stringify({ event: "voice-error", kind, ask, ms: Math.round(ms) });
    if (navigator.sendBeacon?.("/api/timing", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/timing", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {}
}

/** Finale F2: the caller's 1 to 5 rating and the reply language. Nothing else is sent. */
export function reportFeedback(rating: number, lang: "hi" | "en") {
  try {
    const body = JSON.stringify({ event: "feedback", rating, lang });
    if (navigator.sendBeacon?.("/api/timing", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/timing", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {}
}
