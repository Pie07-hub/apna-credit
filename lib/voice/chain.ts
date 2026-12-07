// The provider chain (brief 4.2). Pure state, so it can be tested without a browser.
//   STT: Sarvam (server key) → browser Web Speech (hi-IN) → text box
//   TTS: ElevenLabs (server key) → browser speechSynthesis (hi voice) → captions only
//   NLU: rules always; /api/understand only when the rules miss
// A provider that answers 401/402/403/429/5xx, fails on the network or takes over 6 s is marked degraded
// for the rest of the session and the next one in the chain takes over. The flow never blocks.

export type SttProvider = "sarvam" | "browser" | "text";
export type TtsProvider = "elevenlabs" | "browser" | "none";
export type Remote = "sarvam" | "elevenlabs" | "llm";

export interface Health {
  ok: boolean;
  demoMode: boolean;
  /** Fixed lines pre-rendered in the live ElevenLabs voice (Phase 5.1 A4). */
  voiceCache?: number;
  providers: { stt: string; tts: string; llm: string; sarvam: string; elevenlabs: string };
}

/** What this browser can do on its own. */
export interface BrowserCaps {
  webSpeech: boolean;
  /** A Hindi speechSynthesis voice exists. */
  hindiVoice: boolean;
  mediaRecorder: boolean;
}

export interface Chain {
  health: Health | null;
  /** /api/health could not be reached. Everything runs in the browser. */
  healthFailed: boolean;
  caps: BrowserCaps;
  degraded: Partial<Record<Remote, string>>;
}

export const PROVIDER_TIMEOUT_MS = 6000;

export function initialChain(caps: BrowserCaps): Chain {
  return { health: null, healthFailed: false, caps, degraded: {} };
}

export function sttProvider(c: Chain): SttProvider {
  if (c.health?.providers.stt === "sarvam" && !c.degraded.sarvam && c.caps.mediaRecorder) return "sarvam";
  if (c.caps.webSpeech) return "browser";
  return "text";
}

export function ttsProvider(c: Chain): TtsProvider {
  if (c.health?.providers.tts === "elevenlabs" && !c.degraded.elevenlabs) return "elevenlabs";
  if (c.caps.hindiVoice) return "browser";
  return "none";
}

export function llmAvailable(c: Chain): boolean {
  return !!c.health && c.health.providers.llm !== "none" && !c.degraded.llm && !c.degraded.sarvam;
}

/** Statuses that mean "this provider will not work for a while": stop using it for the session. */
export function isDegrading(status: number): boolean {
  return status === 401 || status === 402 || status === 403 || status === 429 || status >= 500;
}

export function degrade(c: Chain, who: Remote, reason: string): Chain {
  if (c.degraded[who]) return c;
  return { ...c, degraded: { ...c.degraded, [who]: reason } };
}

const NAME: Record<Remote, string> = { sarvam: "Sarvam", elevenlabs: "ElevenLabs", llm: "Sarvam AI" };

/** The provider pill. It reads the chain and never guesses. */
export function pillText(c: Chain, short = false): string {
  if (c.healthFailed) return "आवाज़: Browser · सर्वर से जवाब नहीं";
  if (!c.health) return "आवाज़: जाँच रहे हैं…";
  const stt = sttProvider(c);
  const tts = ttsProvider(c);
  const sttName = stt === "sarvam" ? "Sarvam" : "Browser";
  const ttsName = tts === "elevenlabs" ? "ElevenLabs" : "Browser";
  const stopped = (Object.keys(c.degraded) as Remote[]).filter((r) => r !== "llm" || !c.degraded.sarvam);
  const sttDown = stopped.includes("sarvam") && stt !== "sarvam";
  const ttsDown = stopped.includes("elevenlabs") && tts !== "elevenlabs";
  if (sttDown && ttsDown) return `Sarvam और ElevenLabs रुके, ${stt === "browser" && tts === "browser" ? "ब्राउज़र आवाज़ चल रही है" : "लिखकर जवाब दीजिए"}`;
  if (stopped.includes("elevenlabs") && tts !== "elevenlabs") return `${NAME.elevenlabs} रुका, ${tts === "browser" ? "ब्राउज़र आवाज़ चल रही है" : "सिर्फ़ कैप्शन"}`;
  if (stopped.includes("sarvam") && stt !== "sarvam") return `${NAME.sarvam} रुका, ${stt === "browser" ? "ब्राउज़र सुन रहा है" : "लिखकर जवाब दीजिए"}`;
  if (sttName === "Browser" && ttsName === "Browser") {
    if (short) return "Browser आवाज़";
    return c.health.providers.sarvam === "key not set" ? "आवाज़: Browser · Sarvam key नहीं" : "आवाज़: Browser";
  }
  return `आवाज़: ${sttName} + ${ttsName}`;
}

/** True when a remote provider is doing at least part of the voice. Drives the pill dot colour. */
export function liveRemote(c: Chain): boolean {
  return sttProvider(c) === "sarvam" || ttsProvider(c) === "elevenlabs";
}
