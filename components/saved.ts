"use client";

// "मेरे हिसाब" (Phase 4.2 C7): result summaries saved on this phone only, after the user says yes.
// Only the summary is kept (date, path, loan numbers, yearly cost, recommendation, saving). Never audio,
// never the transcript. There is no login and nothing leaves the device.

import { useSyncExternalStore } from "react";
import type { SavedSummary } from "@/lib/dialogue";

export interface SavedResult extends SavedSummary {
  id: string;
  /** When it was saved, ISO 8601. */
  savedAt: string;
}

const KEY = "apna-credit:saved";
const MAX = 50;
const subs = new Set<() => void>();
let cache: SavedResult[] | null = null;
const EMPTY: SavedResult[] = [];

function read(): SavedResult[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(v) ? (v as SavedResult[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(list: SavedResult[]) {
  cache = list;
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage full or blocked (private mode): the list lives for this tab only.
  }
  for (const f of subs) f();
}

export function saveResult(s: SavedSummary) {
  const item: SavedResult = { ...s, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, savedAt: new Date().toISOString() };
  write([item, ...read()].slice(0, MAX));
}

export function deleteResult(id: string) {
  write(read().filter((x) => x.id !== id));
}

export function clearResults() {
  write([]);
}

function subscribe(f: () => void) {
  subs.add(f);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    f();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    subs.delete(f);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSaved(): SavedResult[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
