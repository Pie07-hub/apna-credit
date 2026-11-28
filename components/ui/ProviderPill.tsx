"use client";

import { useEffect, useState } from "react";

interface Health {
  ok: boolean;
  demoMode: boolean;
  providers: { stt: string; tts: string; llm: string; sarvam: string; elevenlabs: string };
}

/** The pill must tell the truth: it reads /api/health and never guesses. */
export function pillText(h: Health | null, failed: boolean, short = false): string {
  if (failed) return "आवाज़: Browser · सर्वर से जवाब नहीं";
  if (!h) return "आवाज़: जाँच रहे हैं…";
  const { stt, tts, sarvam } = h.providers;
  if (stt === "sarvam" && tts === "elevenlabs") return "आवाज़: Sarvam + ElevenLabs";
  if (stt === "sarvam") return "आवाज़: Sarvam + Browser";
  if (tts === "elevenlabs") return "आवाज़: Browser + ElevenLabs";
  if (short) return "Browser आवाज़";
  return sarvam === "key not set" ? "आवाज़: Browser · Sarvam key नहीं" : "आवाज़: Browser";
}

export function ProviderPill({ short = false }: { short?: boolean }) {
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
      title={pillText(health, failed)}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-2.5 text-ink-2 ${
        short ? "h-8 text-[12px]" : "h-[34px] px-3 text-[14px]"
      }`}
    >
      <span aria-hidden className={`size-[7px] rounded-full ${live ? "bg-call" : failed ? "bg-end" : "bg-ink-4"}`} />
      {pillText(health, failed, short)}
    </span>
  );
}
