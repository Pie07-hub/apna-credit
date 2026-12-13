"use client";

// One listening turn. Silence after speech ends it: 700 to 1200 ms by the answer expected (Phase 5.1 A2),
// 3 s when the words so far end on "और", "तो" and the like; 15 s is the maximum (brief 4.2).
//   Sarvam: MediaRecorder on the call's mic stream, silence from an AnalyserNode RMS, then POST /api/stt.
//   Browser: Web Speech hi-IN with interim results for live captions.
// No audio is kept: the recording is sent once and dropped.

import { apiFetch } from "@/components/net/session";
import { endsOpen } from "@/lib/dialogue/answers";
import { isDegrading, PROVIDER_TIMEOUT_MS } from "@/lib/voice/chain";
import { endForNoSpeech, hallVadInit, hallVadStep, isTurnSpeech, listenVadInit, listenVadStep, MIN_TURN_SPEECH_MS, START_RUN_MS } from "@/lib/voice/turn";
import { speechRecognitionCtor } from "./capabilities";

/** Default silence wait when the caller gives none (no question pending). See silenceMsFor. */
export const SILENCE_MS = 1200;
export const MAX_TURN_MS = 15_000;
/** Phase 4.3: words so far end on "और", "तो" or "मतलब", so the user is still talking: wait longer. */
export const OPEN_SILENCE_MS = 3000;

export interface Heard {
  text: string;
  /** Upload plus transcription time (Sarvam only). */
  sttMs?: number;
  /** Speech heard in the recording (Sarvam only), for the not-a-turn check. */
  speechMs?: number;
  /** The silence wait that ended this turn. */
  endWaitMs?: number;
  /** performance.now() when the turn ended (silence wait over, or a tap). */
  endedAt?: number;
}

export interface ListenOpts {
  /** Silence that ends the turn (Phase 5.1 A2). */
  silenceMs?: number;
  /** Called once when the turn ends, before transcription: starts the filler clock (A3). */
  onEnd?: (info: { at: number; speechMs?: number }) => void;
  /** Finale fix: the mic level, so the browser path drops noise-only turns too. */
  analyser?: AnalyserNode | null;
  /** Finale F1 (Sarvam): continuous speech needed to start a turn (250 ms at a yes/no question). */
  startRunMs?: number;
}

/** A provider failure the chain should act on. */
export class VoiceError extends Error {
  constructor(
    readonly kind: "degrade" | "denied" | "miss",
    readonly reason: string,
  ) {
    super(reason);
  }
}

export interface Capture {
  result: Promise<Heard>;
  /** Standby recordings only: the user started talking over Sakshi; count from now. */
  activate?: () => void;
  /** End the turn now and use what was heard. */
  finish(): void;
  /** Drop the turn (mute, barge-in, end call). result resolves with empty text. */
  abort(): void;
}

// ---------- Web Speech ----------

export function listenBrowser(onInterim: (t: string) => void, opts: ListenOpts = {}): Capture {
  const silenceMs = opts.silenceMs ?? SILENCE_MS;
  let usedWait = silenceMs;
  const Ctor = speechRecognitionCtor();
  if (!Ctor) return failed(new VoiceError("degrade", "no Web Speech"));
  let finalText = "";
  let interim = "";
  let heard = false;
  let lastAt = Date.now();
  let done = false;
  let aborted = false;
  const deadline = Date.now() + MAX_TURN_MS;
  const turnStart = Date.now();
  let rec: ReturnType<typeof make> | null = null;
  // Finale fix: with the mic level, a turn needs 300 ms of speech above the hall's background.
  const an = opts.analyser ?? null;
  const lvl = an ? new Float32Array(an.fftSize) : null;
  let vad = hallVadInit(SPEECH_RMS, SILENCE_RMS);
  let resolve!: (h: Heard) => void;
  let reject!: (e: Error) => void;
  const result = new Promise<Heard>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  const finish = () => {
    if (done) return;
    done = true;
    clearInterval(tick);
    try {
      rec?.abort();
    } catch {}
    const endedAt = performance.now();
    const speechMs = an ? vad.speechMs : undefined;
    const noise = speechMs !== undefined && !isTurnSpeech(speechMs);
    if (!aborted && !noise) opts.onEnd?.({ at: endedAt, speechMs });
    resolve({ text: aborted || noise ? "" : `${finalText} ${interim}`.replace(/\s+/g, " ").trim(), endWaitMs: usedWait, endedAt, speechMs });
  };

  function make() {
    const r = new Ctor!();
    r.lang = "hi-IN";
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let fin = "";
      let mid = "";
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += ` ${t}`;
        else mid += ` ${t}`;
      }
      finalText = fin.trim();
      interim = mid.trim();
      if (finalText || interim) {
        heard = true;
        lastAt = Date.now();
        onInterim(`${finalText} ${interim}`.trim());
      }
    };
    r.onerror = (e) => {
      if (done) return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        done = true;
        clearInterval(tick);
        reject(new VoiceError("denied", e.error));
      } else if (e.error === "network" || e.error === "audio-capture" || e.error === "language-not-supported") {
        done = true;
        clearInterval(tick);
        reject(new VoiceError("degrade", e.error));
      }
      // "no-speech" and "aborted" end the session; onend decides what next.
    };
    r.onend = () => {
      if (done) return;
      // Chrome ends a session on its own after a pause. Keep listening until speech or the 15 s cap.
      if (!heard && Date.now() < deadline - 500) {
        rec = make();
        try {
          rec.start();
          return;
        } catch {}
      }
      finish();
    };
    return r;
  }

  const tick = setInterval(() => {
    if (done) return;
    if (an && lvl) {
      an.getFloatTimeDomainData(lvl);
      let sum = 0;
      for (const v of lvl) sum += v * v;
      vad = hallVadStep(vad, Math.sqrt(sum / lvl.length), 100, SPEECH_RMS, SILENCE_RMS).state;
    }
    const wait = endsOpen(`${finalText} ${interim}`) ? OPEN_SILENCE_MS : silenceMs;
    usedWait = wait;
    // Phase 5.3 (I-2): nothing heard for 8 s ends the turn early.
    if ((heard && Date.now() - lastAt >= wait) || Date.now() >= deadline || endForNoSpeech(Date.now() - turnStart, heard)) finish();
  }, 100);

  rec = make();
  try {
    rec.start();
  } catch (e) {
    clearInterval(tick);
    return failed(new VoiceError("degrade", String(e)));
  }
  return {
    result,
    finish,
    abort: () => {
      aborted = true;
      finish();
    },
  };
}

// ---------- Sarvam (recorded) ----------

const SPEECH_RMS = 0.03;
const SILENCE_RMS = 0.015;
/** Finale fix: 300 ms of speech above the hall's threshold before a recording is a turn. */
const MIN_SPEECH_MS = MIN_TURN_SPEECH_MS;

/** Safari and every iPhone browser (all WebKit): their native recorder is AAC in MP4, which Sarvam accepts. */
const isWebKit = () => typeof navigator !== "undefined" && /Apple/.test(navigator.vendor) && !/CriOS|Chrome|Chromium/.test(navigator.userAgent);

function pickMime(): string | undefined {
  const order = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  if (isWebKit()) order.unshift("audio/mp4");
  for (const m of order) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return undefined;
}

/**
 * standby: record while Sakshi speaks, without ending on silence, so a barge-in keeps the user's first
 * words (pre-roll). activate() turns it into a normal turn. Recordings stay under Sarvam's 30 s limit.
 */
export function listenSarvam(stream: MediaStream, analyser: AnalyserNode | null, opts: ListenOpts & { standby?: boolean } = {}): Capture {
  const silenceMs = opts.silenceMs ?? SILENCE_MS;
  let endedAt = 0;
  const mime = pickMime();
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  } catch (e) {
    return failed(new VoiceError("degrade", `MediaRecorder: ${String(e)}`));
  }
  const chunks: Blob[] = [];
  let aborted = false;
  let stopped = false;
  let speechMs = 0;
  // Finale F1: a turn starts only on continuous speech; the background is tracked all along; the turn
  // ends on the caller's own silence, whatever the hall does.
  let lv = listenVadInit();
  const vadOpts = { speechRms: SPEECH_RMS, silenceRms: SILENCE_RMS, startRunMs: opts.startRunMs ?? START_RUN_MS, silenceMs };
  let armed = !opts.standby;
  let startAt = Date.now();
  const recStart = Date.now();
  const buf = analyser ? new Float32Array(analyser.fftSize) : null;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(tick);
    if (rec.state !== "inactive") rec.stop();
  };

  const tick = setInterval(() => {
    const now = Date.now();
    if (now - recStart >= 25_000) return stop();
    if (!armed) return;
    if (now - startAt >= MAX_TURN_MS) return stop();
    // Phase 5.3 (I-2): nothing heard for 8 s ends the turn early.
    if (endForNoSpeech(now - startAt, lv.started)) return stop();
    if (!analyser || !buf) return;
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const rms = Math.sqrt(sum / buf.length);
    const r = listenVadStep(lv, rms, 50, vadOpts);
    lv = r.state;
    speechMs = Math.max(speechMs, lv.speechMs);
    if (r.ended) stop();
  }, 50);

  const result = new Promise<Heard>((resolve, reject) => {
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      endedAt = performance.now();
      // No continuous speech: an empty turn, never sent to speech to text.
      if (aborted || !lv.started) return resolve({ text: "", speechMs, endedAt });
      opts.onEnd?.({ at: endedAt, speechMs });
      const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
      const form = new FormData();
      form.append("audio", blob, blob.type.includes("mp4") ? "turn.m4a" : "turn.webm");
      const t0 = performance.now();
      let res: Response;
      try {
        res = await apiFetch("/api/stt", { method: "POST", body: form, signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS) });
      } catch (e) {
        return reject(new VoiceError("degrade", e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network"));
      }
      if (res.ok) {
        const body = (await res.json().catch(() => ({}))) as { text?: string };
        return resolve({ text: (body.text ?? "").trim(), sttMs: Math.round(performance.now() - t0), speechMs, endWaitMs: silenceMs, endedAt });
      }
      if (res.status === 503 || isDegrading(res.status)) return reject(new VoiceError("degrade", String(res.status)));
      resolve({ text: "", sttMs: Math.round(performance.now() - t0), speechMs, endWaitMs: silenceMs, endedAt });
    };
  });
  rec.start(250);
  return {
    result,
    activate: () => {
      armed = true;
      startAt = Date.now();
      // The detector already heard about 250 ms of speech.
      speechMs = Math.max(speechMs, MIN_SPEECH_MS);
      lv = { ...lv, started: true, speechMs, voiceSum: SPEECH_RMS * 2, voiceN: 1 };
    },
    finish: stop,
    abort: () => {
      aborted = true;
      stop();
    },
  };
}

function failed(e: Error): Capture {
  const result = Promise.reject(e);
  result.catch(() => {});
  return { result, finish() {}, abort() {} };
}
