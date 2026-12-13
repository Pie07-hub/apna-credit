// Finale F2: clear goodbyes at any question, and one 1 to 5 rating before goodbye.
import { describe, expect, it } from "vitest";
import { newSession, step, type Session } from "@/lib/dialogue";
import { feedbackLine } from "@/lib/server/timing";
import { presentReplies } from "@/lib/voice/english";

const go = (s: Session, t: string) => step(s, { type: "text", text: t });
const start = () => step(newSession(), { type: "start", consented: true }).session;
const ASK_HI = "जाने से पहले एक छोटा सा सवाल: इस बातचीत को 1 से 5 में कितने नंबर देंगे? 1 मतलब अच्छा नहीं लगा, 5 मतलब बहुत अच्छा लगा।";
const BYE = "धन्यवाद! अगली बार loan लेने से पहले एक बार पूछ लीजिएगा। अपना ख़्याल रखिए।";
const THANKS = "धन्यवाद! आपकी राय से साक्षी और बेहतर बनेगी।";
const PAPPU = "पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन";

function result(): Session {
  let s = start();
  for (const t of [PAPPU, "नहीं", "हाँ"]) s = go(s, t).session;
  expect(s.results?.door2).toBeDefined();
  return s;
}

describe("F2: goodbye at any question", () => {
  it("at the first question: 'और कुछ नहीं पूछना, धन्यवाद' asks for the rating, not 'समझ नहीं पाई'", () => {
    const r = go(start(), "और कुछ नहीं पूछना, धन्यवाद");
    expect(r.replies[0].display).toBe(ASK_HI);
    expect(r.replies[0].chips).toEqual(["1", "2", "3", "4", "5", "छोड़िए"]);
    expect(r.session.ask).toBe("feedback");
  });
  it.each(["और कुछ नहीं", "कुछ नहीं पूछना", "बस इतना ही", "बस, धन्यवाद", "धन्यवाद", "thank you", "that's all", "nothing else"])(
    "mid-flow: %s ends the call",
    (t) => {
      const mid = go(start(), "पप्पू भाई से बीस हज़ार लिए").session;
      expect(mid.ask).toBe("loan.instalment");
      expect(go(mid, t).session.ask).toBe("feedback");
    },
  );
  it("after the result: goodbye, then the save offer, then the rating", () => {
    const save = go(result(), "बस, धन्यवाद");
    expect(save.session.ask).toBe("save");
    expect(go(save.session, "नहीं").session.ask).toBe("feedback");
  });
  it("'हाँ, धन्यवाद' at a yes/no question is still yes", () => {
    const fees = go(start(), PAPPU).session;
    expect(fees.ask).toBe("loan.fees");
    const r = go(fees, "हाँ, धन्यवाद");
    expect(r.session.ask).not.toBe("feedback");
    expect(r.replies[0].display).toBe("कितनी फ़ीस कटी थी?");
  });
});

describe("F2: the rating", () => {
  const asked = () => go(start(), "धन्यवाद").session;
  it.each([
    ["4", 4],
    ["चार", 4],
    ["5", 5],
    ["five", 5],
    ["पाँच नंबर", 5],
  ])("%s is a rating: thanks, goodbye, end", (t, n) => {
    const r = go(asked(), t as string);
    expect(r.replies.map((x) => x.display)).toEqual([THANKS, BYE]);
    expect(r.replies[0].feedback).toBe(n);
    expect(r.replies.at(-1)!.endCall).toBe(true);
  });
  it.each(["छोड़िए", "", "पता नहीं", "7"])("'%s' says goodbye and ends, no re-ask", (t) => {
    const r = go(asked(), t);
    expect(r.replies.map((x) => x.display)).toEqual([BYE]);
    expect(r.replies.some((x) => x.feedback)).toBe(false);
    expect(r.replies[0].endCall).toBe(true);
    expect(r.session.ask).toBeUndefined();
  });
  it("asked once per call", () => {
    const after = go(asked(), "छोड़िए").session;
    expect(go(after, "धन्यवाद").replies.some((x) => x.display === ASK_HI)).toBe(false);
  });
  it("in English mode the question and thanks are in English", () => {
    const q = presentReplies("en", go(start(), "that's all").replies);
    expect(q[0].display).toBe("Before you go: how would you rate this call from 1 to 5? 1 means not good, 5 means very good.");
    const t = presentReplies("en", go(go(start(), "that's all").session, "four").replies);
    expect(t[0].display).toBe("Thank you! Your rating helps Sakshi get better.");
  });
  it("the server line has a number and a language only", () => {
    expect(feedbackLine({ event: "feedback", rating: 4, lang: "hi" })).toBe("[feedback] rating=4 lang=hi");
    expect(feedbackLine({ event: "feedback", rating: 5, lang: "en", text: "बहुत अच्छा" })).toBe("[feedback] rating=5 lang=en");
    expect(feedbackLine({ event: "feedback", rating: 9 })).toBeNull();
    expect(feedbackLine({ event: "feedback", rating: "4" })).toBeNull();
  });
});
