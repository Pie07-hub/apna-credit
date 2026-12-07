// Voice credit guard (Phase 5.1 D): a best-effort, in-memory count of TTS characters per IP per UTC day.
// It resets when the server restarts and is per instance; the ElevenLabs spend cap is the real limit.

const used = new Map<string, number>();
const MAX_KEYS = 20_000;

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Records chars for this IP today and returns true, or returns false when that would pass the limit. */
export function spendChars(ip: string, chars: number, limit: number, now = Date.now()): boolean {
  const day = dayOf(now);
  const key = `${day}|${ip}`;
  const so = used.get(key) ?? 0;
  if (so + chars > limit) return false;
  used.set(key, so + chars);
  if (used.size > MAX_KEYS) for (const k of used.keys()) if (!k.startsWith(day)) used.delete(k);
  return true;
}

export function overBudget(): Response {
  return Response.json({ error: "budget" }, { status: 429 });
}

/** For tests. */
export function resetBudget() {
  used.clear();
}
