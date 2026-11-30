import { describe, expect, it } from "vitest";
import { nextTurn, VAD, vadInit, vadStep, vadThreshold, type VadState } from "../vad";

function run(levels: number[], dt = 30, startSince = 1000) {
  let s: VadState = vadInit();
  let since = startSince;
  for (let i = 0; i < levels.length; i++) {
    const r = vadStep(s, levels[i], dt, since);
    s = r.state;
    since += dt;
    if (r.fire) return { fired: true, at: i * dt, s };
  }
  return { fired: false, s };
}

describe("A2.7 voice activity detector", () => {
  it("fires after 250 ms of speech", () => {
    const r = run(Array(20).fill(0.2));
    expect(r.fired).toBe(true);
    expect(r.at).toBeGreaterThanOrEqual(VAD.minSpeechMs - 30);
  });
  it("does not fire on a short click or cough", () => {
    expect(run([0.3, 0.3, 0.3, 0.001, 0.001, 0.001, 0.3, 0.001, 0.001, 0.001]).fired).toBe(false);
  });
  it("ignores the first 400 ms of each sentence", () => {
    expect(run(Array(12).fill(0.2), 30, 0).fired).toBe(false); // 360 ms, all inside the ignore window
    expect(run(Array(30).fill(0.2), 30, 0).fired).toBe(true);
  });
  it("stays quiet on background noise and raises its threshold with it", () => {
    const r = run(Array(100).fill(0.03), 30, 0);
    expect(r.fired).toBe(false);
    expect(vadThreshold(r.s)).toBeGreaterThan(0.03);
  });
  it("speech well above the room level still fires", () => {
    expect(run([...Array(60).fill(0.03), ...Array(15).fill(0.25)], 30, 0).fired).toBe(true);
  });
});

describe("A2.7 turn transitions", () => {
  const on = { handsFree: true, muted: false };
  it("speaking, interrupted, listening", () => {
    expect(nextTurn("speaking", "bargeIn", on)).toBe("listening");
    expect(nextTurn("thinking", "bargeIn", on)).toBe("listening");
    expect(nextTurn("listening", "bargeIn", on)).toBe("listening");
  });
  it("muted: an interruption stops her but does not open the mic", () => {
    expect(nextTurn("speaking", "bargeIn", { handsFree: true, muted: true })).toBe("idle");
  });
  it("after speaking: hands-free listens, the transcript view rests", () => {
    expect(nextTurn("speaking", "audioEnd", on)).toBe("listening");
    expect(nextTurn("speaking", "audioEnd", { handsFree: false, muted: false })).toBe("idle");
  });
});
