// Server-only configuration. Keys are read here and never sent to the browser.
// Never use NEXT_PUBLIC_* for anything key-related: the UI asks /api/health at runtime.

import "server-only";
import { clampSpeed, DEFAULT_MODEL_ID } from "./eleven";

export { clampSpeed, SPEED_DEFAULT, SPEED_MAX, SPEED_MIN } from "./eleven";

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
  /** One "[timing]" line per turn in the server log: numbers and ask names only (LOG_TIMINGS, default on). */
  logTimings: boolean;
  /** TTS_DAILY_CHARS_PER_IP: the voice credit guard. */
  ttsDailyCharsPerIp: number;
}

/** Per-IP characters a day /api/tts will voice before it answers 429 "budget" (Phase 5.1 D). */
export const TTS_DAILY_CHARS_DEFAULT = 15_000;

const positiveInt = (raw: string | undefined) => {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
};

export function readEnv(): ServerEnv {
  return {
    demoMode: (val("DEMO_MODE") ?? "true").toLowerCase() !== "false",
    sarvamKey: val("SARVAM_API_KEY"),
    elevenLabsKey: val("ELEVENLABS_API_KEY"),
    elevenLabsVoiceId: val("ELEVENLABS_VOICE_ID"),
    elevenLabsModelId: val("ELEVENLABS_MODEL_ID") ?? DEFAULT_MODEL_ID,
    elevenLabsSpeed: clampSpeed(val("ELEVENLABS_SPEED")),
    llmProvider: val("LLM_PROVIDER")?.toLowerCase() === "sarvam" ? "sarvam" : "none",
    sarvamLlmModel: val("SARVAM_LLM_MODEL") ?? "sarvam-105b-conversations",
    logTranscripts: val("LOG_TRANSCRIPTS")?.toLowerCase() === "true",
    bargeIn: val("BARGE_IN")?.toLowerCase() !== "false",
    logTimings: val("LOG_TIMINGS")?.toLowerCase() !== "false",
    ttsDailyCharsPerIp: positiveInt(val("TTS_DAILY_CHARS_PER_IP")) ?? TTS_DAILY_CHARS_DEFAULT,
  };
}

export type KeyStatus = "configured" | "key not set";

export interface HealthBody {
  ok: true;
  demoMode: boolean;
  bargeIn: boolean;
  /** Fixed lines pre-rendered in the live ElevenLabs voice (0 when the voice differs or is not set). */
  voiceCache: number;
  providers: {
    stt: "sarvam" | "browser";
    tts: "elevenlabs" | "browser";
    llm: string;
    sarvam: KeyStatus;
    elevenlabs: KeyStatus;
  };
}

/** What /api/health reports. Says only whether a key is set, never the key. */
export function health(env: ServerEnv = readEnv(), voiceCache = 0): HealthBody {
  const sarvam = !!env.sarvamKey;
  const eleven = !!env.elevenLabsKey && !!env.elevenLabsVoiceId;
  return {
    ok: true,
    demoMode: env.demoMode,
    bargeIn: env.bargeIn,
    voiceCache: eleven ? voiceCache : 0,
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
