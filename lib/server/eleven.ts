// The ElevenLabs text-to-speech request, shared by /api/tts and scripts/prerender-voice.ts so both use
// exactly the same voice, model, settings and speed. No keys here: the caller passes them in.

import { createHash } from "node:crypto";

export const SPEED_DEFAULT = 0.94;
export const SPEED_MIN = 0.88;
export const SPEED_MAX = 1.0;

/** ELEVENLABS_SPEED, kept gentle: a little slower than normal, never sluggish. */
export function clampSpeed(raw: string | undefined): number {
  const n = Number(raw);
  if (!raw || !Number.isFinite(n)) return SPEED_DEFAULT;
  return Math.min(SPEED_MAX, Math.max(SPEED_MIN, n));
}

export const DEFAULT_MODEL_ID = "eleven_flash_v2_5";

/** Live replies stream at 128 kbps; pre-rendered fixed lines use 64 kbps to keep public/voice small. */
export type ElevenFormat = "mp3_44100_128" | "mp3_44100_64";

export interface ElevenVoice {
  key: string;
  voiceId: string;
  modelId: string;
  speed: number;
}

export function voiceSettingsUrl(voiceId: string): string {
  return `https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}/settings`;
}

/** The streaming TTS request. settings are the voice's own stored settings; speed is merged into them. */
export function elevenTtsRequest(v: ElevenVoice, settings: Record<string, unknown>, text: string, format: ElevenFormat = "mp3_44100_128") {
  const voice_settings = { ...settings, speed: v.speed };
  return {
    url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(v.voiceId)}/stream?output_format=${format}`,
    init: {
      method: "POST",
      headers: { "xi-api-key": v.key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: v.modelId, language_code: "hi", voice_settings }),
    } satisfies RequestInit,
  };
}


const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");

/** Which voice a cached file was rendered with. Never the key. */
export function voiceFingerprint(v: Pick<ElevenVoice, "voiceId" | "modelId" | "speed">): string {
  return sha1(`${v.voiceId}|${v.modelId}|${v.speed}`);
}

/** public/voice/<sha1(speak|voiceId|modelId|speed)>.mp3 */
export function voiceFileName(speak: string, v: Pick<ElevenVoice, "voiceId" | "modelId" | "speed">): string {
  return `${sha1(`${speak}|${v.voiceId}|${v.modelId}|${v.speed}`)}.mp3`;
}
