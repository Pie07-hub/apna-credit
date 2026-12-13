// Finale fix (Payash's rule): while Sakshi speaks the app takes nothing from the mic; it opens 400 ms after
// her audio ends, and hall noise never becomes a turn.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { notATurn } from "@/lib/dialogue";
import {
  hallVadInit,
  hallVadStep,
  isTurnSpeech,
  listenDelayMs,
  MIC_REOPEN_MS,
  micListensWhileSpeaking,
  MIN_TURN_SPEECH_MS,
  NOISE_PROBE_MS,
  voiceBargeIn,
} from "@/lib/voice/turn";

const hook = readFileSync("components/useConversation.ts", "utf8");
const SPEECH = 0.03;
const SILENCE = 0.015;

/** Feed frames of a given level through the detector. */
function run(levels: number[], dt = 50) {
  let v = hallVadInit(SPEECH, SILENCE);
  for (const l of levels) v = hallVadStep(v, l, dt, SPEECH, SILENCE).state;
  return v;
}

describe("while she speaks (greeting and replies) the mic takes no input", () => {
  it("no barge-in watch, standby recording or late-merge tail, in every mode, whatever BARGE_IN says", () => {
    expect(micListensWhileSpeaking()).toBe(false);
    for (const stage of [true, false])
      for (const bargeIn of [true, false, undefined]) expect(voiceBargeIn({ stage, bargeIn, voiceInput: true, muted: false })).toBe(false);
  });
  it("the hook starts no watch or tail while speaking, for the greeting or a reply", () => {
    // The only calls to startWatch / startTail sit behind micListensWhileSpeaking(), which is false.
    const calls = [...hook.matchAll(/^\s*(?:if \((.*?)\) )?(startWatch|startTail)\(/gm)];
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c[1]).toBe("micListensWhileSpeaking()");
    // Capture (listenSarvam / listenBrowser) is only created in listen(), which runs after speaking ends.
    const listenStart = hook.indexOf("const listen = async");
    for (const m of hook.matchAll(/listenSarvam\(m\.stream|listenBrowser\(\(x\)/g)) {
      const at = m.index ?? 0;
      const inWatchOrTail = at < listenStart;
      if (inWatchOrTail) expect(hook.slice(Math.max(0, at - 1500), at)).toMatch(/startWatch|startTail/);
      else expect(at).toBeGreaterThan(listenStart);
    }
  });
});

describe("the mic opens 400 ms after her audio ends", () => {
  it("in every mode", () => {
    expect(MIC_REOPEN_MS).toBe(400);
    expect(listenDelayMs(false)).toBe(400);
    expect(listenDelayMs(true)).toBe(400);
    expect(hook).not.toContain("if (!wait) return listenFn.current();");
  });
});

describe("hall noise after she stops", () => {
  it("steady background at the old threshold never starts a turn", () => {
    // 0.035 is above the old SPEECH_RMS (0.03): before, every frame counted as speech.
    const v = run(Array(200).fill(0.035));
    expect(v.threshold).toBeCloseTo(Math.max(SPEECH, 2.5 * 0.035));
    expect(v.speechMs).toBe(0);
    expect(isTurnSpeech(v.speechMs)).toBe(false);
  });
  it("nothing counts during the first 300 ms probe", () => {
    const v = run(Array(NOISE_PROBE_MS / 50).fill(0.5));
    expect(v.speechMs).toBe(0);
  });
  it("a real voice over the hall counts, but only after 300 ms of it", () => {
    const probe = Array(6).fill(0.02); // background 0.02 → threshold max(0.03, 0.05) = 0.05
    expect(run([...probe, ...Array(5).fill(0.12)]).speechMs).toBe(250);
    expect(isTurnSpeech(run([...probe, ...Array(5).fill(0.12)]).speechMs)).toBe(false);
    expect(isTurnSpeech(run([...probe, ...Array(6).fill(0.12)]).speechMs)).toBe(true);
    expect(MIN_TURN_SPEECH_MS).toBe(300);
  });
  it("a noise-only turn is dropped before the dialogue", () => {
    expect(notATurn("", 0)).toBe(true);
    expect(readFileSync("components/voice/listen.ts", "utf8")).toContain("const MIN_SPEECH_MS = MIN_TURN_SPEECH_MS;");
  });
});
