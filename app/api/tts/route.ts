import { keyNotSet, readEnv } from "@/lib/server/env";
import { elevenTts, upstreamFailed } from "@/lib/server/providers";
import { allow, clientIp, rateLimited } from "@/lib/server/ratelimit";

const MAX_CHARS = 400;

// Text to speech via ElevenLabs. Without ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID this returns
// 503 "key not set" and the browser falls back to speechSynthesis, then to captions only.
// The text is the reply's "speak" field: Devanagari with numbers in Hindi words.
export async function POST(req: Request) {
  const env = readEnv();
  if (!env.elevenLabsKey || !env.elevenLabsVoiceId) return keyNotSet();
  if (!allow("tts", clientIp(req))) return rateLimited();

  let text: unknown;
  try {
    text = ((await req.json()) as { text?: unknown }).text;
  } catch {
    return Response.json({ error: "expected JSON { text }" }, { status: 400 });
  }
  if (typeof text !== "string" || !text.trim()) return Response.json({ error: "expected JSON { text }" }, { status: 400 });
  if (text.length > MAX_CHARS) return Response.json({ error: `text too long (max ${MAX_CHARS})` }, { status: 413 });

  const t0 = performance.now();
  try {
    const up = await elevenTts(env, text.trim());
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
