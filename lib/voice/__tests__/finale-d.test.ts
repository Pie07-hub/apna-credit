// Finale Part D: the greeting plays in full. Mic first, a failed play() retried, the mic opens 400 ms after.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { voiceErrorLine } from "@/lib/server/timing";
import { listenDelayMs, micBeforeGreeting, playWithRetry } from "@/lib/voice/turn";

afterEach(() => vi.useRealTimers());

/** The call opening as the hook runs it: mic (or its wait), the greeting's sentences, 400 ms, then listen. */
async function openCall(mic: Promise<object | null>, sentences: (() => Promise<void>)[], events: string[], waitMs = 8000) {
  events.push(`mic:${await micBeforeGreeting(mic, waitMs)}`);
  for (const [i, s] of sentences.entries()) await playWithRetry(s, () => events.push(`play-failed:${i + 1}`));
  await new Promise((r) => setTimeout(r, listenDelayMs(false)));
  events.push("listen");
}

describe("Part D: the greeting is never cut", () => {
  it("a mic that resolves mid-greeting still gets both sentences played, and the mic opens only after", async () => {
    vi.useFakeTimers();
    const events: string[] = [];
    let resolveMic!: (m: object) => void;
    const mic = new Promise<object>((r) => (resolveMic = r));
    const sentence = (n: number) => () => new Promise<void>((r) => setTimeout(() => (events.push(`played:${n}`), r()), 2000));
    // A slow permission: the wait runs out, the greeting starts, then the mic resolves during sentence 1.
    const run = openCall(mic, [sentence(1), sentence(2)], events, 100);
    await vi.advanceTimersByTimeAsync(100);
    expect(events).toEqual(["mic:wait"]);
    await vi.advanceTimersByTimeAsync(1000);
    resolveMic({});
    await vi.advanceTimersByTimeAsync(3000);
    expect(events).toEqual(["mic:wait", "played:1", "played:2"]);
    await vi.advanceTimersByTimeAsync(399);
    expect(events).not.toContain("listen");
    await vi.advanceTimersByTimeAsync(1);
    await run;
    expect(events).toEqual(["mic:wait", "played:1", "played:2", "listen"]);
  });

  it("the mic is ready before the greeting when permission is quick", async () => {
    const events: string[] = [];
    await openCall(Promise.resolve({}), [async () => void events.push("played:1"), async () => void events.push("played:2")], events);
    expect(events).toEqual(["mic:ready", "played:1", "played:2", "listen"]);
  });

  it("a play() failure on sentence 2 retries the same file once, and logs play-failed", async () => {
    const events: string[] = [];
    let tries = 0;
    const s2 = async () => {
      tries++;
      if (tries === 1) throw new Error("play failed");
      events.push("played:2");
    };
    await openCall(Promise.resolve({}), [async () => void events.push("played:1"), s2], events);
    expect(tries).toBe(2);
    expect(events).toEqual(["mic:ready", "played:1", "play-failed:2", "played:2", "listen"]);
    expect(voiceErrorLine({ event: "voice-error", kind: "play-failed", ask: "door", ms: 4200 })).toBe("[voice-error] kind=play-failed ask=door ms=4200");
  });

  it("a second failure goes on to the fallback as before", async () => {
    await expect(playWithRetry(async () => Promise.reject(new Error("x")), () => {})).rejects.toThrow("x");
  });

  it("the denial path is unchanged: the greeting still plays and the first listen handles the denial", async () => {
    const events: string[] = [];
    await openCall(Promise.resolve(null), [async () => void events.push("played:1"), async () => void events.push("played:2")], events);
    expect(events).toEqual(["mic:denied", "played:1", "played:2", "listen"]);
    const hook = readFileSync("components/useConversation.ts", "utf8");
    expect(hook).toContain("void micBeforeGreeting(ensureMic(), MIC_WAIT_MS).then(");
    expect(hook).toContain('reportVoiceError("mic-denied");');
    expect(readFileSync("components/voice/speaker.ts", "utf8")).toContain('() => reportVoiceError("play-failed", performance.now() - t0)');
  });
});
