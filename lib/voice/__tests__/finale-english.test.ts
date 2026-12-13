// Finale: a caller who speaks English hears English for the rest of the call; Hindi switches back.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { newSession, step, type Reply, type Session } from "@/lib/dialogue";
import { englishSpeech, nextLang, presentReplies, type CallLang } from "@/lib/voice/english";

const DEVA = /[ऀ-ॿ]/;

/** The hook's logic, turn by turn: language from the turn, then the replies as shown and spoken. */
function call(lines: string[]) {
  let s: Session = step(newSession(), { type: "start", consented: true }).session;
  let lang: CallLang = "hi";
  const turns: { lang: CallLang; out: Reply[]; session: Session }[] = [];
  for (const t of lines) {
    const chips = s.last?.flatMap((r) => r.chips) ?? [];
    const r = step(s, { type: "text", text: t });
    lang = nextLang(lang, t, chips);
    s = r.session;
    turns.push({ lang, out: presentReplies(lang, r.replies), session: s });
  }
  return turns;
}

describe("English mode", () => {
  const PAPPU_EN = ["I took twenty thousand from Pappu bhai, 220 a day, 100 days", "no fees", "yes"];
  it("an English Pappu-style call is spoken and shown in English and ends at 70 per 100 a year", () => {
    const turns = call(PAPPU_EN);
    for (const t of turns) {
      expect(t.lang).toBe("en");
      for (const r of t.out) {
        expect(r.speak).not.toMatch(DEVA);
        expect(r.display).not.toMatch(DEVA);
      }
    }
    const last = turns.at(-1)!;
    expect(last.session.results?.door2?.cost.nominalAnnualPct).toBeGreaterThan(69);
    const said = last.out.map((r) => r.speak).join(" ");
    expect(said).toContain("per year it's about 70 rupees on every 100 rupees");
    expect(said).toContain("You'll repay 22,000 rupees in 100 days");
    expect(said).not.toContain("₹");
  });
  it("a Hindi turn mid-call switches back to Hindi", () => {
    const turns = call([...PAPPU_EN, "मेरे पास सोना है"]);
    const t = turns.at(-1)!;
    expect(t.lang).toBe("hi");
    expect(t.out.map((r) => r.speak).join(" ")).toMatch(DEVA);
  });
  it("a tapped Hindi chip, a bare yes or a number keeps English", () => {
    expect(nextLang("en", "हाँ, सही है", ["हाँ, सही है", "बदलो"])).toBe("en");
    expect(nextLang("en", "yes")).toBe("en");
    expect(nextLang("en", "220")).toBe("en");
    expect(nextLang("hi", "yes")).toBe("hi");
    expect(nextLang("hi", "What is a Mudra loan?")).toBe("en");
  });
  it("Hindi mode returns the replies untouched", () => {
    const rs = step(newSession(), { type: "start", consented: true }).replies;
    expect(presentReplies("hi", rs)).toBe(rs);
  });
});

describe("English speech", () => {
  it("says rupees the Indian way, percent in words, and no Hindi number words", () => {
    expect(englishSpeech("₹1,00,000 in hand")).toBe("1 lakh rupees in hand");
    expect(englishSpeech("₹1,75,000")).toBe("1.75 lakh rupees");
    expect(englishSpeech("₹20,000 and ₹220")).toBe("20,000 rupees and 220 rupees");
    expect(englishSpeech("It sounds like 10% over 100 days")).toBe("It sounds like 10 percent over 100 days");
    expect(englishSpeech("≈₹1,670 extra")).toBe("about 1,670 rupees extra");
    expect(englishSpeech("₹2,50,00,000")).toBe("2.5 crore rupees");
  });
  it("the hook uses live TTS, not the Hindi voice cache, and no Hindi fillers, in English mode", () => {
    const hook = readFileSync("components/useConversation.ts", "utf8");
    expect(hook).toContain('const sayOpts = { live: langRef.current === "en" };');
    expect(hook).toContain('if (langRef.current === "en") return;');
    expect(readFileSync("components/voice/speaker.ts", "utf8")).toContain("const plan = liveOnly ? null : staticPlan(c);");
  });
});
