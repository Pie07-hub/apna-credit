// Finale A2: a text box whenever typing is the answer; "लिखकर जवाब दीजिए" never shows without one.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { needsTextBox } from "@/lib/voice/turn";

const src = (f: string) => readFileSync(f, "utf8");

describe("text box", () => {
  it("shows when the mic is blocked or failing, or voice is unsupported", () => {
    expect(needsTextBox("text", false)).toBe(true);
    expect(needsTextBox("voice", true)).toBe(true);
    expect(needsTextBox("voice", false)).toBe(false);
  });
  it("the call view shows the focused box on every screen (read-back, result, listening) when typing is the answer", () => {
    const call = src("components/call/CallView.tsx");
    expect(call).toMatch(/needsTextBox\(conv\.inputMode, conv\.textAssist\)[\s\S]{0,120}<TypeBox/);
    // The box lives in the shared controls, used by every call screen.
    expect(call.match(/\{controls\}/g)?.length).toBeGreaterThanOrEqual(3);
    expect(src("components/call/TypeBox.tsx")).toContain("focus(");
  });
  it("the transcript view shows the box whenever its bar can say 'लिखकर जवाब दीजिए'", () => {
    const tv = src("components/transcript/TranscriptView.tsx");
    expect(tv).toMatch(/fallback \|\| needsTextBox\(conv\.inputMode, conv\.textAssist\)[\s\S]{0,200}<TypeBox/);
    expect(tv).toContain('barState(conv.turn, fallback || conv.inputMode === "text")');
    expect(src("components/call/CallBar.tsx").match(/लिखकर जवाब दीजिए/g)?.length).toBe(1);
  });
});
