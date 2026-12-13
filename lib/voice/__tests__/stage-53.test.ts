// Phase 5.3 0: stage mode listens by itself, with no "मंच" badge; ?ptt=1 brings back tap to talk.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { afterEmptyTurn, autoListen, endForNoSpeech, listenDelayMs, NO_SPEECH_MS, showStageMic, STAGE_LISTEN_DELAY_MS, voiceBargeIn } from "@/lib/voice/turn";
import { cachePlan, cacheTexts, NO_VOICE_LINE } from "@/lib/voice/voice-cache";

describe("stage mode", () => {
  it("stage: the mic opens by itself, 400 ms after her audio, and voice barge-in stays off", () => {
    expect(autoListen({ handsFree: true, muted: false, stage: true })).toBe(true);
    expect(voiceBargeIn({ stage: true, bargeIn: true, voiceInput: true, muted: false })).toBe(false);
    // Finale fix: 400 ms after her audio in every mode (was 300 ms in stage, 0 on a phone).
    expect(STAGE_LISTEN_DELAY_MS).toBe(300);
    expect(listenDelayMs(true)).toBe(400);
    expect(listenDelayMs(false)).toBe(400);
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

describe("I-2: a silent mic never looks frozen", () => {
  it("1 empty turn listens again, 2 say the no-voice line, 3 rest until a tap", () => {
    expect(afterEmptyTurn(1)).toBe("listen");
    expect(afterEmptyTurn(2)).toBe("noVoice");
    expect(afterEmptyTurn(3)).toBe("rest");
    expect(afterEmptyTurn(4)).toBe("rest");
  });
  it("'एक मिनट रुकिए' keeps listening quietly", () => {
    expect(afterEmptyTurn(2, true)).toBe("listen");
    expect(afterEmptyTurn(5, true)).toBe("listen");
  });
  it("no speech for 8 s ends a turn early; someone speaking is never cut at 8 s", () => {
    expect(NO_SPEECH_MS).toBe(8000);
    expect(endForNoSpeech(7999, false)).toBe(false);
    expect(endForNoSpeech(8000, false)).toBe(true);
    expect(endForNoSpeech(12000, true)).toBe(false);
  });
  it("the no-voice line is exact and in the voice cache", () => {
    expect(NO_VOICE_LINE).toBe("मुझे आपकी आवाज़ नहीं आ रही। फिर से बोलिए, या नीचे लिखकर बताइए।");
    const manifest = JSON.parse(readFileSync(path.join(process.cwd(), "public", "voice", "manifest.json"), "utf8"));
    expect(cachePlan(manifest, NO_VOICE_LINE)).not.toBeNull();
    expect(cacheTexts([]).length).toBeGreaterThan(0);
  });
});
