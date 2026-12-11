import { connection } from "next/server";
import { health, readEnv } from "@/lib/server/env";
import { voiceSettings } from "@/lib/server/providers";
import { voiceCacheCount } from "@/lib/server/voice-manifest";
import { limitsSummary } from "@/lib/server/ratelimit";

export async function GET() {
  // Read env at request time, never at build time, so keys added later are picked up.
  await connection();
  // Warm the voice settings now, so the first spoken line does not wait for an extra round trip.
  const env = readEnv();
  if (env.elevenLabsKey && env.elevenLabsVoiceId) void voiceSettings(env);
  return Response.json({ ...health(env, voiceCacheCount(env)), limits: limitsSummary(env.ttsDailyCharsPerIp) }, { headers: { "Cache-Control": "no-store" } });
}
