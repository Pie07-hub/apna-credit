"use client";

// Sakshi's voice. Reads the reply's "speak" text (numbers in Hindi words); captions show "display".
//   ElevenLabs: the first sentence is requested at once and played while the rest is fetched.
//     One <audio> element for the whole tab, so its playback analyser can drive the sphere (HANDOFF §5).
//     Fixed lines (the greeting, "phir se boliye") are cached in memory for the tab.
//   Browser: speechSynthesis with an hi-IN female voice when one exists, rate 0.95.
//   None: text only, held on screen for about reading time.

import { apiFetch } from "@/components/net/session";
import { createPlaybackAnalyser } from "@/lib/voice-sphere/audio";
import { isDegrading, PROVIDER_TIMEOUT_MS, ttsProvider } from "@/lib/voice/chain";
import { speechChunks, sentences } from "@/lib/voice/sentences";
import { cachePlan, type VoiceManifest } from "@/lib/voice/voice-cache";
import { BROWSER_RATE, hindiVoice, speakMs } from "./capabilities";
import { FILLER_MAX_MS, playWithRetry, SPEAK_START_MS, speakStalled, voiceErrorKind } from "@/lib/voice/turn";
import { reportVoiceError } from "./report";
import { degradeProvider, getChain } from "./status";

export interface SpeakTiming {
  provider: "elevenlabs" | "browser" | "none";
  /** The first chunk came from the pre-rendered static cache (Phase 5.1 A4). */
  cache?: boolean;
  /** Output wake-up plus LEAD_MS before the first sound. */
  leadMs?: number;
  /** Time from request to the first audio byte of sentence 1 (ElevenLabs only). */
  ttsFirstByteMs?: number;
  /** Time from say() to audio starting. */
  startMs: number;
}

/** A short breath between sentences (Phase 4 A1). Never before the first, so first audio is not delayed. */
export const SENTENCE_GAP_MS = 200;
/**
 * Silence before the first sentence of a reply (Phase 4.1 A2.6). ElevenLabs starts speaking about 50 ms
 * into the file, so an output that is still waking (AudioContext resume, Bluetooth headphones) clipped
 * the start of "नमस्ते". We wait for the context to run, then leave this much room.
 */
export const LEAD_MS = 150;
/** Fade on interruption, so she stops at once without a click. */
const FADE_MS = 60;
const CACHE_MAX = 40;
const cache = new Map<string, Promise<Blob>>();

let audioEl: HTMLAudioElement | null = null;
let ctx: AudioContext | null = null;
let playback: AnalyserNode | null = null;

/** Call inside the tap that starts a call: browsers only allow audio after a user gesture. */
export function primeAudio() {
  if (typeof window === "undefined") return;
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.preload = "auto";
  }
  try {
    ctx ??= new AudioContext();
    if (!playback) playback = createPlaybackAnalyser(audioEl, ctx).analyser;
    void ctx.resume();
  } catch {
    // No Web Audio: audio still plays through the element, the sphere just uses its own rhythm.
  }
}

/** The TTS analyser while ElevenLabs audio plays. Browser speechSynthesis exposes none. */
export function playbackAnalyser(): AnalyserNode | null {
  return playback;
}

class TtsFailed extends Error {}

/** "धीरे बोलिए" steps for the rest of the call. */
let slowerSteps = 0;
export function speakSlower() {
  slowerSteps = Math.min(3, slowerSteps + 1);
  cache.clear();
}
export function resetPace() {
  if (slowerSteps) cache.clear();
  slowerSteps = 0;
}

// ---------- Pre-rendered fixed lines (Phase 5.1 A4) ----------

let manifest: VoiceManifest | null = null;
let manifestLoad: Promise<void> | null = null;

/** Loads /voice/manifest.json once per tab. Cheap: a static file. */
export function loadVoiceManifest(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  manifestLoad ??= fetch("/voice/manifest.json")
    .then((r) => (r.ok ? (r.json() as Promise<VoiceManifest>) : null))
    .then((m) => {
      manifest = m && m.version === 1 && m.lines ? m : null;
    })
    .catch(() => {});
  return manifestLoad;
}

/**
 * The static files are Sakshi's ElevenLabs voice: use them only while ElevenLabs is the voice and the
 * server says they match it (health.voiceCache), so voices never mix, and never once "धीरे बोलिए" slowed her.
 */
function cacheUsable(): boolean {
  const c = getChain();
  const n = (c.health as { voiceCache?: number } | null)?.voiceCache ?? 0;
  return !!manifest && n > 0 && slowerSteps === 0 && ttsProvider(c) === "elevenlabs";
}

/** Static files for this chunk, or null to ask /api/tts. Exported for tests. */
export function staticPlan(chunk: string): string[] | null {
  return cacheUsable() ? cachePlan(manifest, chunk) : null;
}

const staticBlobs = new Map<string, Promise<Blob>>();
function fetchStatic(urls: string[]): Promise<Blob> {
  const one = (u: string) => {
    let p = staticBlobs.get(u);
    if (!p) {
      // Finale A1: a static file on slow venue Wi-Fi must never hold a reply for ever.
      p = fetch(u, { signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS) }).then((r) => (r.ok ? r.blob() : Promise.reject(new TtsFailed("static"))));
      staticBlobs.set(u, p);
      p.catch(() => staticBlobs.delete(u));
    }
    return p;
  };
  // MP3 frames concatenate cleanly, so a chunk made of cached sentences plays as one file.
  return Promise.all(urls.map(one)).then((bs) => (bs.length === 1 ? bs[0] : new Blob(bs, { type: "audio/mpeg" })));
}

function fetchAudio(text: string, onFirstByte?: (ms: number) => void, signal?: AbortSignal): Promise<Blob> {
  const hit = cache.get(text);
  if (hit) {
    onFirstByte?.(0);
    cache.delete(text);
    cache.set(text, hit);
    return hit;
  }
  const t0 = performance.now();
  const p = (async () => {
    let res: Response;
    try {
      res = await apiFetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, slower: slowerSteps }),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(PROVIDER_TIMEOUT_MS)]) : AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      });
    } catch (e) {
      if (signal?.aborted) throw new TtsFailed("cancelled");
      throw new TtsFailed(e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network");
    }
    if (!res.ok) {
      // Phase 5.1 D: over the daily voice budget. The rest of this call quietly uses the browser voice.
      if (res.status === 429 && ((await res.json().catch(() => ({}))) as { error?: string }).error === "budget") throw new TtsFailed("budget");
      throw new TtsFailed(String(res.status));
    }
    onFirstByte?.(Math.round(performance.now() - t0));
    return res.blob();
  })();
  cache.set(text, p);
  p.catch(() => cache.delete(text));
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
  return p;
}

/** Warm the cache for a fixed line (for example the Call start greeting). */
export function prefetchSpeech(text: string) {
  if (ttsProvider(getChain()) !== "elevenlabs") return;
  const first = speechChunks(text)[0];
  if (!first) return;
  void loadVoiceManifest().then(() => {
    const plan = staticPlan(first);
    if (plan) fetchStatic(plan).catch(() => {});
    else fetchAudio(first).catch(() => {});
  });
}

/** Wait until the audio output is really running (it may still be resuming after the tap). */
async function outputReady() {
  if (!ctx || ctx.state === "running") return;
  try {
    await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 500))]);
  } catch {}
}

export class Speaker {
  private token = 0;
  private wake: (() => void) | null = null;
  private abort: AbortController | null = null;
  /** When the current sentence started playing (for the barge-in detector's ignore window). */
  sentenceStartedAt = 0;
  private filler: Promise<void> | null = null;
  private fillerStop: (() => void) | null = null;

  /** A filler ("जी।") is playing. Never shown, never in the transcript, never a barge-in. */
  get fillerPlaying(): boolean {
    return !!this.filler;
  }

  /**
   * Phase 5.1 A3: a short cached acknowledgment while the reply is still being made. Static file only
   * (no provider call); returns false when it cannot play. say() lets it finish before the reply starts.
   */
  playFiller(text: string): boolean {
    const plan = staticPlan(text);
    if (!plan || !audioEl || this.filler || !audioEl.paused) return false;
    const a = audioEl;
    this.filler = new Promise<void>((resolve) => {
      const done = () => {
        a.onended = a.onerror = null;
        this.fillerStop = null;
        this.filler = null;
        resolve();
      };
      this.fillerStop = () => {
        a.pause();
        a.removeAttribute("src");
        done();
      };
      a.onended = done;
      a.onerror = done;
      a.src = plan[0];
      a.volume = 1;
      a.play().catch(done);
    });
    return true;
  }

  /** Stop (barge-in, mute, end call). With fade, the voice ramps down over 60 ms instead of cutting. */
  stop(fade = false, keepFiller = false) {
    this.token++;
    this.abort?.abort();
    this.abort = null;
    if (!keepFiller) this.fillerStop?.();
    if (audioEl && !this.filler) {
      const a = audioEl;
      if (fade && !a.paused) {
        const v0 = a.volume;
        const t0 = performance.now();
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / FADE_MS);
          a.volume = v0 * (1 - k);
          if (k < 1) requestAnimationFrame(step);
          else {
            a.pause();
            a.removeAttribute("src");
            a.volume = v0;
          }
        };
        requestAnimationFrame(step);
      } else {
        a.pause();
        a.removeAttribute("src");
      }
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    this.wake?.();
    this.wake = null;
  }

  /**
   * Says the text. Resolves when done or stopped. onStart fires when sound (or the caption hold) begins.
   * Finale A1: if no sound has started within 6 s, the browser voice says this line instead (this line
   * only; the next line tries the main voice again), so a stalled fetch or player never hangs the call.
   */
  async say(speak: string, display: string, onStart: (t: SpeakTiming) => void, opts: { live?: boolean } = {}): Promise<SpeakTiming> {
    this.stop(false, true);
    const my = this.token;
    const t0 = performance.now();
    let started = false;
    const run = this.sayOnce(speak, display, (t) => ((started = true), onStart(t)), my, false, !!opts.live);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stalled = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(speakStalled(started, performance.now() - t0)), SPEAK_START_MS);
      void run.finally(() => resolve(false));
    });
    const stall = await stalled;
    clearTimeout(timer);
    if (!stall || my !== this.token) return run;
    reportVoiceError("tts-timeout", performance.now() - t0);
    this.stop();
    return this.sayOnce(speak, display, onStart, this.token, true);
  }

  /** live: never the static cache (English mode, Finale): every chunk from /api/tts. */
  private async sayOnce(speak: string, display: string, onStart: (t: SpeakTiming) => void, my: number, browserOnly: boolean, liveOnly = false): Promise<SpeakTiming> {
    const t0 = performance.now();
    const live = () => my === this.token;
    let started = false;
    const timing: SpeakTiming = { provider: "none", startMs: 0 };
    const start = (provider: SpeakTiming["provider"]) => {
      if (started) return;
      started = true;
      timing.provider = provider;
      timing.startMs = Math.round(performance.now() - t0);
      onStart(timing);
    };

    let chunks = speechChunks(speak);
    if (!chunks.length) {
      if (browserOnly) return (start("none"), timing);
      await this.afterFiller(my);
      start("none");
      return timing;
    }

    if (!browserOnly && ttsProvider(getChain()) === "elevenlabs" && audioEl) {
      // Request every chunk now: sentence 1 plays while the rest downloads. An interruption cancels them.
      // Fixed lines come from the static cache (no credits, no wait); the rest from /api/tts.
      this.abort = new AbortController();
      const sig = this.abort.signal;
      const pending = chunks.map((c, i) => {
        const plan = liveOnly ? null : staticPlan(c);
        if (i === 0) timing.cache = !!plan;
        if (plan) {
          if (i === 0) timing.ttsFirstByteMs = 0;
          return fetchStatic(plan);
        }
        return fetchAudio(c, i === 0 ? (ms) => (timing.ttsFirstByteMs = ms) : undefined, sig);
      });
      pending.forEach((p) => p.catch(() => {}));
      let i = 0;
      try {
        for (; i < pending.length; i++) {
          const blob = await pending[i];
          if (!live()) return timing;
          if (i > 0) await this.sleep(SENTENCE_GAP_MS, my);
          else {
            await this.afterFiller(my);
            if (!live()) return timing;
            const l0 = performance.now();
            await outputReady();
            await this.sleep(LEAD_MS, my);
            timing.leadMs = Math.round(performance.now() - l0);
          }
          if (!live()) return timing;
          start("elevenlabs");
          this.sentenceStartedAt = performance.now();
          // Finale Part D: a sentence whose play() fails is played once more before any fallback.
          await playWithRetry(
            () => this.playBlob(blob, my),
            () => reportVoiceError("play-failed", performance.now() - t0),
            async () => {
              await outputReady();
              await this.sleep(LEAD_MS, my);
            },
          );
          if (!live()) return timing;
        }
        return timing;
      } catch (e) {
        const reason = e instanceof TtsFailed ? e.message : "play failed";
        if (reason === "cancelled" || !live()) return timing;
        reportVoiceError(voiceErrorKind("tts", reason), performance.now() - t0);
        if (reason === "503" || reason === "budget" || isDegrading(Number(reason)) || reason === "timeout" || reason === "network")
          degradeProvider("elevenlabs", reason);
        if (!live()) return timing;
        chunks = chunks.slice(i);
      }
    }

    if (!browserOnly) await this.afterFiller(my);
    if (!live()) return timing;
    const voice = browserOnly || ttsProvider(getChain()) === "browser" ? hindiVoice() : undefined;
    if (voice) {
      for (const [i, s] of chunks.flatMap(sentences).entries()) {
        if (i > 0) await this.sleep(SENTENCE_GAP_MS, my);
        if (!live()) return timing;
        start("browser");
        this.sentenceStartedAt = performance.now();
        await this.utter(s, voice, my);
      }
      return timing;
    }

    // Text only: hold the caption for about reading time.
    start("none");
    this.sentenceStartedAt = performance.now();
    await this.sleep(speakMs(display), my);
    return timing;
  }

  /** Let a playing filler finish (it is under a second) before the reply's first sound. */
  private async afterFiller(my: number) {
    if (!this.filler || my !== this.token) return;
    // Finale A1: a filler whose file stalls must not hold the reply: stop it after 1.5 s.
    const f = this.filler;
    const cap = setTimeout(() => this.filler === f && this.fillerStop?.(), FILLER_MAX_MS);
    await f;
    clearTimeout(cap);
  }

  private playBlob(blob: Blob, my: number): Promise<void> {
    const a = audioEl!;
    const url = URL.createObjectURL(blob);
    return new Promise<void>((resolve, reject) => {
      const done = () => {
        a.onended = a.onerror = null;
        URL.revokeObjectURL(url);
        this.wake = null;
        resolve();
      };
      this.wake = done;
      a.onended = done;
      a.onerror = () => {
        a.onended = a.onerror = null;
        URL.revokeObjectURL(url);
        this.wake = null;
        reject(new TtsFailed("play failed"));
      };
      a.src = url;
      if (my !== this.token) return done();
      a.volume = 1;
      a.play().catch(() => {
        a.onended = a.onerror = null;
        URL.revokeObjectURL(url);
        this.wake = null;
        reject(new TtsFailed("play failed"));
      });
    });
  }

  private utter(text: string, voice: SpeechSynthesisVoice, my: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang || "hi-IN";
      u.rate = Math.max(0.8, BROWSER_RATE - 0.04 * slowerSteps);
      // Chrome sometimes never fires onend; do not let a lost event stall the call.
      const guard = setTimeout(finish, speakMs(text) * 2 + 2500);
      function finish() {
        clearTimeout(guard);
        resolve();
      }
      u.onend = finish;
      u.onerror = finish;
      this.wake = finish;
      if (my !== this.token) return finish();
      window.speechSynthesis.speak(u);
    });
  }

  private sleep(ms: number, my: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      this.wake = () => {
        clearTimeout(t);
        resolve();
      };
      if (my !== this.token) this.wake();
    });
  }
}
