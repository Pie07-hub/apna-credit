// The development "Copy transcript" text: what was said (already redacted) and per-turn timings.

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
  return [...lines, "", "Timings (ms) per turn:", ...(t.length ? t : ["(none)"])].join("\n");
}
