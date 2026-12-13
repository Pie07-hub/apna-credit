"use client";

// Debug view (Phase 5.2 E): ?debug=1 turns it on for this page load only (Finale A4: never remembered).
// It shows per-turn timings and a "Copy transcript" button. Everything stays in this tab's memory:
// nothing is sent to the server, and the log is gone when the tab closes.

import { useSyncExternalStore } from "react";
import type { DebugTurn } from "@/lib/voice/debug-log";

const KEY = "apna-credit:debug";
let on: boolean | null = null;
const subs = new Set<() => void>();

function read(): boolean {
  if (on !== null) return on;
  if (typeof window === "undefined") return false;
  // Finale A4: for this page load only, never remembered, so it can never show on a judge's phone.
  on = new URLSearchParams(window.location.search).get("debug") === "1";
  try {
    localStorage.removeItem(KEY);
  } catch {}
  return on;
}

export const isDebug = () => read();

export function useDebug(): boolean {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), read, () => false);
}

// ---------- the log ----------

let turns: DebugTurn[] = [];
let version = 0;
const logSubs = new Set<() => void>();

/** Records a turn. The timing object is the live one: speakReplies fills it in when audio starts. */
export function logTurn(t: Omit<DebugTurn, "n">) {
  if (!read()) return;
  turns = [...turns, { ...t, n: turns.length + 1 }];
  version++;
  logSubs.forEach((f) => f());
}

/** Timings arrive after the turn is logged: tell the view to redraw. */
export function touchLog() {
  if (!read()) return;
  version++;
  logSubs.forEach((f) => f());
}

export function clearLog() {
  turns = [];
  version++;
  logSubs.forEach((f) => f());
}

export const debugTurns = () => turns;

export function useDebugLog(): DebugTurn[] {
  useSyncExternalStore((f) => (logSubs.add(f), () => logSubs.delete(f)), () => version, () => 0);
  return turns;
}

