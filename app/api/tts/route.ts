import { keyNotSet, readEnv } from "@/lib/server/env";

// Text to speech via ElevenLabs. Without ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID this returns
// 503 "key not set" and the browser falls back to speechSynthesis, then to captions only.
export async function POST() {
  const env = readEnv();
  if (!env.elevenLabsKey || !env.elevenLabsVoiceId) return keyNotSet();
  // Provider call is added in Phase 3 (lib/server/elevenlabs.ts).
  return Response.json({ error: "provider not wired yet" }, { status: 501 });
}
