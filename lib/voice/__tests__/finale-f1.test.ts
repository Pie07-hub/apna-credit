// Finale F1: hall voices while Sakshi listens (Sarvam path). Synthetic RMS, one value per 50 ms frame.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listenVadInit, listenVadStep, START_RUN_MS, START_RUN_YES_NO_MS, startRunMsFor } from "@/lib/voice/turn";

const BASE = { speechRms: 0.03, silenceRms: 0.015, silenceMs: 1200 };
const frames = (ms: number, level: number) => Array(Math.round(ms / 50)).fill(level);

/** Run frames; return when the turn started and ended (ms from the mic opening), if they did. */
function run(levels: number[], startRunMs = START_RUN_MS) {
  let v = listenVadInit();
  let startedAt: number | undefined;
  let endedAt: number | undefined;
  levels.forEach((l, i) => {
    if (endedAt !== undefined) return;
    const r = listenVadStep(v, l, 50, { ...BASE, startRunMs });
    v = r.state;
    if (v.started && startedAt === undefined) startedAt = (i + 1) * 50;
    if (r.ended) endedAt = (i + 1) * 50;
  });
  return { started: v.started, startedAt, endedAt, v };
}

/** Hall chatter: background 0.02 with scattered spikes (100 to 200 ms) well above the threshold. */
function chatter(ms: number, seed = 7) {
  const out: number[] = [];
  let x = seed;
  const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  while (out.length * 50 < ms) {
    out.push(...frames(250 + Math.floor(rnd() * 6) * 50, 0.015 + rnd() * 0.01));
    out.push(...frames(rnd() < 0.5 ? 100 : 200, 0.09 + rnd() * 0.04));
  }
  return out.slice(0, Math.round(ms / 50));
}

describe("F1: hall voices while she listens", () => {
  it("10 s of hall chatter with spikes never starts a turn", () => {
    expect(run(chatter(10_000)).started).toBe(false);
  });

  it("caller speech over chatter starts a turn that ends within 1.5 s of the caller stopping, chatter going on", () => {
    const before = chatter(1500);
    const caller = frames(2000, 0.22);
    const after = chatter(6000, 11);
    const r = run([...before, ...caller, ...after]);
    expect(r.started).toBe(true);
    const stopAt = (before.length + caller.length) * 50;
    expect(r.endedAt).toBeDefined();
    expect(r.endedAt! - stopAt).toBeLessThanOrEqual(1500);
  });

  it("a 300 ms 'हाँ' at a yes/no question counts; a 300 ms spike at an open question does not", () => {
    const hall = frames(400, 0.02);
    const blip = frames(300, 0.12);
    const tail = frames(1500, 0.02);
    expect(startRunMsFor("yes_no")).toBe(START_RUN_YES_NO_MS);
    expect(run([...hall, ...blip, ...tail], startRunMsFor("yes_no")).started).toBe(true);
    expect(run([...hall, ...blip, ...tail], startRunMsFor("amount")).started).toBe(false);
  });

  it("a caller at 4x the background counts", () => {
    const bg = 0.02;
    expect(run([...frames(400, bg), ...frames(1000, 4 * bg), ...frames(1500, bg)]).started).toBe(true);
  });

  it("gaps under 120 ms inside a run do not break it", () => {
    const words = [...frames(200, 0.2), ...frames(100, 0.02), ...frames(200, 0.2)];
    expect(run([...frames(400, 0.02), ...words, ...frames(1500, 0.02)]).started).toBe(true);
    const broken = [...frames(200, 0.2), ...frames(150, 0.02), ...frames(200, 0.2)];
    expect(run([...frames(400, 0.02), ...broken, ...frames(1500, 0.02)]).started).toBe(false);
  });

  it("the background keeps updating from non-speech frames, up and down", () => {
    const up = run([...frames(400, 0.01), ...frames(3000, 0.025)]).v.bg;
    expect(up).toBeGreaterThan(0.02);
    const down = run([...frames(400, 0.025), ...frames(3000, 0.01)]).v.bg;
    expect(down).toBeLessThan(0.013);
  });

  it("the Sarvam path sends nothing to speech to text without continuous speech, and the mic keeps its filters", () => {
    const listen = readFileSync("components/voice/listen.ts", "utf8");
    expect(listen).toContain("if (aborted || !lv.started) return resolve");
    const hook = readFileSync("components/useConversation.ts", "utf8");
    expect(hook).toContain("echoCancellation: true, noiseSuppression: true");
    expect(hook).toContain("startRunMs: startRunMsFor(answerType(sessionRef.current.ask), sessionRef.current.ask)");
  });
});
