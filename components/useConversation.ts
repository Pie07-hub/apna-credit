"use client";

import { apiFetch } from "@/components/net/session";
import { useCallback, useEffect, useRef, useState } from "react";
import { answerType, newSession, notATurn, step, type Ask, type Input, type Reply, type Session, type StepResult } from "@/lib/dialogue";
import { validateLiveAnswer, type LiveAnswer } from "@/lib/dialogue/offscript";
import { formatINR } from "@/lib/finance";
import { createMicAnalyser } from "@/lib/voice-sphere/audio";
import { isDegrading, llmAvailable, PROVIDER_TIMEOUT_MS, sttProvider } from "@/lib/voice/chain";
import { safeCaption } from "@/lib/voice/caption";
import { canonicalText, isLlmAsk, llmOverrides, validateUnderstood, wantsSecondOpinion, type Understood } from "@/lib/voice/understand";
import { rmsOf, vadInit, vadStep } from "@/lib/voice/vad";
import {
  afterEmptyTurn,
  micListensWhileSpeaking,
  autoListen,
  canLateMerge,
  FILLER_AFTER_MS,
  listenDelayMs,
  mergeTurnText,
  pickFiller,
  silenceMsFor,
  startRunMsFor,
  micBeforeGreeting,
  fillerAllowedAt,
  silentMiss,
  THINK_WATCHDOG_MS,
  voiceBargeIn,
  voiceErrorKind,
  WATCHDOG_LINE,
  watchdogDue,
} from "@/lib/voice/turn";
import { reportFeedback, reportVoiceError, setReportAsk } from "./voice/report";
import { nextLang, presentReplies, type CallLang } from "@/lib/voice/english";
import { NO_VOICE_LINE, type Filler } from "@/lib/voice/voice-cache";
import { isPtt, isStage } from "./stage";
import { listenBrowser, listenSarvam, VoiceError, type Capture, type Heard } from "./voice/listen";
import { loadVoiceManifest, playbackAnalyser, primeAudio, resetPace, Speaker, speakSlower, type SpeakTiming } from "./voice/speaker";
import { warmRoutes } from "./voice/warm";
import { degradeProvider, getChain } from "./voice/status";
import { saveResult } from "./saved";
import { clearLog, logTurn, touchLog } from "./debug";

export type Item =
  | { id: number; who: "user"; text: string; via: "text" | "voice" }
  | { id: number; who: "app"; reply: Reply; batch: number; cut?: boolean };
export type AppItem = Extract<Item, { who: "app" }>;

/** thinking: working on a reply (shown only after THINK_SHOW_MS). speaking: Sakshi talks. listening: the mic is open, or typing is awaited. */
export type TurnState = "idle" | "thinking" | "speaking" | "listening";

/** Show the thinking state only when a reply takes longer than this (design v4.1 A). */
export const THINK_SHOW_MS = 300;
/** Phase 5.2 A3: the live off-script answer cap. */
export const ANSWER_MS = 3000;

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

/**
 * Per-turn timings (Phase 5.1 A1). In development they go to the Copy transcript output; in production one
 * "[timing]" line per turn goes to the server log (numbers and ask names only).
 */
interface TurnTiming {
  via: "voice" | "text";
  stt?: string;
  sttMs?: number;
  understandMs?: number;
  tts?: SpeakTiming["provider"];
  ttsFirstByteMs?: number;
  /** End of the user's turn to Sakshi's first sound. */
  toFirstAudioMs?: number;
  /** The question pending when the user answered, and its answer type. */
  ask?: string;
  type?: string;
  /** Silence wait that ended the turn. */
  endWaitMs?: number;
  /** performance.now() when the turn ended. */
  endedAt?: number;
  leadMs?: number;
  /** Last speech sample to first audio. */
  totalMs?: number;
  cache?: "hit" | "miss";
  filler?: 0 | 1;
}

/** One voice turn from the end of capture to Sakshi's first sound: fillers and late merge (A2, A3). */
interface VoiceTurn {
  text?: string;
  textP: Promise<string>;
  speechMs?: number;
  understanding: boolean;
  /** Finale Part C: the rules missed this turn; no filler while it may become a silent miss. */
  rulesMissed?: boolean;
  replyStarted: boolean;
  cancelled: boolean;
  filler: boolean;
  /** What to restore when the user adds more before the reply starts. */
  snap?: { session: Session; itemsLen: number; batch: number };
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
  const [stageOn, setStageOn] = useState(false);
  const [pttOn, setPttOn] = useState(false);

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
  /** Stage mode: no voice barge-in, mic opens 300 ms after she finishes (Phase 5.3 0). Read at call start. */
  const stage = useRef(false);
  /** Stage tap-to-talk fallback (?ptt=1), Phase 5.3 0. */
  const ptt = useRef(false);
  /** Phase 5.1 C, 5.3 I-2: empty or noise captures in a row since the last real turn. */
  const emptyTurns = useRef(0);
  const lastFiller = useRef<Filler | undefined>(undefined);
  const vturn = useRef<VoiceTurn | null>(null);
  const tail = useRef<{ timer: ReturnType<typeof setInterval>; standby: Capture | null } | null>(null);
  const itemCount = useRef(0);
  const lateMergeFn = useRef<() => boolean>(() => false);
  const thinkDog = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Finale: the call's reply language. English after a mostly-English turn, Hindi again after a Hindi one. */
  const langRef = useRef<CallLang>("hi");
  /** Finale Part C: the question of the last silent voice miss. */
  const silentAsk = useRef<string | undefined>(undefined);
  const watchdogFn = useRef<() => void>(() => {});

  const setTurn = (t: TurnState) => {
    turnRef.current = t;
    setTurnState(t);
    // Finale A1: "thinking" may never last more than 8 s.
    if (thinkDog.current) clearTimeout(thinkDog.current);
    thinkDog.current = null;
    if (t === "thinking") {
      const my = token.current;
      const since = performance.now();
      thinkDog.current = setTimeout(() => {
        if (watchdogDue(turnRef.current, my === token.current, performance.now() - since)) watchdogFn.current();
      }, THINK_WATCHDOG_MS);
    }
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
    const allowed = voiceBargeIn({ stage: stage.current, bargeIn: health?.bargeIn, voiceInput: inputRef.current === "voice", muted: mutedRef.current });
    if (!m?.analyser || !allowed || !live.current) return;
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

  /** Stop listening for a late addition (the reply started, a barge-in, the call ended). */
  const stopTail = (keepStandby = false) => {
    const t = tail.current;
    if (!t) return null;
    clearInterval(t.timer);
    tail.current = null;
    if (!keepStandby) t.standby?.abort();
    return keepStandby ? t.standby : null;
  };

  /**
   * Phase 5.1 A2 late merge: after a turn ends and before Sakshi's reply audio starts, watch the mic. If the
   * user speaks again, the reply is cancelled and both parts become one turn. Sarvam records from now, so
   * the first words of the second part survive. Not in stage mode (a tap does the same there).
   */
  const startTail = (vt: VoiceTurn) => {
    stopTail();
    const m = micNow.current;
    if (!m?.analyser || stage.current || mutedRef.current || !live.current || inputRef.current !== "voice") return;
    const standbyCap = sttProvider(getChain()) === "sarvam" ? listenSarvam(m.stream, m.analyser, { standby: true }) : null;
    standbyCap?.result.catch(() => {});
    const buf = new Float32Array(m.analyser.fftSize);
    let vs = vadInit();
    let last = 0;
    const timer = setInterval(() => {
      if (vturn.current !== vt || vt.replyStarted || vt.cancelled) return stopTail();
      // A filler is Sakshi's own voice: never a reason to merge.
      if (speaker.current?.fillerPlaying) {
        vs = vadInit();
        last = 0;
        return;
      }
      m.analyser!.getFloatTimeDomainData(buf);
      const now = performance.now();
      last ||= now;
      const r = vadStep(vs, rmsOf(buf), now - last, 10_000);
      vs = r.state;
      last = now;
      if (r.fire) lateMergeFn.current();
    }, 30);
    tail.current = { timer, standby: standbyCap };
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
    // Phase 5.3 0: stage mode listens by itself too, 300 ms after her audio ends so the hall speaker's tail
    // is not heard. With ?ptt=1 the big button says "बोलने के लिए दबाइए" instead.
    if (autoListen({ handsFree: handsFree.current, muted: mutedRef.current, stage: stage.current, ptt: ptt.current })) {
      // Finale fix: 400 ms after her last audio ends, in every mode; nothing captured before then is kept.
      const wait = listenDelayMs(stage.current);
      const my = token.current;
      setTurn("idle");
      setTimeout(() => {
        if (my === token.current && live.current) listenFn.current();
      }, wait);
      return;
    }
    setTurn("idle");
  };

  /** greeting: the call's opening line always plays in full; only a tap stops it (Phase 4.2 C5). */
  const speakReplies = async (replies: Reply[], my: number, t: TurnTiming, t0: number, greeting = false) => {
    if (!replies.length) return afterSpeaking();
    if (replies.some((r) => r.slower)) speakSlower();
    const think = setTimeout(() => my === token.current && setTurn("thinking"), THINK_SHOW_MS);
    const speak = replies.map((r) => r.speak).join(" ");
    const display = replies.map((r) => r.display).join(" ");
    // English mode: live TTS only, never the Hindi voice cache.
    const sayOpts = { live: langRef.current === "en" };
    await say().say(speak, display, (st) => {
      clearTimeout(think);
      if (my !== token.current) return;
      const vt = vturn.current;
      if (vt) vt.replyStarted = true;
      stopTail();
      setTurn("speaking");
      setAnalyser(st.provider === "elevenlabs" ? playbackAnalyser() : null);
      // Finale fix: no barge-in watch while she speaks; only a tap interrupts her.
      if (micListensWhileSpeaking()) startWatch(my);
      if (greeting) return;
      const now = performance.now();
      const lastSpeech = t.endedAt !== undefined ? t.endedAt - (t.endWaitMs ?? 0) : t0;
      Object.assign(t, {
        tts: st.provider,
        ttsFirstByteMs: st.ttsFirstByteMs,
        leadMs: st.leadMs,
        cache: st.cache ? "hit" : "miss",
        filler: t.via === "voice" && vt?.filler ? 1 : 0,
        toFirstAudioMs: Math.round(now - t0),
        totalMs: Math.round(now - lastSpeech),
      });
      reportTiming(t);
      touchLog();
    }, sayOpts);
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
      itemCount.current = 0;
      batchRef.current = 0;
      setBatch(0);
    }
    // Late merge (A2) may take this turn back before the reply is heard.
    const vt = vturn.current;
    if (vt && via === "voice") vt.snap = { session: prev, itemsLen: itemCount.current, batch: batchRef.current };
    // Show what the machine stored for the user turn: sensitive numbers are already removed.
    const added = res.session.history.slice(input.type === "start" ? 0 : prev.history.length);
    const userText = input.type === "keypad" ? formatINR(input.value) : added.find((x) => x.who === "user")?.display;
    if (userText) {
      itemCount.current++;
      setItems((xs) => [...xs, { id: nextId.current++, who: "user", text: userText, via }]);
    }
    const nb = ++batchRef.current;
    // "हाँ, सेव करें": the summary goes to this phone's storage, nothing else (Phase 4.2 C7).
    for (const r of res.replies) if (r.save) saveResult(r.save);
    const appItems = res.replies.map((reply) => ({ id: nextId.current++, who: "app" as const, reply, batch: nb }));
    itemCount.current += appItems.length;
    setItems((xs) => [...xs, ...appItems]);
    setBatch(nb);
    setSession(res.session);
    setReportAsk(res.session.ask);
  };

  const send = useCallback(async (input: Input, via: "text" | "voice" = "text", t: TurnTiming = { via }) => {
    const my = ++token.current;
    const t0 = performance.now();
    capture.current?.abort();
    capture.current = null;
    setInterim("");
    // A filler that is playing finishes first; the reply follows it.
    say().stop(false, true);
    const prev = input.type === "start" ? newSession() : sessionRef.current;
    if (input.type !== "start") Object.assign(t, { ask: prev.ask ?? "none", type: answerType(prev.ask) });
    const vt = via === "voice" ? vturn.current : null;
    let res = step(prev, input);
    if (vt && res.missed && silentAsk.current !== prev.ask) vt.rulesMissed = true;

    // Phase 5.2 A3: an off-script question no golden answer covers. A live answer within 3 s (the filler
    // covers the wait), checked again here; otherwise, or with no key, the no-answer template.
    if (res.offScript && input.type === "text" && !input.answer) {
      let answer: LiveAnswer | "fallback" = "fallback";
      if (llmAvailable(getChain())) {
        const think = setTimeout(() => my === token.current && setTurn("thinking"), THINK_SHOW_MS);
        const u0 = performance.now();
        if (vt) vt.understanding = true;
        const a = await answerRemote(input.text, prev);
        if (vt) vt.understanding = false;
        clearTimeout(think);
        t.understandMs = Math.round(performance.now() - u0);
        if (my !== token.current) return;
        if (a) answer = a;
      }
      res = step(prev, { ...input, answer });
    } else if (res.missed && input.type === "text" && input.text.trim() && isLlmAsk(res.missed) && llmAvailable(getChain())) {
      const think = setTimeout(() => my === token.current && setTurn("thinking"), THINK_SHOW_MS);
      const u0 = performance.now();
      if (vt) vt.understanding = true;
      // A5: a rules miss gets 4 s; the filler (A3) covers the wait.
      const u = await understandRemote(input.text, res.missed, prev, UNDERSTAND_MISS_MS);
      if (vt) vt.understanding = false;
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
      wantsSecondOpinion(input.text, answerType(prev.ask), rulesFilledAsk(prev, res))
    ) {
      // Phase 4.3: long or tricky turns get a second reading even when the rules found something.
      // Within the same 6 s cap; on a timeout the rules' reading stands.
      const think = setTimeout(() => my === token.current && setTurn("thinking"), THINK_SHOW_MS);
      const u0 = performance.now();
      if (vt) vt.understanding = true;
      // A5: 2.5 s cap; on a timeout the rules' reading stands.
      const u = await understandRemote(input.text, prev.ask, prev, SECOND_OPINION_MS);
      if (vt) vt.understanding = false;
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

    // Finale Part C: the first not-understood voice turn at a question: no reply, keep listening.
    if (input.type === "text") {
      const m = silentMiss(silentAsk.current, { via, text: input.text, missed: !!res.missed && res.session.ask === prev.ask, ask: prev.ask });
      silentAsk.current = m.next;
      if (m.silent) {
        logTurn({ heard: input.text, reply: "(silent miss)", ask: t.ask, type: t.type, answer: `rules miss (${res.missed})`, timing: t });
        if (vt) vt.cancelled = true;
        vturn.current = null;
        if (my === token.current && live.current) listenFn.current();
        return;
      }
    } else silentAsk.current = undefined;
    // Finale: English mode shows and speaks each reply's `en` text; the Hindi path is untouched.
    if (input.type === "start") langRef.current = "hi";
    else if (input.type === "text") langRef.current = nextLang(langRef.current, input.shown ?? input.text, prev.last?.flatMap((r) => r.chips) ?? []);
    if (langRef.current === "en") res = { ...res, replies: presentReplies("en", res.replies) };
    // Finale F2: log the rating as a number only.
    const rated = res.replies.find((r) => r.feedback)?.feedback;
    if (rated) reportFeedback(rated, langRef.current);
    apply(prev, input, res, via);
    // Phase 5.2 E: the debug log (only with ?debug=1), in this tab's memory only.
    if (input.type === "start") clearLog();
    const kinds = res.replies.map((r) => (r.answerKind === "golden" ? `golden:${r.answerId}` : r.answerKind)).filter(Boolean);
    logTurn({
      heard: input.type === "text" ? input.text : input.type === "keypad" ? `keypad ${input.value}` : `[${input.type}]`,
      reply: res.replies.map((r) => r.display).join(" "),
      ask: t.ask,
      type: t.type,
      answer: kinds[0] ?? (res.missed ? `rules miss (${res.missed})` : "rules"),
      timing: t,
    });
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

  /** Phase 5.1 A3: a cached "जी।" if the reply has not started 700 ms after the turn ended. */
  const scheduleFiller = (vt: VoiceTurn, endedAt: number) => {
    const wait = Math.max(0, FILLER_AFTER_MS - (performance.now() - endedAt));
    setTimeout(() => {
      if (vturn.current !== vt || vt.cancelled || vt.replyStarted || !live.current || mutedRef.current) return;
      // Finale: the fillers are Hindi; none in English mode.
      if (langRef.current === "en") return;
      // Finale Part C: none at the door question, and none while a rules miss may stay silent.
      if (!fillerAllowedAt(sessionRef.current.ask) || vt.rulesMissed) return;
      // Only for a real turn: a transcript still on its way counts when there was clear speech.
      if (vt.text !== undefined ? notATurn(vt.text, vt.speechMs) : (vt.speechMs ?? 0) < 400) return;
      const f = pickFiller({ last: lastFiller.current, understanding: vt.understanding, greetingOrTap: false, replyStarted: vt.replyStarted });
      if (f && say().playFiller(f)) {
        lastFiller.current = f;
        vt.filler = true;
      }
    }, wait);
  };

  /** Phase 5.3 (I-2): the second empty turn in a row. Said from the cache, never stored in the session. */
  const sayNoVoice = async (my: number, text = NO_VOICE_LINE) => {
    setTurn("speaking");
    await say().say(text, text, (st) => {
      if (my === token.current) setAnalyser(st.provider === "elevenlabs" ? playbackAnalyser() : null);
    });
    if (my !== token.current) return;
    // One more listen after the line; a third empty turn rests until a tap (stage mode too, since 5.3 item 0).
    afterSpeaking();
  };

  /**
   * Finale A1: a turn stuck in "thinking" for 8 s. Cancel it cleanly (pending fetches, capture, voice),
   * apologise and reopen the mic. The session is not touched, so every slot is kept.
   */
  const onWatchdog = () => {
    if (!live.current) return;
    reportVoiceError("watchdog", THINK_WATCHDOG_MS);
    const my = ++token.current;
    capture.current?.abort();
    capture.current = null;
    if (vturn.current) vturn.current.cancelled = true;
    vturn.current = null;
    stopTail();
    stopWatch();
    say().stop();
    setInterim("");
    void sayNoVoice(my, WATCHDOG_LINE);
  };
  useEffect(() => {
    watchdogFn.current = onWatchdog;
  });


  /**
   * existing: a standby recording to continue (barge-in or late merge). prefix: the first part of a turn
   * the user added to before Sakshi's reply started (late merge, A2).
   */
  const listen = async (existing?: Capture, prefix?: Promise<string>) => {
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
      reportVoiceError("mic-denied");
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
    // A2: the silence that ends the turn depends on the answer the question expects.
    const silenceMs = silenceMsFor(answerType(sessionRef.current.ask));
    let resolveText!: (t: string) => void;
    const vt: VoiceTurn = { textP: new Promise<string>((r) => (resolveText = r)), understanding: false, replyStarted: false, cancelled: false, filler: false };
    const onEnd = ({ at, speechMs }: { at: number; speechMs?: number }) => {
      if (my !== token.current) return;
      vt.speechMs = speechMs;
      vturn.current = vt;
      scheduleFiller(vt, at);
      // Finale fix: no late-merge tail; the mic stays shut until 400 ms after her reply ends.
      if (micListensWhileSpeaking()) startTail(vt);
    };
    const cap =
      existing ??
      (prov === "sarvam"
        ? listenSarvam(m.stream, m.analyser, { silenceMs, onEnd, startRunMs: startRunMsFor(answerType(sessionRef.current.ask), sessionRef.current.ask) })
        : listenBrowser((x) => my === token.current && setInterim(safeCaption(x)), { silenceMs, onEnd, analyser: m.analyser }));
    capture.current = cap;
    try {
      const heard = await cap.result;
      const first = prefix ? await prefix : "";
      if (my !== token.current) return resolveText("");
      capture.current = null;
      setAnalyser(null);
      vt.text = heard.text;
      vt.speechMs ??= heard.speechMs;
      // C: empty, punctuation, hesitation sounds or a blip of noise: not a turn. Nothing changes.
      if (notATurn(heard.text, heard.speechMs)) {
        resolveText("");
        if (first) return void sendVoice(vt, first, heard, prov, my);
        if (vturn.current === vt) vturn.current = null;
        stopTail();
        emptyTurns.current++;
        // Phase 5.3 (I-2): 1 empty turn listens again; 2 say the no-voice line and open the text box;
        // 3 stop auto-listening until a tap. "एक मिनट रुकिए" keeps listening quietly.
        const next = afterEmptyTurn(emptyTurns.current, !!sessionRef.current.flags.waiting);
        if (next === "listen") return listenFn.current();
        if (next === "noVoice") {
          setTextAssist(true);
          return void sayNoVoice(my);
        }
        // Still nothing: rest, and let a tap on the mic start again.
        emptyTurns.current = 0;
        return setTurn("idle");
      }
      emptyTurns.current = 0;
      voiceHeard();
      const text = first ? mergeTurnText(first, heard.text) : heard.text;
      vt.text = text;
      resolveText(text);
      void sendVoice(vt, text, heard, prov, my);
    } catch (e) {
      resolveText("");
      if (my !== token.current) return;
      capture.current = null;
      setAnalyser(null);
      setInterim("");
      const why = e instanceof Error ? e.message : "error";
      if (e instanceof VoiceError && e.kind === "denied") {
        if (DEV) console.warn(`[voice] mic denied: ${why}`);
        reportVoiceError("mic-denied");
        setInputMode("text", "denied");
        return setTurn("listening");
      }
      voiceFailed(`${prov}: ${why}`);
      reportVoiceError(voiceErrorKind("stt", why));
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

  const sendVoice = (vt: VoiceTurn, text: string, heard: Heard, prov: string, my: number) => {
    if (my !== token.current) return;
    vturn.current = vt;
    vt.text = text;
    return send({ type: "text", text }, "voice", {
      via: "voice",
      stt: prov,
      sttMs: heard.sttMs,
      endWaitMs: heard.endWaitMs,
      endedAt: heard.endedAt,
    });
  };

  /**
   * A2 late merge: the user spoke again before Sakshi's reply audio started. Cancel the reply, take back
   * the turn if it was already applied, and listen for the rest; both parts become one turn.
   */
  const lateMerge = (): boolean => {
    const vt = vturn.current;
    if (!vt || !canLateMerge({ replyAudioStarted: vt.replyStarted, live: live.current })) return false;
    vt.cancelled = true;
    const keep = stopTail(true);
    token.current++;
    speaker.current?.stop();
    if (vt.snap) {
      const { session: prevS, itemsLen, batch: b } = vt.snap;
      sessionRef.current = prevS;
      setSession(prevS);
      itemCount.current = itemsLen;
      setItems((xs) => xs.slice(0, itemsLen));
      batchRef.current = b;
      setBatch(b);
    }
    vturn.current = null;
    if (DEV) console.info("[voice] late merge");
    if (keep) keep.activate?.();
    void listen(keep ?? undefined, vt.textP);
    return true;
  };
  useEffect(() => {
    lateMergeFn.current = lateMerge;
  });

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
    stage.current = isStage();
    setStageOn(stage.current);
    ptt.current = isPtt();
    setPttOn(ptt.current);
    emptyTurns.current = 0;
    lastFiller.current = undefined;
    vturn.current = null;
    warmRoutes();
    void loadVoiceManifest();
    const voiceIn = sttProvider(getChain()) !== "text" && !!navigator.mediaDevices?.getUserMedia;
    setInputMode(voiceIn ? "voice" : "text", "unsupported");
    // Finale Part D: open the mic BEFORE the greeting plays (up to MIC_WAIT_MS), so the capture starting
    // cannot cut a sentence. A denial or a timeout carries on as before; the first listen handles it.
    if (!voiceIn) return void send(input);
    const my = token.current;
    void micBeforeGreeting(ensureMic(), MIC_WAIT_MS).then(() => {
      if (my === token.current && live.current) void send(input);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const endCall = useCallback(() => {
    stopWatch();
    stopTail();
    vturn.current = null;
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
    stopTail();
    vturn.current = null;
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
    // Thinking, reply not heard yet: the tap adds to the same turn (A2 late merge; stage mode's way).
    if (turnRef.current !== "speaking" && lateMergeFn.current()) return;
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
    } else if (live.current && handsFree.current && !stage.current && turnRef.current === "idle" && inputRef.current === "voice") {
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
    } else if (h && !stage.current && turnRef.current === "idle" && !mutedRef.current && sessionRef.current.ask) {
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
    /** Stage mode for this call (Phase 5.1 B). */
    stage: stageOn,
    ptt: pttOn,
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

/** Phase 5.1 A5: the second opinion waits at most 2.5 s (the rules' reading stands); a rules miss 4 s. */
const SECOND_OPINION_MS = 2500;
const UNDERSTAND_MISS_MS = 4000;

/** A5: the rules filled the asked question and moved on, on the same path, without a miss. */
function rulesFilledAsk(prev: Session, res: StepResult): boolean {
  return !res.missed && !!prev.ask && res.session.ask !== prev.ask && res.session.door === prev.door;
}

/** A1: one timing record per turn. Development: Copy transcript. Production: the server log, numbers only. */
function reportTiming(t: TurnTiming) {
  if (DEV) {
    console.info("[voice turn]", t);
    const w = window as unknown as { __apnaTimings?: TurnTiming[] };
    (w.__apnaTimings ??= []).push(t);
    return;
  }
  const body = JSON.stringify({
    ask: t.ask,
    type: t.type,
    endWait: t.endWaitMs ?? 0,
    stt: t.sttMs ?? 0,
    understand: t.understandMs ?? 0,
    tts: t.ttsFirstByteMs ?? 0,
    lead: t.leadMs ?? 0,
    total: t.totalMs ?? 0,
    cache: t.cache,
    filler: t.filler ?? 0,
  });
  try {
    if (!navigator.sendBeacon?.("/api/timing", new Blob([body], { type: "application/json" })))
      void fetch("/api/timing", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {}
}

/** Phase 5.2 A3: /api/answer within 3 s, checked again in the browser. null means say the template. */
async function answerRemote(text: string, s: Session): Promise<LiveAnswer | null> {
  try {
    const pending = s.last?.map((r) => r.display).join(" ");
    const res = await apiFetch("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, pending, english: !!s.english || undefined }),
      signal: AbortSignal.timeout(ANSWER_MS),
    });
    if (!res.ok) {
      if (res.status === 503 || (isDegrading(res.status) && res.status !== 429)) degradeProvider("llm", String(res.status));
      return null;
    }
    const body = (await res.json()) as { answer?: unknown; en?: unknown };
    return validateLiveAnswer(body, !!s.english) ?? null;
  } catch {
    // A slow answer is not the helper failing: the template is said and the next turn may try again.
    return null;
  }
}

/** /api/understand within the given budget. Degrades the helper on auth, quota and server errors. */
async function understandRemote(text: string, ask: Ask, s: Session, timeoutMs = PROVIDER_TIMEOUT_MS): Promise<Understood | null> {
  try {
    // Context (Phase 4.1 A2.2): the question asked, its answer type, the last two user turns, pending values.
    const question = s.last?.map((r) => r.display).join(" ");
    const history = s.history.filter((t) => t.who === "user").slice(-2).map((t) => t.display);
    const pending = s.pendingAmounts as Record<string, number> | undefined;
    const res = await apiFetch("/api/understand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, expectedSlots: [ask], question, answerType: answerType(ask), history, pending }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      if (res.status === 503 || isDegrading(res.status)) degradeProvider("llm", String(res.status));
      return null;
    }
    return validateUnderstood(((await res.json()) as { slots?: unknown }).slots);
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    // A short A5 cap running out is not the helper failing: keep it for the next turn.
    if (!timeout || timeoutMs >= PROVIDER_TIMEOUT_MS) degradeProvider("llm", timeout ? "timeout" : "network");
    return null;
  }
}
