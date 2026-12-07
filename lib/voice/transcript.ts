// The development "Copy transcript" text: what was said (already redacted) and per-turn timings,
// with the median per answer type (Phase 5.1 A1).

import { median } from "./turn";

export interface TranscriptItem {
  who: "user" | "app";
  text?: string;
  via?: "text" | "voice";
  reply?: { display: string };
}

export function transcriptText(items: TranscriptItem[], timings: Record<string, unknown>[] = []): string {
  const lines = items.map((it) => (it.who === "app" ? `साक्षी: ${it.reply?.display ?? ""}` : `आप (${it.via ?? "text"}): ${it.text ?? ""}`));
  const t = timings.map((x, i) => {
    const parts = Object.entries(x)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}=${String(v)}`);
    return `${i + 1}. ${parts.join(" ")}`;
  });
  const byType = new Map<string, Record<string, number[]>>();
  for (const x of timings) {
    if (typeof x.type !== "string") continue;
    const g = byType.get(x.type) ?? {};
    for (const k of ["endWaitMs", "sttMs", "understandMs", "ttsFirstByteMs", "leadMs", "totalMs"]) {
      if (typeof x[k] === "number") (g[k] ??= []).push(x[k] as number);
    }
    byType.set(x.type, g);
  }
  const med = [...byType].map(([type, g]) => {
    const parts = Object.entries(g).map(([k, v]) => `${k}=${median(v)}`);
    return `${type} (${Math.max(0, ...Object.values(g).map((v) => v.length))}): ${parts.join(" ")}`;
  });
  return [
    ...lines,
    "",
    "Timings (ms) per turn:",
    ...(t.length ? t : ["(none)"]),
    "",
    "Median per answer type:",
    ...(med.length ? med : ["(none)"]),
  ].join("\n");
}
