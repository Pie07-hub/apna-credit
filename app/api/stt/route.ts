import { keyNotSet, readEnv } from "@/lib/server/env";
import { sarvamStt, upstreamFailed } from "@/lib/server/providers";
import { allow, clientIp, rateLimited } from "@/lib/server/ratelimit";
import { warmGet } from "@/lib/server/warm";

export const GET = warmGet;

const MAX_BYTES = 1_000_000;

// Speech to text via Sarvam Saaras v4 (codemix, hi-IN). Without SARVAM_API_KEY this returns 503 "key not set"
// and the browser falls back to Web Speech, then to the text box. The audio is forwarded and never stored.
export async function POST(req: Request) {
  const env = readEnv();
  if (!env.sarvamKey) return keyNotSet();
  if (!allow("stt", clientIp(req))) return rateLimited();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 4096) return tooLarge();

  let audio: FormDataEntryValue | null;
  try {
    audio = (await req.formData()).get("audio");
  } catch {
    return Response.json({ error: "expected multipart audio" }, { status: 400 });
  }
  if (!(audio instanceof Blob) || audio.size === 0) return Response.json({ error: "expected multipart audio" }, { status: 400 });
  if (audio.size > MAX_BYTES) return tooLarge();
  if (audio.type && !audio.type.startsWith("audio/") && !audio.type.startsWith("video/webm")) {
    return Response.json({ error: "audio only" }, { status: 415 });
  }

  const t0 = performance.now();
  try {
    const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : audio.type.includes("wav") ? "wav" : "webm";
    const text = await sarvamStt(env, audio, `turn.${ext}`);
    if (env.logTranscripts) console.info("[stt]", text);
    return Response.json({ text }, { headers: timing(t0) });
  } catch (e) {
    return upstreamFailed(e);
  }
}

const tooLarge = () => Response.json({ error: "audio too large (max 1 MB, 15 s)" }, { status: 413 });
const timing = (t0: number) => ({ "Server-Timing": `provider;dur=${Math.round(performance.now() - t0)}`, "Cache-Control": "no-store" });
