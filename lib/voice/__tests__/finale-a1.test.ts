// Finale A1: a turn can never hang on "thinking", a stalled voice falls back, and failures are logged as numbers.
import { describe, expect, it } from "vitest";
import { voiceErrorLine } from "@/lib/server/timing";
import {
  FILLER_MAX_MS,
  SPEAK_START_MS,
  speakStalled,
  THINK_WATCHDOG_MS,
  VOICE_ERROR_KINDS,
  voiceErrorKind,
  WATCHDOG_LINE,
  watchdogDue,
} from "@/lib/voice/turn";
import { cacheTexts } from "@/lib/voice/voice-cache";

describe("watchdog", () => {
  it("fires only after 8 s of 'thinking' on the same turn", () => {
    expect(THINK_WATCHDOG_MS).toBe(8000);
    expect(watchdogDue("thinking", true, 7999)).toBe(false);
    expect(watchdogDue("thinking", true, 8000)).toBe(true);
  });
  it("never fires once the turn moved on or a newer turn started", () => {
    expect(watchdogDue("speaking", true, 20000)).toBe(false);
    expect(watchdogDue("listening", true, 20000)).toBe(false);
    expect(watchdogDue("thinking", false, 20000)).toBe(false);
  });
  it("the apology is exact and in the voice cache", () => {
    expect(WATCHDOG_LINE).toBe("माफ़ कीजिए, एक बार फिर बोलिए।");
    expect(cacheTexts([]).some((t) => t.includes("माफ़ कीजिए, एक बार फिर बोलिए"))).toBe(true);
  });
});

describe("speaking guard", () => {
  it("falls back to the browser voice when no audio started within 6 s", () => {
    expect(SPEAK_START_MS).toBe(6000);
    expect(speakStalled(false, 5999)).toBe(false);
    expect(speakStalled(false, 6000)).toBe(true);
    expect(speakStalled(true, 60000)).toBe(false);
  });
  it("a filler can hold a reply back at most 1.5 s", () => {
    expect(FILLER_MAX_MS).toBe(1500);
  });
});

describe("[voice-error] lines", () => {
  it("map provider reasons to kinds", () => {
    expect(voiceErrorKind("stt", "timeout")).toBe("stt-timeout");
    expect(voiceErrorKind("stt", "network")).toBe("stt-fail");
    expect(voiceErrorKind("stt", "502")).toBe("stt-fail");
    expect(voiceErrorKind("tts", "timeout")).toBe("tts-timeout");
    expect(voiceErrorKind("tts", "play failed")).toBe("tts-fail");
  });
  it.each(VOICE_ERROR_KINDS)("logs %s as numbers and names only", (kind) => {
    expect(voiceErrorLine({ event: "voice-error", kind, ask: "loan.principal", ms: 8123.4 })).toBe(`[voice-error] kind=${kind} ask=loan.principal ms=8123`);
  });
  it("drops unknown kinds and any words", () => {
    expect(voiceErrorLine({ kind: "पप्पू भाई से बीस हज़ार" })).toBeNull();
    expect(voiceErrorLine({ kind: "watchdog", ask: "पप्पू भाई", ms: "बीस" })).toBe("[voice-error] kind=watchdog ask=none ms=0");
    expect(voiceErrorLine(null)).toBeNull();
  });
});
