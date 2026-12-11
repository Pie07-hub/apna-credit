// Calls to Sarvam and ElevenLabs. Server only: the keys are read from env here and never leave the server.
// Each call has a 6 s timeout. Upstream failures come back as a status the browser chain understands
// (401/402/429/5xx degrade that provider), with a generic body that never echoes upstream text.

import "server-only";
import { parseModelJson, UNDERSTAND_SCHEMA, understandPrompt, validateUnderstood, type UnderstandContext, type Understood } from "../voice/understand";
import { elevenTtsRequest, voiceSettingsUrl, type ElevenFormat } from "./eleven";
import { answerPrompt, validateLiveAnswer, type LiveAnswer } from "../dialogue/offscript";
import type { ServerEnv } from "./env";

export const UPSTREAM_TIMEOUT_MS = 6000;

export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    readonly provider: string,
  ) {
    super(`${provider} ${status}`);
  }
}

async function call(provider: string, url: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS), cache: "no-store" });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new UpstreamError(timeout ? 504 : 502, provider);
  }
  if (!res.ok) {
    // Never pass upstream text to the browser. In development, log the reason to the server console
    // (provider error bodies carry a status and message, not the key) so a bad key or voice is easy to spot.
    if (process.env.NODE_ENV === "development") {
      const why = await res.text().catch(() => "");
      console.warn(`[${provider}] upstream ${res.status}: ${why.replace(/\s+/g, " ").slice(0, 600)}`);
    } else {
      await res.body?.cancel().catch(() => {});
    }
    throw new UpstreamError(res.status, provider);
  }
  return res;
}

/**
 * Loan words to bias Saaras v4 (keyterms, at most 50). Short number answers are the easiest to mishear:
 * a synthetic "सौ दिन" came back as "सुदिन" without these.
 */
export const STT_KEYTERMS = [
  "सौ", "सौ दिन", "हज़ार", "लाख", "रोज़", "हफ़्ते", "महीने", "किस्त", "फ़ीस", "ब्याज", "सैकड़ा",
  "लोन", "नया लोन", "पुराना लोन", "मुद्रा", "दुकान", "कमाई", "खर्च", "हाँ", "नहीं",
];

/** Sarvam Saaras v4, codemix, hi-IN. Returns the transcript. */
export async function sarvamStt(env: ServerEnv, audio: Blob, filename: string): Promise<string> {
  const form = new FormData();
  // Sarvam checks the content type literally: "audio/webm;codecs=opus" is refused, "audio/webm" is fine.
  const type = audio.type.split(";")[0].trim() || "application/octet-stream";
  form.append("file", new Blob([await audio.arrayBuffer()], { type }), filename);
  form.append("model", "saaras:v4");
  form.append("mode", "codemix");
  form.append("language_code", "hi-IN");
  form.append("keyterms", JSON.stringify(STT_KEYTERMS));
  const res = await call("sarvam", "https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: { "api-subscription-key": env.sarvamKey! },
    body: form,
  });
  const body = (await res.json()) as { transcript?: unknown };
  return typeof body.transcript === "string" ? body.transcript : "";
}

// On globalThis: Next may give /api/health and /api/tts separate copies of this module.
const g = globalThis as { __apnaVoiceSettings?: Map<string, Promise<Record<string, unknown>>> };
const settingsCache = (g.__apnaVoiceSettings ??= new Map<string, Promise<Record<string, unknown>>>());
let settingsWarned = false;

/**
 * The voice's own stored settings, fetched once and kept in memory. A partial voice_settings would reset
 * the others, so speed is merged into these. If the fetch fails, speed goes alone (logged once in dev).
 */
export function voiceSettings(env: ServerEnv): Promise<Record<string, unknown>> {
  const id = env.elevenLabsVoiceId!;
  let p = settingsCache.get(id);
  if (!p) {
    p = call("elevenlabs", voiceSettingsUrl(id), {
      headers: { "xi-api-key": env.elevenLabsKey!, Accept: "application/json" },
    })
      .then((r) => r.json() as Promise<Record<string, unknown>>)
      .catch((e) => {
        // A key without voices_read fails every time: remember that, so no sentence waits on it again.
        // Other failures are retried after ten minutes.
        const permanent = e instanceof UpstreamError && (e.status === 401 || e.status === 403);
        if (!permanent) setTimeout(() => settingsCache.delete(id), 10 * 60_000).unref?.();
        if (process.env.NODE_ENV === "development" && !settingsWarned) {
          settingsWarned = true;
          console.warn(`[elevenlabs] voice settings not read (${e instanceof Error ? e.message : "error"}); sending speed alone`);
        }
        return {};
      });
    settingsCache.set(id, p);
  }
  return p;
}

/** For tests. */
export function resetVoiceSettings() {
  settingsCache.clear();
  settingsWarned = false;
}

/** ElevenLabs streaming TTS. Returns the upstream response so its audio streams straight through. */
export async function elevenTts(env: ServerEnv, text: string, format: ElevenFormat = "mp3_44100_128"): Promise<Response> {
  const voice = { key: env.elevenLabsKey!, voiceId: env.elevenLabsVoiceId!, modelId: env.elevenLabsModelId, speed: env.elevenLabsSpeed };
  const { url, init } = elevenTtsRequest(voice, await voiceSettings(env), text, format);
  return call("elevenlabs", url, init);
}

/** Sarvam-105B as a field extractor: temperature 0, JSON schema, and every field checked in code. */
export async function sarvamUnderstand(env: ServerEnv, text: string, ask: string, ctx: UnderstandContext = {}): Promise<Understood> {
  const res = await call("llm", "https://api.sarvam.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.sarvamKey!}`,
      "api-subscription-key": env.sarvamKey!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: env.sarvamLlmModel,
      temperature: 0,
      max_tokens: 200,
      messages: [
        { role: "system", content: understandPrompt(ask, ctx) },
        { role: "user", content: text },
      ],
      response_format: { type: "json_schema", json_schema: { name: "slots", schema: UNDERSTAND_SCHEMA, strict: false } },
    }),
  });
  const body = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
  const content = body.choices?.[0]?.message?.content;
  return validateUnderstood(typeof content === "string" ? parseModelJson(content) : undefined);
}

/** The live off-script answer cap (Phase 5.2 A3): the browser's filler covers the wait. */
export const ANSWER_TIMEOUT_MS = 3000;

/**
 * Sarvam-105B for an off-script question (Phase 5.2 A3): temperature 0, the knowledge pack in the prompt,
 * and the reply checked in code. undefined when the answer fails a check; the browser then says the template.
 */
export async function sarvamAnswer(env: ServerEnv, text: string, pending: string | undefined, english: boolean): Promise<LiveAnswer | undefined> {
  let res: Response;
  try {
    res = await fetch("https://api.sarvam.ai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.sarvamKey!}`, "api-subscription-key": env.sarvamKey!, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.sarvamLlmModel,
        temperature: 0,
        max_tokens: 300,
        messages: [
          { role: "system", content: answerPrompt(pending, english) },
          { role: "user", content: text },
        ],
      }),
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new UpstreamError(timeout ? 504 : 502, "llm");
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new UpstreamError(res.status, "llm");
  }
  const body = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
  const content = body.choices?.[0]?.message?.content;
  return validateLiveAnswer(typeof content === "string" ? parseModelJson(content) : undefined, english);
}

/** Maps an error to the response the browser sees. */
export function upstreamFailed(e: unknown): Response {
  const status = e instanceof UpstreamError ? e.status : 502;
  // Auth, quota and timeouts keep their status so the browser chain degrades. Other 4xx (for example audio
  // Sarvam could not read) become 422: that turn is a miss, but the provider stays in use.
  const out = [401, 402, 403, 429, 504].includes(status) ? status : status >= 500 ? 502 : 422;
  return Response.json({ error: "provider error" }, { status: out });
}
