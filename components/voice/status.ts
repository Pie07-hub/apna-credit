"use client";

// One provider chain per tab, shared by the pill and the call. Reads /api/health once; marks a provider
// degraded when it fails so the pill and the next turn both move to the next provider.

import { apiFetch } from "@/components/net/session";
import { useSyncExternalStore } from "react";
import { degrade, initialChain, PROVIDER_TIMEOUT_MS, type Chain, type Health, type Remote } from "@/lib/voice/chain";
import { detectCaps } from "./capabilities";

const SERVER: Chain = initialChain({ webSpeech: false, hindiVoice: false, mediaRecorder: false });
let chain: Chain = SERVER;
let started = false;
const subs = new Set<() => void>();

function set(next: Chain) {
  chain = next;
  for (const f of subs) f();
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  chain = { ...initialChain(detectCaps()), degraded: {} };
  // Chrome loads speechSynthesis voices late.
  if ("speechSynthesis" in window) {
    window.speechSynthesis.addEventListener?.("voiceschanged", () => set({ ...chain, caps: detectCaps() }));
  }
  apiFetch("/api/health", { cache: "no-store", signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS) })
    .then((r) => (r.ok ? (r.json() as Promise<Health>) : Promise.reject(new Error(String(r.status)))))
    .then((h) => set({ ...chain, health: h, caps: detectCaps() }))
    .catch(() => set({ ...chain, healthFailed: true, caps: detectCaps() }));
}

export function getChain(): Chain {
  start();
  return chain;
}

export function degradeProvider(who: Remote, reason: string) {
  start();
  const next = degrade(chain, who, reason);
  if (next !== chain) {
    if (process.env.NODE_ENV === "development") console.warn(`[voice] ${who} degraded: ${reason}`);
    set(next);
  }
}

function subscribe(f: () => void) {
  start();
  subs.add(f);
  return () => subs.delete(f);
}

export function useChain(): Chain {
  return useSyncExternalStore(subscribe, getChain, () => SERVER);
}
