// Calls to Sarvam and ElevenLabs. Server only: the keys are read from env here and never leave the server.
// Each call has a 6 s timeout. Upstream failures come back as a status the browser chain understands
// (401/402/429/5xx degrade that provider), with a generic body that never echoes upstream text.

import "server-only";
import { parseModelJson, UNDERSTAND_SCHEMA, understandPrompt, validateUnderstood, type Understood } from "../voice/understand";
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
      console.warn(`[${provider}] upstream ${res.status}: ${why.replace(/\s+/g, " ").slice(0, 300)}`);
    } else {
      await res.body?.cancel().catch(() => {});
    }
    throw new UpstreamError(res.status, provider);
  }
  return res;
}

/** Sarvam Saaras v4, codemix, hi-IN. Returns the transcript. */
export async function sarvamStt(env: ServerEnv, audio: Blob, filename: string): Promise<string> {
  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", "saaras:v4");
  form.append("mode", "codemix");
  form.append("language_code", "hi-IN");
  const res = await call("sarvam", "https://api.sarvam.ai/speech-to-text", {
    method: "POST",
    headers: { "api-subscription-key": env.sarvamKey! },
    body: form,
  });
  const body = (await res.json()) as { transcript?: unknown };
  return typeof body.transcript === "string" ? body.transcript : "";
}

/** ElevenLabs streaming TTS. Returns the upstream response so its audio streams straight through. */
export async function elevenTts(env: ServerEnv, text: string): Promise<Response> {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(env.elevenLabsVoiceId!)}/stream?output_format=mp3_44100_128`;
  return call("elevenlabs", url, {
    method: "POST",
    headers: { "xi-api-key": env.elevenLabsKey!, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: env.elevenLabsModelId, language_code: "hi" }),
  });
}

/** Sarvam-105B as a field extractor: temperature 0, JSON schema, and every field checked in code. */
export async function sarvamUnderstand(env: ServerEnv, text: string, ask: string): Promise<Understood> {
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
        { role: "system", content: understandPrompt(ask) },
        { role: "user", content: text },
      ],
      response_format: { type: "json_schema", json_schema: { name: "slots", schema: UNDERSTAND_SCHEMA, strict: false } },
    }),
  });
  const body = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
  const content = body.choices?.[0]?.message?.content;
  return validateUnderstood(typeof content === "string" ? parseModelJson(content) : undefined);
}

/** Maps an error to the response the browser sees. */
export function upstreamFailed(e: unknown): Response {
  const status = e instanceof UpstreamError ? e.status : 502;
  // Auth, quota and timeouts keep their status so the browser chain degrades. Other 4xx (for example audio
  // Sarvam could not read) become 422: that turn is a miss, but the provider stays in use.
  const out = [401, 402, 403, 429, 504].includes(status) ? status : status >= 500 ? 502 : 422;
  return Response.json({ error: "provider error" }, { status: out });
}
