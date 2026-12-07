// The committed public/voice manifest, bundled at build so it is read the same on any host.
import manifest from "@/public/voice/manifest.json";
import type { VoiceManifest } from "../voice/voice-cache";
import { voiceFingerprint } from "./eleven";
import type { ServerEnv } from "./env";

/** Lines cached in the live voice: 0 when the voice, model or speed differs from the render. */
export function voiceCacheCount(env: ServerEnv): number {
  if (!env.elevenLabsKey || !env.elevenLabsVoiceId) return 0;
  const m = manifest as VoiceManifest;
  const fp = voiceFingerprint({ voiceId: env.elevenLabsVoiceId, modelId: env.elevenLabsModelId, speed: env.elevenLabsSpeed });
  return m.voice === fp ? Object.keys(m.lines).length : 0;
}
