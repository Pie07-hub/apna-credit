// Phase 5.3 0: stage mode listens by itself, with no "मंच" badge; ?ptt=1 brings back tap to talk.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { autoListen, listenDelayMs, showStageMic, STAGE_LISTEN_DELAY_MS, voiceBargeIn } from "@/lib/voice/turn";

describe("stage mode", () => {
  it("stage: the mic opens by itself, 300 ms after her audio, and voice barge-in stays off", () => {
    expect(autoListen({ handsFree: true, muted: false, stage: true })).toBe(true);
    expect(voiceBargeIn({ stage: true, bargeIn: true, voiceInput: true, muted: false })).toBe(false);
    expect(listenDelayMs(true)).toBe(STAGE_LISTEN_DELAY_MS);
    expect(STAGE_LISTEN_DELAY_MS).toBe(300);
    expect(listenDelayMs(false)).toBe(0);
  });
  it("no big tap button in stage mode without ptt", () => {
    expect(showStageMic({ stage: true, ptt: false, voiceInput: true, speaking: false })).toBe(false);
  });
  it("stage + ptt: no auto-listen, and the button shows", () => {
    expect(autoListen({ handsFree: true, muted: false, stage: true, ptt: true })).toBe(false);
    expect(showStageMic({ stage: true, ptt: true, voiceInput: true, speaking: false })).toBe(true);
    expect(showStageMic({ stage: true, ptt: true, voiceInput: true, speaking: true })).toBe(false);
  });
  it("ptt outside stage changes nothing", () => {
    expect(autoListen({ handsFree: true, muted: false, stage: false, ptt: true })).toBe(true);
    expect(showStageMic({ stage: false, ptt: true, voiceInput: true, speaking: false })).toBe(false);
  });
  it("no 'मंच' text in the call view", () => {
    const src = readFileSync(path.join(process.cwd(), "components/call/CallView.tsx"), "utf8");
    expect(src).not.toContain("मंच");
  });
});
