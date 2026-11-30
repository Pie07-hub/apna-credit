// Phase 4.3: long or tricky turns also go to the LLM helper; the rules' numbers win, the LLM wins on intent.
import { describe, expect, it } from "vitest";
import { answerType, newSession, step, type Session } from "@/lib/dialogue";
import { canonicalText, llmOverrides, wantsSecondOpinion, type Understood } from "@/lib/voice/understand";

describe("wantsSecondOpinion", () => {
  it("long turns, question words and negations on non-yes/no questions", () => {
    expect(wantsSecondOpinion("मेरे पास एक FD भी है, उससे क्या हो सकता है?", "amount")).toBe(true);
    expect(wantsSecondOpinion("बताओ कैसे मिलेगा?", "yes_no")).toBe(true);
    expect(wantsSecondOpinion("कोई offer नहीं", "amount")).toBe(true);
    expect(wantsSecondOpinion("नहीं", "yes_no")).toBe(false);
    expect(wantsSecondOpinion("बीस हज़ार", "amount")).toBe(false);
  });
});

describe("llmOverrides", () => {
  it("only global intents, and never when the rules stored a number", () => {
    expect(llmOverrides({ intent: "switch_door", door: "purana" }, false)).toBe(true);
    expect(llmOverrides({ intent: "switch_door", door: "purana" }, true)).toBe(false);
    expect(llmOverrides({ intent: "small_talk", smallTalk: "thanks" }, false)).toBe(false);
    expect(llmOverrides({ intent: "answer", amount: 5 }, false)).toBe(false);
    expect(llmOverrides(null, false)).toBe(false);
    expect(llmOverrides({ intent: "product_question", topic: "fd" }, false, true)).toBe(false);
  });
});

/** The app's merge, run against a mocked helper. */
function turn(prev: Session, text: string, mock: Understood | null) {
  let res = step(prev, { type: "text", text });
  const a = prev.ask!;
  if (res.missed && mock) {
    const canon = canonicalText(res.missed, mock);
    if (canon) {
      const again = step(prev, { type: "text", text: canon, shown: text });
      if (!again.missed) res = again;
    }
  } else if (wantsSecondOpinion(text, answerType(a))) {
    const canon = mock && canonicalText(a, mock);
    const moved = res.session.ask !== prev.ask || res.session.door !== prev.door;
    if (canon && llmOverrides(mock, !!res.session.lastSet?.length, moved)) {
      const again = step(prev, { type: "text", text: canon, shown: text });
      if (!again.missed) res = again;
    }
  }
  return res;
}

describe("live calls with a mocked helper", () => {
  it("call B: a misheard switch said at length is caught by the helper", () => {
    let s = step(newSession(), { type: "start", consented: true }).session;
    s = turn(s, "नया लोन", null).session;
    // Words the rules do not know as a switch; the helper reads the intent.
    const r = turn(s, "अरे वो वाला नहीं, जो चल रहा है उसका हिसाब करना है मुझे", { intent: "switch_door", door: "purana" });
    expect(r.session.door).toBe("purana");
    expect(r.replies[0].display.startsWith("जी, ठीक है, पुराने loan की बात करते हैं।")).toBe(true);
  });

  it("call B: the helper never overrides an amount the rules took", () => {
    let s = step(newSession(), { type: "start", consented: true }).session;
    s = turn(s, "नया लोन", null).session;
    const r = turn(s, "लगभग ₹50,000 चाहिए और दुकान के लिए चाहिए मुझे।", { intent: "product_question", topic: "mudra" });
    expect(r.session.slots.need.amount).toBe(50000);
    expect(r.session.ask).toBe("offer.has");
  });

  it("call A: the FD question is answered with or without the helper", () => {
    let s = step(newSession(), { type: "start", consented: true }).session;
    for (const t of ["पुराना loan", "बीस हज़ार लिए, रोज़ 220, सौ दिन", "नहीं", "हाँ", "हाँ, पूछिए", "हाँ मेरे पास ये सोना पड़ा हुआ है थोड़ा।"]) s = turn(s, t, null).session;
    for (const mock of [null, { intent: "product_question", topic: "fd" } as Understood]) {
      const r = turn(s, "मेरे पास एक FD भी है, उससे क्या हो सकता है?", mock);
      expect(r.replies[0].display).toContain("FD पर लोन");
      expect(r.session.slots.assets).toMatchObject({ gold: true, fd: true });
    }
  });
});
