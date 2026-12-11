"use client";

// Phase 5.2 E: the debug view (?debug=1). "Copy transcript" plus per-turn timings, from this tab's memory.
// Nothing here is sent anywhere; the clipboard is the only way out.

import { useState } from "react";
import { formatDebugTranscript, timingLine } from "@/lib/voice/debug-log";
import { debugTurns, useDebug, useDebugLog } from "./debug";
import { isStage } from "./stage";

export function CopyDebugTranscript() {
  const [done, setDone] = useState(false);
  const copy = async () => {
    const text = formatDebugTranscript(debugTurns(), { when: new Date().toISOString(), stage: isStage() });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard blocked (http, old browser): select it in a prompt the tester can copy from.
      window.prompt("Copy the transcript", text);
    }
    setDone(true);
    setTimeout(() => setDone(false), 2000);
  };
  return (
    <button type="button" onClick={copy} className="h-10 shrink-0 rounded-full border border-dashed border-ink-3 bg-white px-3 text-[13px] text-ink-2">
      {done ? "Copied" : "Copy transcript"}
    </button>
  );
}

/** Call screen: the last turn's timings and the copy button, in one small strip. */
export function DebugStrip() {
  const on = useDebug();
  const turns = useDebugLog();
  if (!on) return null;
  const t = turns.at(-1);
  return (
    <div className="mx-4 mb-2 flex items-center gap-2 rounded-xl bg-[#F3F0FA] px-2.5 py-1.5" data-testid="debug-strip">
      <p className="num min-w-0 flex-1 text-[11px] leading-snug text-ink-2">
        {t ? (
          <>
            #{t.n} {t.ask ?? "-"} · {t.answer}
            <br />
            {timingLine(t.timing)}
          </>
        ) : (
          "debug: no turns yet"
        )}
      </p>
      <CopyDebugTranscript />
    </div>
  );
}

/** Transcript screen: every turn's timings. */
export function DebugTimings() {
  const on = useDebug();
  const turns = useDebugLog();
  if (!on || !turns.length) return null;
  return (
    <details className="rounded-xl bg-[#F3F0FA] px-3 py-2 text-[12px] text-ink-2" data-testid="debug-timings">
      <summary className="cursor-pointer font-semibold">Timings ({turns.length} turns)</summary>
      <ol className="num mt-1.5 space-y-1.5">
        {turns.map((t) => (
          <li key={t.n}>
            #{t.n} {t.ask ?? "-"} · {t.answer}
            <br />
            {timingLine(t.timing)}
          </li>
        ))}
      </ol>
    </details>
  );
}
