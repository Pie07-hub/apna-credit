"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { answerType, newSession, step, type Ask, type Input, type Reply, type Session, type StepResult } from "@/lib/dialogue";
import { formatINR } from "@/lib/finance";
import { createMicAnalyser } from "@/lib/voice-sphere/audio";
import { isDegrading, llmAvailable, PROVIDER_TIMEOUT_MS, sttProvider } from "@/lib/voice/chain";
import { safeCaption } from "@/lib/voice/caption";
import { canonicalText, isLlmAsk, llmOverrides, validateUnderstood, wantsSecondOpinion, type Understood } from "@/lib/voice/understand";
import { rmsOf, vadInit, vadStep } from "@/lib/voice/vad";
import { listenBrowser, listenSarvam, VoiceError, type Capture } from "./voice/listen";
import { playbackAnalyser, primeAudio, resetPace, Speaker, speakSlower, type SpeakTiming } from "./voice/speaker";
import { degradeProvider, getChain } from "./voice/status";
import { saveResult } from "./saved";

export type Item =
  | { id: number; who: "user"; text: string; via: "text" | "voice" }
  | { id: number; who: "app"; reply: Reply; batch: number; cut?: boolean };
export type AppItem = Extract<Item, { who: "app" }>;

/** thinking: working on a reply (shown only after THINK_SHOW_MS). speaking: Sakshi talks. listening: the mic is open, or typing is awaited. */
export type TurnState = "idle" | "thinking" | "speaking" | "listening";

/** Show the thinking state only when a reply takes longer than this (design v4.1 A). */
export const THINK_SHOW_MS = 300;

/**
 * "voice": hands-free listening. "text": the Fallback screen, only when voice input is impossible (mic denied,
 * or no speech-to-text in this browser). Misunderstandings and passing voice errors never switch to text
 * (Phase 4.2 C3): the mic reopens on the next turn and a text box shows as an extra after two failures.
 */
export type InputMode = "voice" | "text";
export type TextReason = "denied" | "unsupported";

interface Mic {
  stream: MediaStream;
  analyser: AnalyserNode | null;
  stop: () => void;
}

/** Per-turn timings, logged in development only. */
interface TurnTiming {
  via: "voice" | "text";
  stt?: string;
  sttMs?: number;
  understandMs?: number;
  tts?: SpeakTiming["provider"];
  ttsFirstByteMs?: number;
  /** End of the user's turn to Sakshi's first sound. */
  toFirstAudioMs?: number;
}

const DEV = process.env.NODE_ENV === "development";

/** How long the first listen waits for an answer to the mic permission prompt. */
const MIC_WAIT_MS = 8000;

/**
 * One call, in browser memory only. Every turn goes through the pure lib/dialogue reducer; the UI never
 * computes or rewrites a number. The voice loop: Sakshi speaks, then (hands-free on the call screen)
 * listening starts by itself; 1.5 s of silence ends the user's turn. Barge-in only by a tap.
 */
export function useConversation() {
  const [session, setSession] = useState<Session>(() => newSession());
  const sessionRef = useRef<Session>(session);
  const [items, setItems] = useState<Item[]>([]);
  const [turn, setTurnState] = useState<TurnState>("idle");
  const turnRef = useRef<TurnState>("idle");
  const [batch, setBatch] = useState(0);
  const [listened, setListened] = useState(false);
  const [interim, setInterim] = useState("");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [muted, setMutedState] = useState(false);
  const [inputMode, setInputModeState] = useState<InputMode>("voice");
  const [textReason, setTextReason] = useState<TextReason>("unsupported");
  /** Two voice failures in a row: a text box shows under the mic as an extra option. */
  const [textAssist, setTextAssist] = useState(false);

  const batchRef = useRef(0);
  const nextId = useRef(1);
  const token = useRef(0);
  const live = useRef(false);
  const handsFree = useRef(false);
  const mutedRef = useRef(false);
  const inputRef = useRef<InputMode>("voice");
  /** Voice failures in a row (provider errors, not misunderstandings). Reset by a turn that was heard. */
  const voiceFails = useRef(0);
  const sarvamFails = useRef(0);
  const speaker = useRef<Speaker | null>(null);
  const capture = useRef<Capture | null>(null);
  const mic = useRef<Promise<Mic | null> | null>(null);
  const micNow = useRef<Mic | null>(null);
  const listenFn = useRef<() => void>(() => {});
  const farewell = useRef<(() => void) | null>(null);
  /** Barge-in: the detector loop and the standby recording while Sakshi speaks (Phase 4.1 A2.7). */
  const watch = useRef<ReturnType<typeof setInterval> | null>(null);
  const standby = useRef<Capture | null>(null);
  const interruptFn = useRef<(voice: boolean) => void>(() => {});

  const setTurn = (t: TurnState) => {
    turnRef.current = t;
    setTurnState(t);
  };
  const setInputMode = (m: InputMode, reason: TextReason = "unsupported") => {
    inputRef.current = m;
    setInputModeState(m);
    if (m === "text") setTextReason(reason);
  };
  const voiceFailed = (why: string) => {
    voiceFails.current++;
    if (DEV) console.warn(`[voice] listening failed (${voiceFails.current} in a row): ${why}`);
    if (voiceFails.current >= 2) setTextAssist(true);
  };
  const voiceHeard = () => {
    voiceFails.current = 0;
    sarvamFails.current = 0;
    setTextAssist(false);
  };
  const say = () => (speaker.current ??= new Speaker());

  const stopCapture = () => {
    if (!capture.current) return;
    token.current++;
    capture.current.abort();
    capture.current = null;
    setInterim("");
  };

  const stopWatch = (keepStandby = false) => {
    if (watch.current) clearInterval(watch.current);
    watch.current = null;
    if (!keepStandby) standby.current?.abort();
    if (!keepStandby) standby.current = null;
  };

  /** While Sakshi speaks: a voice-activity detector on the open mic. Headphones keep her out of it. */
  const startWatch = (my: number) => {
    stopWatch();
    const m = micNow.current;
    // The greeting can start before the mic is granted: start watching as soon as it is.
    if (!m && mic.current) {
      void mic.current.then(() => my === token.current && micNow.current && startWatch(my));
      return;
    }
    const health = getChain().health as { bargeIn?: boolean } | null;
    if (!m?.analyser || health?.bargeIn === false || inputRef.current !== "voice" || mutedRef.current || !live.current) return;
    // Sarvam: record from now, so the user's first words survive as pre-roll.
    if (sttProvider(getChain()) === "sarvam") standby.current = listenSarvam(m.stream, m.analyser, { standby: true });
    standby.current?.result.catch(() => {});
    const buf = new Float32Array(m.analyser.fftSize);
    let vs = vadInit();
    let last = 0;
    watch.current = setInterval(() => {
      if (my !== token.current) return stopWatch();
      m.analyser!.getFloatTimeDomainData(buf);
      const now = performance.now();
      last ||= now;
      const since = now - (speaker.current?.sentenceStartedAt ?? 0);
      const r = vadStep(vs, rmsOf(buf), now - last, since);
      vs = r.state;
      last = now;
      if (r.fire) interruptFn.current(true);
    }, 30);
  };

  const stopMic = () => {
    micNow.current?.stop();
    micNow.current = null;
    mic.current = null;
  };

  useEffect(
    () => () => {
      token.current++;
      speaker.current?.stop();
      capture.current?.abort();
      stopMic();
    },
    [],
  );

  /** After Sakshi finishes: listen (hands-free), wait for typing (Fallback), or rest. */
  const afterSpeaking = () => {
    setAnalyser(null);
    if (!live.current) return setTurn("idle");
    const s = sessionRef.current;
    if (s.phase === "CLOSE" && !s.ask) return setTurn("idle");
    if (inputRef.current === "text") return setTurn("listening");
    if (handsFree.current && !mutedRef.current) return listenFn.current();
    setTurn("idle");
  };

  /** greeting: the call's opening line always plays in full; only a tap stops it (Phase 4.2 C5). */
  const speakReplies = async (replies: Reply[], my: number, t: TurnTiming, t0: number, greeting = false) => {
    if (!replies.length) return afterSpeaking();
    if (replies.some((r) => r.slower)) speakSlower();
    const think = setTimeout(() => my === token.current && setTurn("thinking"), THINK_SHOW_MS);
    const speak = replies.map((r) => r.speak).join(" ");
    const display = replies.map((r) => r.display).join(" ");
    await say().say(speak, display, (st) => {
      clearTimeout(think);
      if (my !== token.current) return;
      setTurn("speaking");
      setAnalyser(st.provider === "elevenlabs" ? playbackAnalyser() : null);
      if (!greeting) startWatch(my);
      if (DEV) {
        Object.assign(t, { tts: st.provider, ttsFirstByteMs: st.ttsFirstByteMs, toFirstAudioMs: Math.round(performance.now() - t0) });
        console.info("[voice turn]", t);
        const w = window as unknown as { __apnaTimings?: TurnTiming[] };
        (w.__apnaTimings ??= []).push(t);
      }
    });
    clearTimeout(think);
    if (my !== token.current) return;
    stopWatch();
    setListened(true);
    // After the goodbye the call ends; the mic is not reopened.
    if (replies.some((r) => r.endCall)) {
      setAnalyser(null);
      return farewell.current?.();
    }
    afterSpeaking();
  };

  const apply = (prev: Session, input: Input, res: StepResult, via: "text" | "voice") => {
    sessionRef.current = res.session;
    if (input.type === "start") {
      setListened(false);
      setItems([]);
      batchRef.current = 0;
      setBatch(0);
    }
    // Show what the machine stored for the user turn: sensitive numbers are already removed.
    const added = res.session.history.slice(input.type === "start" ? 0 : prev.history.length);
    const userText = input.type === "keypad" ? formatINR(input.value) : added.find((x) => x.who === "user")?.display;
    if (userText) setItems((xs) => [...xs, { id: nextId.current++, who: "user", text: userText, via }]);
    const nb = ++batchRef.current;
    // "हाँ, सेव करें": the summary goes to this phone's storage, nothing else (Phase 4.2 C7).
    for (const r of res.replies) if (r.save) saveResult(r.save);
    const appItems = res.replies.map((reply) => ({ id: nextId.current++, who: "app" as const, reply, batch: nb }));
    setItems((xs) => [...xs, ...appItems]);
    setBatch(nb);
    setSession(res.session);
  };

  const send = useCallback(async (input: Input, via: "text" | "voice" = "text", t: TurnTiming = { via }) => {
    const my = ++token.current;
    const t0 = performance.now();
    capture.current?.abort();
    capture.current = null;
    setInterim("");
    say().stop();
    const prev = input.type === "start" ? newSession() : sessionRef.current;
    let res = step(prev, input);

    // Rules first, always. Only a miss on a slot question may ask the LLM helper, once.
    if (res.missed && input.type === "text" && input.text.trim() && isLlmAsk(res.missed) && llmAvailable(getChain())) {
      const think = setTimeout(() => my === token.current && setTurn("thinking"), THINK_SHOW_MS);
      const u0 = performance.now();
      const u = await understandRemote(input.text, res.missed, prev);
      clearTimeout(think);
      t.understandMs = Math.round(performance.now() - u0);
      if (my !== token.current) return;
      const canon = u && canonicalText(res.missed, u);
      if (canon) {
        const again = step(prev, { type: "text", text: canon, shown: input.text });
        if (!again.missed) res = again;
      }
    } else if (
      input.type === "text" &&
      prev.ask &&
      isLlmAsk(prev.ask) &&
      llmAvailable(getChain()) &&
      wantsSecondOpinion(input.text, answerType(prev.ask))
    ) {
      // Phase 4.3: long or tricky turns get a second reading even when the rules found something.
      // Within the same 6 s cap; on a timeout the rules' reading stands.
      const think = setTimeout(() => my === token.current && setTurn("thinking"), THINK_SHOW_MS);
      const u0 = performance.now();
      const u = await understandRemote(input.text, prev.ask, prev);
      clearTimeout(think);
      t.understandMs = Math.round(performance.now() - u0);
      if (my !== token.current) return;
      const canon = u && canonicalText(prev.ask, u);
      const moved = res.session.ask !== prev.ask || res.session.door !== prev.door;
      if (canon && llmOverrides(u, !!res.session.lastSet?.length, moved)) {
        const again = step(prev, { type: "text", text: canon, shown: input.text });
        if (!again.missed) res = again;
        if (DEV) console.info("[understand] second opinion", u?.intent, again.missed ? "ignored" : "used");
      }
    }

    apply(prev, input, res, via);
    // A misunderstanding is not a voice failure: Sakshi rephrases with chips and the mic stays open (C3).
    await speakReplies(res.replies, my, t, t0, input.type === "start");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ensureMic = (): Promise<Mic | null> => {
    mic.current ??= navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(async (stream) => {
        let analyser: AnalyserNode | null = null;
        let stopA = () => {};
        try {
          const a = await createMicAnalyser(stream);
          analyser = a.analyser;
          stopA = a.stop;
        } catch {}
        const m: Mic = { stream, analyser, stop: () => (stopA(), stream.getTracks().forEach((x) => x.stop())) };
        if (!live.current) {
          m.stop();
          return null;
        }
        micNow.current = m;
        return m;
      })
      .catch(() => null);
    return mic.current;
  };

  const listen = async (existing?: Capture) => {
    const my = ++token.current;
    // The first listen waits on the permission prompt. Rest meanwhile; if nobody answers in 8 s, type instead
    // (a later "allow" still works: the call bar mic switches back to voice).
    if (!micNow.current) setTurn("idle");
    let m = await Promise.race([ensureMic(), new Promise<"wait">((r) => setTimeout(() => r("wait"), MIC_WAIT_MS))]);
    if (my !== token.current || !live.current) return;
    if (m === "wait") {
      // No answer to the permission prompt yet: offer the text box, and keep waiting for the mic.
      setTextAssist(true);
      setTurn("listening");
      m = await ensureMic();
      if (my !== token.current || !live.current) return;
    }
    const prov = sttProvider(getChain());
    if (!m) {
      if (DEV) console.warn("[voice] no mic: permission denied or no device");
      setInputMode("text", "denied");
      return setTurn("listening");
    }
    if (prov === "text") {
      setInputMode("text", "unsupported");
      return setTurn("listening");
    }
    setTurn("listening");
    setInterim("");
    setAnalyser(m.analyser);
    const cap =
      existing ?? (prov === "sarvam" ? listenSarvam(m.stream, m.analyser) : listenBrowser((x) => my === token.current && setInterim(safeCaption(x))));
    capture.current = cap;
    try {
      const heard = await cap.result;
      if (my !== token.current) return;
      capture.current = null;
      setAnalyser(null);
      if (heard.text.trim()) voiceHeard();
      void send({ type: "text", text: heard.text }, "voice", { via: "voice", stt: prov, sttMs: heard.sttMs });
    } catch (e) {
      if (my !== token.current) return;
      capture.current = null;
      setAnalyser(null);
      setInterim("");
      const why = e instanceof Error ? e.message : "error";
      if (e instanceof VoiceError && e.kind === "denied") {
        if (DEV) console.warn(`[voice] mic denied: ${why}`);
        setInputMode("text", "denied");
        return setTurn("listening");
      }
      voiceFailed(`${prov}: ${why}`);
      if (prov === "sarvam") {
        // A key problem (401, 402, 403, 503) will not fix itself; a timeout, network error, 429 or 5xx may.
        // Move to the browser only for the first kind, or after two in a row, and only if it can listen.
        sarvamFails.current++;
        const permanent = ["401", "402", "403", "503"].includes(why);
        if ((permanent || sarvamFails.current >= 2) && getChain().caps.webSpeech) degradeProvider("sarvam", why);
      }
      // Ask again by voice: Sakshi apologises and the mic reopens after she speaks.
      // After three failures in a row, rest and let the user tap the mic, so a dead input cannot loop.
      if (voiceFails.current >= 3) return setTurn("idle");
      void send({ type: "text", text: "" }, "text");
    }
  };
  useEffect(() => {
    listenFn.current = () => void listen();
  });

  /** Start a call from a tap. Primes audio inside the gesture and asks for the mic once (consent is on Welcome). */
  const startCall = useCallback((input: Extract<Input, { type: "start" }>) => {
    live.current = true;
    voiceFails.current = 0;
    sarvamFails.current = 0;
    setTextAssist(false);
    resetPace();
    primeAudio();
    stopMic();
    const voiceIn = sttProvider(getChain()) !== "text" && !!navigator.mediaDevices?.getUserMedia;
    setInputMode(voiceIn ? "voice" : "text", "unsupported");
    if (voiceIn) void ensureMic();
    void send(input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endCall = useCallback(() => {
    stopWatch();
    live.current = false;
    token.current++;
    speaker.current?.stop();
    capture.current?.abort();
    capture.current = null;
    stopMic();
    setInterim("");
    setAnalyser(null);
    setTurn("idle");
  }, []);

  /** Tap on the sphere or "बोलना रोकें": stop Sakshi at once and listen. */
  /**
   * Interrupt Sakshi (a tap on the sphere, "बोलना रोकें", or the user's voice): fade her out, cancel the
   * queued sentences, mark her line cut with "…", and listen against the question that was pending.
   */
  const interrupt = (voice: boolean) => {
    if (!live.current) return;
    const keep = voice ? standby.current : null;
    stopWatch(!!keep);
    standby.current = null;
    token.current++;
    speaker.current?.stop(true);
    setAnalyser(null);
    const b = batchRef.current;
    setItems((xs) => {
      const i = xs.findLastIndex((x) => x.who === "app" && x.batch === b);
      if (i < 0) return xs;
      const ys = xs.slice();
      ys[i] = { ...(ys[i] as AppItem), cut: true };
      return ys;
    });
    if (inputRef.current === "text" || mutedRef.current) {
      keep?.abort();
      return setTurn(inputRef.current === "text" ? "listening" : "idle");
    }
    if (keep) {
      keep.activate?.();
      return void listen(keep);
    }
    listenFn.current();
  };
  useEffect(() => {
    interruptFn.current = interrupt;
  });

  const bargeIn = useCallback(() => interruptFn.current(false), []);

  /** The call bar mic (tap to talk): finish the turn if listening, barge in if speaking, else listen. */
  const tapMic = useCallback(() => {
    if (!live.current) return;
    if (capture.current) return capture.current.finish();
    if (turnRef.current === "speaking" || turnRef.current === "thinking") return bargeIn();
    if (inputRef.current === "text") setInputMode("voice");
    voiceFails.current = 0;
    listenFn.current();
  }, [bargeIn]);

  const setMuted = useCallback((m: boolean) => {
    mutedRef.current = m;
    setMutedState(m);
    if (m) {
      if (capture.current) {
        stopCapture();
        setAnalyser(null);
        setTurn("idle");
      }
    } else if (live.current && handsFree.current && turnRef.current === "idle" && inputRef.current === "voice") {
      listenFn.current();
    }
  }, []);

  /** True on the call screen. The transcript view is tap to talk, so it turns hands-free off. */
  const setHandsFree = useCallback((h: boolean) => {
    if (handsFree.current === h) return;
    handsFree.current = h;
    if (!live.current || inputRef.current !== "voice") return;
    if (!h && capture.current) {
      stopCapture();
      setAnalyser(null);
      setTurn("idle");
    } else if (h && turnRef.current === "idle" && !mutedRef.current && sessionRef.current.ask) {
      listenFn.current();
    }
  }, []);

  /** Called once Sakshi has finished saying goodbye. */
  const onFarewell = useCallback((fn: () => void) => {
    farewell.current = fn;
  }, []);

  const reset = useCallback(() => {
    endCall();
    sessionRef.current = newSession();
    setSession(sessionRef.current);
    setItems([]);
    setListened(false);
  }, [endCall]);

  const lastReplies = items.filter((i): i is AppItem => i.who === "app" && i.batch === batch);
  const last = lastReplies.at(-1)?.reply;
  return {
    session,
    items,
    turn,
    batch,
    listened,
    lastReplies,
    last,
    interim,
    analyser,
    muted,
    inputMode,
    textReason,
    textAssist,
    send,
    reset,
    startCall,
    endCall,
    bargeIn,
    tapMic,
    setMuted,
    setHandsFree,
    onFarewell,
  };
}

export type Conversation = ReturnType<typeof useConversation>;

/** /api/understand with the 6 s budget. Degrades the helper on auth, quota and server errors. */
async function understandRemote(text: string, ask: Ask, s: Session): Promise<Understood | null> {
  try {
    // Context (Phase 4.1 A2.2): the question asked, its answer type, the last two user turns, pending values.
    const question = s.last?.map((r) => r.display).join(" ");
    const history = s.history.filter((t) => t.who === "user").slice(-2).map((t) => t.display);
    const pending = s.pendingAmounts as Record<string, number> | undefined;
    const res = await fetch("/api/understand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, expectedSlots: [ask], question, answerType: answerType(ask), history, pending }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    if (!res.ok) {
      if (res.status === 503 || isDegrading(res.status)) degradeProvider("llm", String(res.status));
      return null;
    }
    return validateUnderstood(((await res.json()) as { slots?: unknown }).slots);
  } catch (e) {
    degradeProvider("llm", e instanceof Error && e.name === "TimeoutError" ? "timeout" : "network");
    return null;
  }
}
