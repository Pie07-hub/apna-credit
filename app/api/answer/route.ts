import { keyNotSet, readEnv } from "@/lib/server/env";
import { sarvamAnswer, upstreamFailed } from "@/lib/server/providers";
import { allowRequest, rateLimited } from "@/lib/server/ratelimit";
import { warmGet } from "@/lib/server/warm";

export const GET = warmGet;

const MAX_CHARS = 400;

// Phase 5.2 A3: a short answer to an off-script question no golden answer covers. Sarvam-105B at
// temperature 0 with the knowledge pack (data/glossary.json, schemes, options) in the prompt. The reply is
// checked in code (2 sentences, 260 characters, numbers from the pack only, no banned words) and checked
// again in the browser. A failed check is { answer: null }: the browser says the no-answer template.
// Without SARVAM_API_KEY and LLM_PROVIDER=sarvam this returns 503 "key not set". Nothing is logged.
export async function POST(req: Request) {
  const env = readEnv();
  if (!env.sarvamKey || env.llmProvider !== "sarvam") return keyNotSet();
  if (!allowRequest("answer", req)) return rateLimited();

  let body: { text?: unknown; pending?: unknown; english?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "expected JSON { text }" }, { status: 400 });
  }
  const { text } = body;
  if (typeof text !== "string" || !text.trim()) return Response.json({ error: "expected JSON { text }" }, { status: 400 });
  if (text.length > MAX_CHARS) return Response.json({ error: `text too long (max ${MAX_CHARS})` }, { status: 413 });
  const pending = typeof body.pending === "string" ? body.pending.slice(0, 300) : undefined;

  const t0 = performance.now();
  try {
    const a = await sarvamAnswer(env, text.trim(), pending, body.english === true);
    return Response.json(
      a ? { answer: a.hi, en: a.en } : { answer: null },
      { headers: { "Cache-Control": "no-store", "Server-Timing": `provider;dur=${Math.round(performance.now() - t0)}` } },
    );
  } catch (e) {
    return upstreamFailed(e);
  }
}
