"use client";

import { useEffect, useState } from "react";

interface Health {
  ok: boolean;
  demoMode: boolean;
  providers: { stt: string; tts: string; llm: string; sarvam: string; elevenlabs: string };
}

/** The pill must tell the truth: it reads /api/health and never guesses. */
export function pillText(h: Health | null, failed: boolean): string {
  if (failed) return "Awaaz: Browser · server se jawab nahi";
  if (!h) return "Awaaz: jaanch rahe hain…";
  const { stt, tts, sarvam } = h.providers;
  if (stt === "sarvam" && tts === "elevenlabs") return "Awaaz: Sarvam + ElevenLabs";
  if (stt === "sarvam") return "Awaaz: Sarvam + browser";
  if (tts === "elevenlabs") return "Awaaz: Browser + ElevenLabs";
  return sarvam === "key not set" ? "Awaaz: Browser · Sarvam key nahi" : "Awaaz: Browser";
}

export function ProviderPill() {
  const [health, setHealth] = useState<Health | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    fetch("/api/health", { cache: "no-store", signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((h: Health) => setHealth(h))
      .catch(() => setFailed(true))
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, []);

  const live = health && (health.providers.stt !== "browser" || health.providers.tts !== "browser");
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-chip)] border border-line bg-surface px-3 py-1 text-[13px] leading-tight text-ink-2"
    >
      <span aria-hidden className={`size-2 rounded-full ${live ? "bg-call" : failed ? "bg-end" : "bg-accent"}`} />
      {pillText(health, failed)}
    </span>
  );
}
