import { readEnv } from "@/lib/server/env";
import { allow, clientIp } from "@/lib/server/ratelimit";
import { timingLine } from "@/lib/server/timing";

// Per-turn latency from the browser (Phase 5.1 A1), logged as one line behind LOG_TIMINGS (default on).
export async function POST(req: Request) {
  if (!readEnv().logTimings || !allow("timing", clientIp(req), Date.now(), 120)) return new Response(null, { status: 204 });
  const raw = await req.text().catch(() => "");
  if (raw.length > 2000) return new Response(null, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const l = timingLine(body);
  if (l) console.info(l);
  return new Response(null, { status: 204 });
}
