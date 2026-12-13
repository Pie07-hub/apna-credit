import { readEnv } from "@/lib/server/env";
import { allow, clientIp } from "@/lib/server/ratelimit";
import { feedbackLine, timingLine, voiceErrorLine } from "@/lib/server/timing";

// Per-turn latency and client voice errors from the browser (Phase 5.1 A1, Finale A1), one line each behind LOG_TIMINGS (default on).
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
  // Finale A1: client failures arrive on the same route, as numbers and names only.
  const event = !!body && typeof body === "object" ? (body as { event?: unknown }).event : undefined;
  // Finale F2: the end-of-call rating, as a number and a language only.
  const l = event === "voice-error" ? voiceErrorLine(body) : event === "feedback" ? feedbackLine(body) : timingLine(body);
  if (l) console.info(l);
  return new Response(null, { status: 204 });
}
