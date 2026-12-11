// Voice credit guard (Phase 5.1 D, Phase 5.2 C): a best-effort, in-memory count of TTS characters per UTC
// day, per session (and 10x per IP) when the browser sends its session id, else per IP.
// It resets when the server restarts and is per instance; the ElevenLabs spend cap is the real limit.

import { clientIp, IP_FACTOR, SESSION_TTS_CHARS, sessionId } from "./ratelimit";

const used = new Map<string, number>();
const MAX_KEYS = 20_000;

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Records chars in every bucket and returns true, or returns false (recording nothing) when any would pass its limit. */
function spendAll(buckets: [key: string, limit: number][], chars: number, now: number): boolean {
  const day = dayOf(now);
  const keys = buckets.map(([k, limit]) => [`${day}|${k}`, limit] as const);
  if (keys.some(([k, limit]) => (used.get(k) ?? 0) + chars > limit)) return false;
  for (const [k] of keys) used.set(k, (used.get(k) ?? 0) + chars);
  if (used.size > MAX_KEYS) for (const k of used.keys()) if (!k.startsWith(day)) used.delete(k);
  return true;
}

/** Records chars for this IP today and returns true, or returns false when that would pass the limit. */
export function spendChars(ip: string, chars: number, limit: number, now = Date.now()): boolean {
  return spendAll([[`ip|${ip}`, limit]], chars, now);
}

/** Session-aware spend for one /api/tts request. legacyLimit applies to calls without a session id. */
export function spendForRequest(req: Request, chars: number, legacyLimit: number, now = Date.now()): boolean {
  const ip = clientIp(req);
  const sid = sessionId(req);
  if (!sid) return spendAll([[`ip|${ip}`, legacyLimit]], chars, now);
  return spendAll(
    [
      [`sid|${sid}`, SESSION_TTS_CHARS],
      [`sip|${ip}`, SESSION_TTS_CHARS * IP_FACTOR],
    ],
    chars,
    now,
  );
}

export function overBudget(): Response {
  return Response.json({ error: "budget" }, { status: 429 });
}

/** For tests. */
export function resetBudget() {
  used.clear();
}
