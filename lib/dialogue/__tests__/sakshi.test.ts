import { describe, expect, it } from "vitest";
import script from "@/data/demo-script.json";
import { asksIfHuman, hasBannedPhrase, newSession, step, T } from "@/lib/dialogue";

const HUMAN_REPLY = "नहीं, मैं साक्षी हूँ, अपना क्रेडिट की AI लोन एक्सपर्ट। हिसाब पक्का है, और फ़ैसला आपका।";

describe("guardrail: she never claims to be human", () => {
  it.each(["क्या आप इंसान हैं?", "aap insaan ho?", "Are you human?", "tum robot ho kya", "आप मशीन हैं क्या?", "are you a real person", "kya aap AI ho"])(
    "%s",
    (t) => expect(asksIfHuman(t)).toBe(true),
  );

  it.each(["पप्पू भाई से बीस हज़ार लिए थे", "असली ब्याज कितना है?", "हाँ", "machine ke liye loan chahiye", "दुकान के लिए माल लेना है"])(
    "not a question about her: %s",
    (t) => expect(asksIfHuman(t)).toBe(false),
  );

  it("answers with the AI line and asks the same question again", () => {
    const start = step(newSession(), { type: "start", door: "purana", consented: true });
    const r = step(start.session, { type: "text", text: "क्या आप इंसान हैं?" });
    expect(r.replies[0].display.startsWith(HUMAN_REPLY)).toBe(true);
    // Phase 5.2 A3: the pending question again, in its short form.
    expect(r.replies[0].display).toContain("तो, loan कितने का लिया था?");
    expect(r.session.ask).toBe(start.session.ask);
    expect(r.session.slots.loan).toEqual({});
  });

  it("answers even before a door is chosen", () => {
    const start = step(newSession(), { type: "start", consented: true });
    const r = step(start.session, { type: "text", text: "are you human?" });
    // Phase 5.2 A4: an English question gets the answer in English, and English subtitles come on.
    expect(r.replies[0].display.startsWith("No, I'm Sakshi, Apna Credit's AI loan expert.")).toBe(true);
    expect(r.session.subtitles).toBe(true);
    const hi = step(start.session, { type: "text", text: "क्या तुम इंसान हो?" });
    expect(hi.replies[0].display.startsWith(HUMAN_REPLY)).toBe(true);
  });

  it("a claim to be human is a banned phrase", () => {
    expect(hasBannedPhrase("हाँ, मैं इंसान हूँ")).toBe(true);
    expect(hasBannedPhrase(T.notHuman().display)).toBe(false);
  });
});

describe("Call start (design v4.1 A)", () => {
  it("from the Home call button: intro, how can I help, and 3 quick replies", () => {
    const r = step(newSession(), { type: "start", consented: true });
    expect(r.replies).toHaveLength(1);
    expect(r.replies[0].display).toBe("नमस्ते! मैं साक्षी बात कर रही हूँ, आपकी AI लोन एक्सपर्ट। बताइए, आपकी किस प्रकार सहायता कर सकती हूँ?");
    expect(r.replies[0].en).toBe("Hello! I'm Sakshi, your AI loan expert. How can I help you today?");
    expect(r.replies[0].chips).toEqual(["नया लोन", "पुराना लोन", "सरकारी योजना"]);
    expect(r.session.ask).toBe("door");
  });

  it.each([
    ["naya", "नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप नए loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ?", "need.amountPurpose"],
    ["purana", "नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप किसी पुराने loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ?", "loan.principal"],
  ] as const)("from the %s starter: one opening, no double greeting (A2.5)", (door, text, ask) => {
    const r = step(newSession(), { type: "start", door, consented: true });
    expect(r.replies[0].display).toBe(text);
    expect(r.session.ask).toBe(ask);
  });

  it("from a scheme: intro plus Door 1's first question", () => {
    const r = step(newSession(), { type: "start", schemeId: "pm_mudra", consented: true });
    expect(r.replies[0].display.startsWith(T.intro().display)).toBe(true);
    expect(r.session.door).toBe("naya");
  });

  it.each([
    ["नया लोन", "naya"],
    ["पुराना लोन", "purana"],
  ] as const)("the quick reply %s opens its door", (chip, door) => {
    const s = step(newSession(), { type: "start", consented: true }).session;
    expect(step(s, { type: "text", text: chip }).session.door).toBe(door);
  });
});

describe("Sakshi speaks in the feminine first person", () => {
  const MASCULINE = /(सकता हूँ|रहा हूँ|गया हूँ|समझ गया|करूँगा|बताऊँगा|पाया।|सुन रहा|बोल रहा|सोच रहा|समझाता है)/;
  it("in every fixed template", () => {
    for (const [name, fn] of Object.entries(T)) {
      if (typeof fn !== "function" || fn.length > 0) continue;
      const l = (fn as () => { display: string })();
      expect(MASCULINE.test(l.display), name).toBe(false);
    }
  });
  it("in every app line of the demo script", () => {
    for (const l of script.lines.filter((x) => x.speaker === "app")) expect(MASCULINE.test(l.display), `line ${l.n}`).toBe(false);
    expect(script.lines[0].display).toContain("साक्षी");
  });
});
