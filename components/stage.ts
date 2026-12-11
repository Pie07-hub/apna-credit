"use client";

// Stage mode (Phase 5.1 B, 5.3 0): ?stage=1 turns it on and remembers it on this device, ?stage=0 turns it off.
// The mic opens by itself 300 ms after she finishes, no voice barge-in (a tap still interrupts), bigger
// captions, English subtitles on. Hidden fallback for a very loud hall: ?ptt=1 brings back tap to talk and
// is remembered; ?ptt=0 turns it off.

import { useSyncExternalStore } from "react";

const KEY = "apna-credit:stage";
let stage: boolean | null = null;
const subs = new Set<() => void>();

function read(): boolean {
  if (stage !== null) return stage;
  if (typeof window === "undefined") return false;
  let on = false;
  try {
    const q = new URLSearchParams(window.location.search).get("stage");
    if (q === "1") localStorage.setItem(KEY, "1");
    else if (q === "0") localStorage.removeItem(KEY);
    on = localStorage.getItem(KEY) === "1";
  } catch {
    on = new URLSearchParams(window.location.search).get("stage") === "1";
  }
  stage = on;
  return on;
}

export function isStage(): boolean {
  return read();
}

const PTT_KEY = "apna-credit:ptt";
let ptt: boolean | null = null;

/** Tap to talk on stage (?ptt=1), remembered on this device. */
export function isPtt(): boolean {
  if (ptt !== null) return ptt;
  if (typeof window === "undefined") return false;
  let on = false;
  try {
    const q = new URLSearchParams(window.location.search).get("ptt");
    if (q === "1") localStorage.setItem(PTT_KEY, "1");
    else if (q === "0") localStorage.removeItem(PTT_KEY);
    on = localStorage.getItem(PTT_KEY) === "1";
  } catch {
    on = new URLSearchParams(window.location.search).get("ptt") === "1";
  }
  ptt = on;
  return on;
}

export function useStage(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    read,
    () => false,
  );
}
