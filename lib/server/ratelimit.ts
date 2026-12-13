// Best-effort in-memory rate limits (brief 4.2, Phase 5.2 C). They reset when the server restarts and are
// per instance; spend caps in the provider dashboards are the real cap.
//
// At the venue every phone shares one public IP, so a browser sends a random session id (header
// x-ac-session). With it, each session has its own limit and the IP gets 10 times that. Without it, the
// older per-IP limits apply.

export const LIMIT_PER_MINUTE = 30;
const WINDOW_MS = 60_000;
const MAX_KEYS = 20_000;

export type LimitedRoute = "stt" | "understand" | "answer" | "tts";

/** Requests a minute per session (Phase 5.2 C). */
export const SESSION_LIMITS: Record<LimitedRoute, number> = { stt: 60, understand: 60, answer: 30, tts: 240 };
/** The IP limit is this many times the session limit. Finale A4: 40, so a whole hall behind one IP is safe. */
export const IP_FACTOR = 40;
/** Requests a minute per IP when a call has no session header. */
export const LEGACY_LIMITS: Record<LimitedRoute, number> = { stt: 30, understand: 30, answer: 30, tts: 120 };
/** TTS characters a day per session. */
export const SESSION_TTS_CHARS = 20_000;

export const SESSION_HEADER = "x-ac-session";
const SID_RE = /^[A-Za-z0-9_-]{8,64}$/;

const hits = new Map<string, number[]>();

function recent(key: string, now: number): number[] {
  const r = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  hits.set(key, r);
  return r;
}

function prune(now: number) {
  if (hits.size <= MAX_KEYS) return;
  for (const [k, ts] of hits) if (!ts.some((t) => now - t < WINDOW_MS)) hits.delete(k);
}

/** True when every bucket has room. Records the hit in all of them only then. */
function allowAll(buckets: [key: string, limit: number][], now: number): boolean {
  const lists = buckets.map(([k, limit]) => [recent(k, now), limit] as const);
  if (lists.some(([r, limit]) => r.length >= limit)) return false;
  for (const [r] of lists) r.push(now);
  prune(now);
  return true;
}

/** True when this request is allowed. Records the hit. */
export function allow(route: string, ip: string, now = Date.now(), limit = LIMIT_PER_MINUTE): boolean {
  return allowAll([[`${route}|ip|${ip}`, limit]], now);
}

/** The caller's IP from the proxy headers. Falls back to one shared bucket. */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip")?.trim() || "local";
}

/** The browser's random session id, when it sent a well-formed one. */
export function sessionId(req: Request): string | undefined {
  const s = req.headers.get(SESSION_HEADER)?.trim();
  return s && SID_RE.test(s) ? s : undefined;
}

/** Per-session limit plus 10x per IP when the session header is set; else the per-IP limit. */
export function allowRequest(route: LimitedRoute, req: Request, now = Date.now()): boolean {
  const ip = clientIp(req);
  const sid = sessionId(req);
  if (!sid) return allowAll([[`${route}|ip|${ip}`, LEGACY_LIMITS[route]]], now);
  return allowAll(
    [
      [`${route}|sid|${sid}`, SESSION_LIMITS[route]],
      [`${route}|sip|${ip}`, SESSION_LIMITS[route] * IP_FACTOR],
    ],
    now,
  );
}

export function rateLimited(): Response {
  return Response.json({ error: "rate limited" }, { status: 429, headers: { "Retry-After": "60" } });
}

/** What /api/health shows. */
export function limitsSummary(legacyTtsChars: number) {
  return {
    perSession: { ...SESSION_LIMITS, ttsCharsPerDay: SESSION_TTS_CHARS },
    perIpWithSession: {
      ...Object.fromEntries(Object.entries(SESSION_LIMITS).map(([k, v]) => [k, v * IP_FACTOR])),
      ttsCharsPerDay: SESSION_TTS_CHARS * IP_FACTOR,
    },
    perIpWithoutSession: { ...LEGACY_LIMITS, ttsCharsPerDay: legacyTtsChars },
    windowSeconds: WINDOW_MS / 1000,
  };
}

/** For tests. */
export function resetRateLimit() {
  hits.clear();
}
