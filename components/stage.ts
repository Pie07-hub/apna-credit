"use client";

// Stage mode (Phase 5.1 B): ?stage=1 turns it on and remembers it on this device, ?stage=0 turns it off.
// Tap to talk (the mic never opens by itself), no voice barge-in, bigger captions, English subtitles on.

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
