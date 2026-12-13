// One "[timing]" line per voice turn (Phase 5.1 A1). Numbers and ask names only: anything else the
// browser sends is dropped, so no words a user said can reach the log.

const NUMS = ["endWait", "stt", "understand", "tts", "lead", "total"] as const;
const ms = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 120_000 ? Math.round(v) : undefined);
const name = (v: unknown) => (typeof v === "string" && /^[a-zA-Z_.]{1,40}$/.test(v) ? v : "none");

export function timingLine(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const parts = [`ask=${name(r.ask)}`, `type=${name(r.type)}`];
  for (const k of NUMS) parts.push(`${k}=${ms(r[k]) ?? 0}`);
  parts.push(`cache=${r.cache === "hit" ? "hit" : "miss"}`, `filler=${r.filler ? 1 : 0}`);
  return `[timing] ${parts.join(" ")}`;
}

/**
 * Finale A1: one "[voice-error]" line per client failure. Kind, ask name and a duration only:
 * an unknown kind is dropped, so nothing a user said can reach the log.
 */
const KINDS = new Set(["stt-timeout", "stt-fail", "tts-timeout", "tts-fail", "watchdog", "mic-denied", "play-failed"]);
export function voiceErrorLine(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.kind !== "string" || !KINDS.has(r.kind)) return null;
  return `[voice-error] kind=${r.kind} ask=${name(r.ask)} ms=${ms(r.ms) ?? 0}`;
}

/** Finale F2: "[feedback] rating=4 lang=hi". A 1 to 5 number and the reply language only; no words. */
export function feedbackLine(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.rating !== "number" || !Number.isInteger(r.rating) || r.rating < 1 || r.rating > 5) return null;
  const lang = r.lang === "en" ? "en" : "hi";
  return `[feedback] rating=${r.rating} lang=${lang}`;
}
