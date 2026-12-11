// Phase 5.2 A: the 30 judge questions, their golden answers, and the checks every live answer must pass.
import { describe, expect, it } from "vitest";
import { newSession, step } from "../machine";
import {
  GOLDEN,
  NO_ANSWER,
  checkLiveAnswer, unknownNumbers,
  isQuestionTurn,
  matchGolden,
  mostlyEnglish,
  sentenceCount,
  validateLiveAnswer,
} from "../offscript";
import type { Session } from "../types";

const ENGLISH = new Set(["mudra_en", "free_en", "speak_english"]);
const inCall = (door?: "purana" | "naya"): Session => step(newSession(), { type: "start", consented: true, door }).session;
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

describe("A5: the 30 judge questions", () => {
  it("there are 30, each with a unique id", () => {
    expect(GOLDEN).toHaveLength(30);
    expect(new Set(GOLDEN.map((g) => g.id)).size).toBe(30);
  });

  for (const g of GOLDEN) {
    describe(`${g.id}: ${g.q}`, () => {
      it("its own question matches it", () => {
        expect(matchGolden(g.q)?.id).toBe(g.id);
      });
      it("passes the A3 rules in Hindi and English, at most about 35 words", () => {
        // Phase 5.3 0b: an explanation from data/explanations.json may use up to 4 short sentences.
        if (g.explain) {
          expect(sentenceCount(g.hi)).toBeLessThanOrEqual(4);
          expect(words(g.hi)).toBeLessThanOrEqual(55);
          expect(unknownNumbers(g.hi)).toEqual([]);
          return;
        }
        expect(checkLiveAnswer(g.hi, false)).toEqual({ ok: true });
        expect(checkLiveAnswer(g.en, true)).toEqual({ ok: true });
        expect(sentenceCount(g.hi)).toBeLessThanOrEqual(2);
        expect(words(g.hi)).toBeLessThanOrEqual(40);
      });
      it("the reducer says it, then steers back to the pending question", () => {
        for (const door of ["purana", "naya", undefined] as const) {
          const s = inCall(door);
          const r = step(s, { type: "text", text: g.q });
          const first = r.replies.find((x) => x.answerId === g.id);
          expect(first, `${door}`).toBeDefined();
          const said = ENGLISH.has(g.id) ? g.en : g.hi;
          expect(first!.display.startsWith(said), first!.display).toBe(true);
          // Never replaced by the safe generic line: every number passed the digit check.
          expect(first!.display).not.toContain("माफ़ कीजिए, अभी ये हिसाब नहीं दिखा सकती");
          // The pending question is still pending (or resumes after a red flag).
          if (r.session.phase !== "RED_FLAG") expect(r.session.ask).toBe(s.ask);
          expect(r.session.slots).toEqual(s.slots);
        }
      });
    });
  }

  it("Q21 keeps the red-flag card; a visit home still says 112", () => {
    const s = inCall("purana");
    const q21 = step(s, { type: "text", text: "लोन ऐप वाले धमका रहे हैं, क्या करूँ?" });
    expect(q21.session.phase).toBe("RED_FLAG");
    expect(q21.replies[0].cards).toEqual([{ type: "safety", kind: "red_flag" }]);
    expect(q21.replies[0].display).toContain("1930");
    const home = step(s, { type: "text", text: "recovery wale ghar aa gaye, dhamki de rahe hain" });
    expect(home.replies[0].display).toContain("112");
  });

  it("a number in the turn means an answer, not a question", () => {
    expect(matchGolden("दुकान के लिए पचास हज़ार चाहिए, मुद्रा मिलेगा क्या?")).toBeUndefined();
    expect(matchGolden("gold loan और FD के बारे में पता है आपको?")).toBeUndefined();
  });
});

describe("A3: checks on a live answer", () => {
  it("accepts a short Hindi answer with pack numbers only", () => {
    expect(checkLiveAnswer("CIBIL स्कोर 300 से 900 तक होता है। समय पर EMI भरिए।")).toEqual({ ok: true });
  });
  it("refuses three sentences, over 260 characters, a 6-digit run, and banned words", () => {
    expect(checkLiveAnswer("एक बात। दूसरी बात। तीसरी बात।").ok).toBe(false);
    expect(checkLiveAnswer("अ".repeat(261)).ok).toBe(false);
    expect(checkLiveAnswer("मेरा नंबर 98765 43210 है।").ok).toBe(false);
    expect(checkLiveAnswer("लोन की गारंटी है।").ok).toBe(false);
    expect(checkLiveAnswer("It will be approved.", true).ok).toBe(false);
    expect(checkLiveAnswer("Guaranteed loan.", true).ok).toBe(false);
  });
  it("refuses a number the pack does not state, in digits or in Hindi words", () => {
    expect(checkLiveAnswer("ब्याज लगभग ₹437 होगा।").ok).toBe(false);
    expect(checkLiveAnswer("ब्याज लगभग चार सौ सैंतीस रुपये होगा।").ok).toBe(false);
    expect(checkLiveAnswer("ब्याज लगभग ₹9 से ₹10 है।").ok).toBe(true);
  });
  it("Hindi when asked in Hindi, English when asked in English", () => {
    expect(checkLiveAnswer("Mudra is a loan for shops.", false).ok).toBe(false);
    expect(checkLiveAnswer("मुद्रा लोन दुकान के लिए है।", true).ok).toBe(false);
  });
  it("validateLiveAnswer needs both fields to pass", () => {
    expect(validateLiveAnswer({ answer: "मुद्रा लोन दुकान के लिए है।", en: "Mudra is a loan for shops." })).toEqual({ hi: "मुद्रा लोन दुकान के लिए है।", en: "Mudra is a loan for shops." });
    expect(validateLiveAnswer({ answer: "मुद्रा लोन दुकान के लिए है।", en: "Guaranteed." })).toBeUndefined();
    expect(validateLiveAnswer("x")).toBeUndefined();
  });
  it("the cms.rbi.org.in address is not a sentence break", () => {
    expect(sentenceCount("शिकायत cms.rbi.org.in पर कीजिए। फिर 1930 पर कॉल कीजिए।")).toBe(2);
  });
});

describe("A3: live fallback in the reducer", () => {
  it("an off-topic question no golden answer covers is flagged, and the template steers back", () => {
    const s = inCall();
    const r = step(s, { type: "text", text: "home loan के बारे में बताइए" });
    expect(r.offScript).toBe(true);
    const f = step(s, { type: "text", text: "home loan के बारे में बताइए", answer: "fallback" });
    expect(f.replies[0].display).toBe(`${NO_ANSWER.hi} तो, नया loan चाहिए या पुराना loan चल रहा है?`);
    expect(f.replies[0].answerKind).toBe("fallback");
    expect(f.offScript).toBeUndefined();
  });
  it("a checked live answer is said, then the short question", () => {
    const s = inCall("purana");
    const r = step(s, { type: "text", text: "cricket match kaun jeeta?" });
    expect(r.offScript).toBe(true);
    const live = step(s, { type: "text", text: "cricket match kaun jeeta?", answer: { hi: "ये जानकारी मेरे पास नहीं है।", en: "I don't have that information." } });
    expect(live.replies[0].display).toBe("ये जानकारी मेरे पास नहीं है। तो, loan कितने का लिया था?");
    expect(live.replies[0].answerKind).toBe("live");
    expect(live.session.ask).toBe(s.ask);
  });
  it("a slot answer is never flagged", () => {
    const s = inCall("purana");
    expect(step(s, { type: "text", text: "बीस हज़ार लिए थे" }).offScript).toBeUndefined();
  });
});

describe("A4: English speakers", () => {
  it("60% Latin letters with English words is English; Roman Hindi is not", () => {
    expect(mostlyEnglish("What is a Mudra loan?")).toBe(true);
    expect(mostlyEnglish("Is this app free?")).toBe(true);
    expect(mostlyEnglish("mudra loan kya hai")).toBe(false);
    expect(mostlyEnglish("bees hazaar liye the")).toBe(false);
    expect(mostlyEnglish("मुद्रा लोन क्या है")).toBe(false);
  });
  it("subtitles turn on and stay on; the core flow stays Hindi", () => {
    const s = inCall("purana");
    const r = step(s, { type: "text", text: "What is a Mudra loan?" });
    expect(r.session.subtitles).toBe(true);
    expect(r.replies[0].display.startsWith("A Mudra loan is")).toBe(true);
    expect(r.replies[0].display).toContain("तो, loan कितने का लिया था?");
    const next = step(r.session, { type: "text", text: "बीस हज़ार" });
    expect(next.session.subtitles).toBe(true);
    expect(/[ऀ-ॿ]/.test(next.replies[0].display)).toBe(true);
  });
  it("a question word or ? is a question", () => {
    expect(isQuestionTurn("ये क्या है")).toBe(true);
    expect(isQuestionTurn("how does it work")).toBe(true);
    expect(isQuestionTurn("बीस हज़ार")).toBe(false);
  });
});
