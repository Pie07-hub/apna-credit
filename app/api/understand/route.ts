import { keyNotSet, readEnv } from "@/lib/server/env";
import { sarvamUnderstand, upstreamFailed } from "@/lib/server/providers";
import { allow, clientIp, rateLimited } from "@/lib/server/ratelimit";
import { warmGet } from "@/lib/server/warm";

export const GET = warmGet;
import { isLlmAsk } from "@/lib/voice/understand";

const MAX_CHARS = 500;

// Optional parsing helper (Sarvam-105B), called only when the rules leave an expected slot empty.
// Needs SARVAM_API_KEY and LLM_PROVIDER=sarvam. Every field it returns is validated in code, and the
// browser still reads the values back and waits for "haan" before anything is computed.
export async function POST(req: Request) {
  const env = readEnv();
  if (!env.sarvamKey || env.llmProvider !== "sarvam") return keyNotSet();
  if (!allow("understand", clientIp(req))) return rateLimited();

  let body: { text?: unknown; expectedSlots?: unknown; question?: unknown; answerType?: unknown; history?: unknown; pending?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "expected JSON { text, expectedSlots }" }, { status: 400 });
  }
  const { text, expectedSlots } = body;
  const ask = Array.isArray(expectedSlots) ? expectedSlots[0] : undefined;
  if (typeof text !== "string" || !text.trim() || typeof ask !== "string" || !isLlmAsk(ask)) {
    return Response.json({ error: "expected JSON { text, expectedSlots }" }, { status: 400 });
  }
  if (text.length > MAX_CHARS) return Response.json({ error: `text too long (max ${MAX_CHARS})` }, { status: 413 });

  const t0 = performance.now();
  try {
    // Context for the model (Phase 4.1 A2.2): the question, its answer type, the last two user turns and
    // pending values. All optional and length-capped; nothing here is stored.
    const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
    const history = Array.isArray(body.history) ? body.history.filter((h): h is string => typeof h === "string").slice(-2).map((h) => h.slice(0, 200)) : undefined;
    const pending =
      body.pending && typeof body.pending === "object"
        ? Object.fromEntries(Object.entries(body.pending as Record<string, unknown>).filter(([, v]) => typeof v === "number" && Number.isFinite(v)).slice(0, 4)) as Record<string, number>
        : undefined;
    const slots = await sarvamUnderstand(env, text.trim(), ask, { question: str(body.question, 300), answerType: str(body.answerType, 30), history, pending });
    return Response.json(
      { slots },
      { headers: { "Cache-Control": "no-store", "Server-Timing": `provider;dur=${Math.round(performance.now() - t0)}` } },
    );
  } catch (e) {
    return upstreamFailed(e);
  }
}
