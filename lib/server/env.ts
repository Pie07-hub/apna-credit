// Server-only configuration. Keys are read here and never sent to the browser.
// Never use NEXT_PUBLIC_* for anything key-related: the UI asks /api/health at runtime.

import "server-only";

const val = (name: string): string | undefined => {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
};

export interface ServerEnv {
  demoMode: boolean;
  sarvamKey?: string;
  elevenLabsKey?: string;
  elevenLabsVoiceId?: string;
  elevenLabsModelId: string;
  /** ElevenLabs speaking speed, clamped to SPEED_MIN..SPEED_MAX. */
  elevenLabsSpeed: number;
  llmProvider: "none" | "sarvam";
  sarvamLlmModel: string;
  logTranscripts: boolean;
  /** Voice barge-in while Sakshi speaks (BARGE_IN, default on). A tap always works. */
  bargeIn: boolean;
}

export const SPEED_DEFAULT = 0.94;
export const SPEED_MIN = 0.88;
export const SPEED_MAX = 1.0;

/** ELEVENLABS_SPEED, kept gentle: a little slower than normal, never sluggish. */
export function clampSpeed(raw: string | undefined): number {
  const n = Number(raw);
  if (!raw || !Number.isFinite(n)) return SPEED_DEFAULT;
  return Math.min(SPEED_MAX, Math.max(SPEED_MIN, n));
}

export function readEnv(): ServerEnv {
  return {
    demoMode: (val("DEMO_MODE") ?? "true").toLowerCase() !== "false",
    sarvamKey: val("SARVAM_API_KEY"),
    elevenLabsKey: val("ELEVENLABS_API_KEY"),
    elevenLabsVoiceId: val("ELEVENLABS_VOICE_ID"),
    elevenLabsModelId: val("ELEVENLABS_MODEL_ID") ?? "eleven_flash_v2_5",
    elevenLabsSpeed: clampSpeed(val("ELEVENLABS_SPEED")),
    llmProvider: val("LLM_PROVIDER")?.toLowerCase() === "sarvam" ? "sarvam" : "none",
    sarvamLlmModel: val("SARVAM_LLM_MODEL") ?? "sarvam-105b-conversations",
    logTranscripts: val("LOG_TRANSCRIPTS")?.toLowerCase() === "true",
    bargeIn: val("BARGE_IN")?.toLowerCase() !== "false",
  };
}

export type KeyStatus = "configured" | "key not set";

export interface HealthBody {
  ok: true;
  demoMode: boolean;
  bargeIn: boolean;
  providers: {
    stt: "sarvam" | "browser";
    tts: "elevenlabs" | "browser";
    llm: string;
    sarvam: KeyStatus;
    elevenlabs: KeyStatus;
  };
}

/** What /api/health reports. Says only whether a key is set, never the key. */
export function health(env: ServerEnv = readEnv()): HealthBody {
  const sarvam = !!env.sarvamKey;
  const eleven = !!env.elevenLabsKey && !!env.elevenLabsVoiceId;
  return {
    ok: true,
    demoMode: env.demoMode,
    bargeIn: env.bargeIn,
    providers: {
      stt: sarvam ? "sarvam" : "browser",
      tts: eleven ? "elevenlabs" : "browser",
      llm: sarvam && env.llmProvider === "sarvam" ? env.sarvamLlmModel : "none",
      sarvam: sarvam ? "configured" : "key not set",
      elevenlabs: eleven ? "configured" : "key not set",
    },
  };
}

/** The standard response when a provider key is missing. */
export function keyNotSet(): Response {
  return Response.json({ error: "key not set" }, { status: 503 });
}
