// Phase 5.2 E: the copied debug transcript.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatDebugTranscript, timingLine } from "../debug-log";

describe("E: debug transcript", () => {
  it("has each turn: what was heard, the reply, the ask, the answer type and the timings", () => {
    const text = formatDebugTranscript(
      [
        { n: 1, heard: "बीस हज़ार लिए थे", reply: "₹20,000, समझ गई।", ask: "loan.principal", type: "amount", answer: "rules", timing: { via: "voice", stt: "sarvam", sttMs: 812, ttsFirstByteMs: 0, tts: "elevenlabs", cache: "hit", toFirstAudioMs: 1104, totalMs: 1650, endWaitMs: 700 } },
        { n: 2, heard: "मुद्रा लोन क्या है?", reply: "मुद्रा लोन…", ask: "loan.instalment", type: "amount", answer: "golden:mudra", timing: { via: "text" } },
      ],
      { when: "2026-12-11T10:00:00Z" },
    );
    expect(text).toContain("#1 ask: loan.principal (amount) · answer: rules");
    expect(text).toContain("  heard: बीस हज़ार लिए थे");
    expect(text).toContain("  reply: ₹20,000, समझ गई।");
    expect(text).toContain("stt 812ms (sarvam)");
    expect(text).toContain("first audio 1104ms");
    expect(text).toContain("answer: golden:mudra");
    expect(timingLine({})).toContain("stt -");
  });

  it("the debug view never calls the network", () => {
    for (const f of ["components/debug.ts", "components/DebugPanel.tsx", "lib/voice/debug-log.ts"]) {
      const src = readFileSync(path.join(process.cwd(), f), "utf8");
      expect(src, f).not.toMatch(/fetch\(|sendBeacon|XMLHttpRequest|apiFetch/);
    }
  });
});
