"use client";

// Sakshi's voice. Reads the reply's "speak" text (numbers in Hindi words); captions show "display".
//   ElevenLabs: the first sentence is requested at once and played while the rest is fetched.
//     One <audio> element for the whole tab, so its playback analyser can drive the sphere (HANDOFF §5).
//     Fixed lines (the greeting, "phir se boliye") are cached in memory for the tab.
//   Browser: speechSynthesis with an hi-IN female voice when one exists, rate 0.95.
//   None: text only, held on screen for about reading time.

import { createPlaybackAnalyser } from "@/lib/voice-sphere/audio";
import { isDegrading, PROVIDER_TIMEOUT_MS, ttsProvider } from "@/lib/voice/chain";
import { speechChunks, sentences } from "@/lib/voice/sentences";
import { BROWSER_RATE, hindiVoice, speakMs } from "./capabilities";
import { degradeProvider, getChain } from "./status";

export interface SpeakTiming {
  provider: "elevenlabs" | "browser" | "none";
  /** Time from request to the first audio byte of sentence 1 (ElevenLabs only). */
  ttsFirstByteMs?: number;
  /** Time from say() to audio starting. */
  startMs: number;
}

/** A short breath between sentences (Phase 4 A1). Never before the first, so first audio is not delayed. */
export const SENTENCE_GAP_MS = 200;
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

function fetchAudio(text: string, onFirstByte?: (ms: number) => void): Promise<Blob> {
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
      res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, slower: slowerSteps }),
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      });
    } catch (e) {
      throw new TtsFailed(e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network");
    }
    if (!res.ok) throw new TtsFailed(String(res.status));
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
  if (first) fetchAudio(first).catch(() => {});
}

export class Speaker {
  private token = 0;
  private wake: (() => void) | null = null;

  /** Stop at once (barge-in, mute, end call). */
  stop() {
    this.token++;
    if (audioEl) {
      audioEl.pause();
      audioEl.removeAttribute("src");
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    this.wake?.();
    this.wake = null;
  }

  /** Says the text. Resolves when done or stopped. onStart fires when sound (or the caption hold) begins. */
  async say(speak: string, display: string, onStart: (t: SpeakTiming) => void): Promise<SpeakTiming> {
    this.stop();
    const my = this.token;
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
      start("none");
      return timing;
    }

    if (ttsProvider(getChain()) === "elevenlabs" && audioEl) {
      // Request every chunk now: sentence 1 plays while the rest downloads.
      const pending = chunks.map((c, i) => fetchAudio(c, i === 0 ? (ms) => (timing.ttsFirstByteMs = ms) : undefined));
      pending.forEach((p) => p.catch(() => {}));
      let i = 0;
      try {
        for (; i < pending.length; i++) {
          const blob = await pending[i];
          if (!live()) return timing;
          if (i > 0) await this.sleep(SENTENCE_GAP_MS, my);
          if (!live()) return timing;
          start("elevenlabs");
          await this.playBlob(blob, my);
          if (!live()) return timing;
        }
        return timing;
      } catch (e) {
        const reason = e instanceof TtsFailed ? e.message : "play failed";
        if (reason === "503" || isDegrading(Number(reason)) || reason === "timeout" || reason === "network") degradeProvider("elevenlabs", reason);
        if (!live()) return timing;
        chunks = chunks.slice(i);
      }
    }

    const voice = ttsProvider(getChain()) === "browser" ? hindiVoice() : undefined;
    if (voice) {
      for (const [i, s] of chunks.flatMap(sentences).entries()) {
        if (i > 0) await this.sleep(SENTENCE_GAP_MS, my);
        if (!live()) return timing;
        start("browser");
        await this.utter(s, voice, my);
      }
      return timing;
    }

    // Text only: hold the caption for about reading time.
    start("none");
    await this.sleep(speakMs(display), my);
    return timing;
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
      void ctx?.resume();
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
