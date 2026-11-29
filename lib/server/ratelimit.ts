// Best-effort in-memory rate limit per IP (brief 4.2): 30 requests a minute per route.
// It resets when the server restarts and is per instance; spend caps in the provider dashboards are the real cap.

export const LIMIT_PER_MINUTE = 30;
const WINDOW_MS = 60_000;
const MAX_KEYS = 5000;

const hits = new Map<string, number[]>();

/** True when this request is allowed. Records the hit. */
export function allow(route: string, ip: string, now = Date.now(), limit = LIMIT_PER_MINUTE): boolean {
  const key = `${route}|${ip}`;
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) {
    for (const [k, ts] of hits) if (!ts.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  }
  return true;
}

/** The caller's IP from the proxy headers. Falls back to one shared bucket. */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip")?.trim() || "local";
}

export function rateLimited(): Response {
  return Response.json({ error: "rate limited" }, { status: 429, headers: { "Retry-After": "60" } });
}

/** For tests. */
export function resetRateLimit() {
  hits.clear();
}
