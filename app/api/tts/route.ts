import { keyNotSet, readEnv, SPEED_MIN } from "@/lib/server/env";
import { elevenTts, upstreamFailed } from "@/lib/server/providers";
import { allow, clientIp, rateLimited } from "@/lib/server/ratelimit";
import { overBudget, spendChars } from "@/lib/server/budget";
import { warmGet } from "@/lib/server/warm";

export const GET = warmGet;

const MAX_CHARS = 400;

// Text to speech via ElevenLabs. Without ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID this returns
// 503 "key not set" and the browser falls back to speechSynthesis, then to captions only.
// The text is the reply's "speak" field: Devanagari with numbers in Hindi words.
export async function POST(req: Request) {
  const env = readEnv();
  if (!env.elevenLabsKey || !env.elevenLabsVoiceId) return keyNotSet();
  // One request per sentence, so a lively call needs more than the default 30 a minute.
  const ip = clientIp(req);
  if (!allow("tts", ip, Date.now(), 120)) return rateLimited();

  let text: unknown;
  let slower = 0;
  try {
    const body = (await req.json()) as { text?: unknown; slower?: unknown };
    text = body.text;
    // "धीरे बोलिए": 0.04 slower per request, never below the floor (Phase 4.1 A2.3).
    if (typeof body.slower === "number" && Number.isFinite(body.slower)) slower = Math.max(0, Math.min(5, Math.round(body.slower)));
  } catch {
    return Response.json({ error: "expected JSON { text }" }, { status: 400 });
  }
  if (typeof text !== "string" || !text.trim()) return Response.json({ error: "expected JSON { text }" }, { status: 400 });
  if (text.length > MAX_CHARS) return Response.json({ error: `text too long (max ${MAX_CHARS})` }, { status: 413 });

  // Static cache hits never reach this route, so only live sentences count (Phase 5.1 D).
  if (!spendChars(ip, text.trim().length, env.ttsDailyCharsPerIp)) return overBudget();

  const t0 = performance.now();
  try {
    const up = await elevenTts({ ...env, elevenLabsSpeed: Math.max(SPEED_MIN, env.elevenLabsSpeed - 0.04 * slower) }, text.trim());
    return new Response(up.body, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "Server-Timing": `provider;dur=${Math.round(performance.now() - t0)}`,
      },
    });
  } catch (e) {
    return upstreamFailed(e);
  }
}
