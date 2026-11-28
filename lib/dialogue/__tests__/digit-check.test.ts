import { describe, expect, it } from "vitest";
import { allowedNumbers, digitCheck, hasBannedPhrase, newSession, numbersIn, step, toSpeech, type Session } from "@/lib/dialogue";

function door2Done(): Session {
  let s = step(newSession(), { type: "start" }).session;
  for (const t of ["haan", "Pappu bhai se bees hazaar liye the, roz do sau bees deta hoon, baasath din de chuka hoon", "sau din", "nahi", "haan"]) {
    s = step(s, { type: "text", text: t }).session;
  }
  return s;
}

describe("M9: digit check", () => {
  const s = door2Done();
  const allowed = allowedNumbers(s);
  it('rejects "lagbhag ₹71" when the engine says 70', () => {
    expect(s.results!.door2!.cost.nominalAnnualPct).toBeCloseTo(70.06, 1);
    expect(digitCheck("हर सौ रुपये पे लगभग ₹71 है।", allowed)).toEqual({ ok: false, bad: [71] });
    expect(digitCheck("lagbhag ₹71", allowed).ok).toBe(false);
  });
  it("passes the engine's own shown forms", () => {
    expect(digitCheck("लगभग ₹70 (≈70.1% saalana)", allowed).ok).toBe(true);
    expect(digitCheck("आप लगभग ₹1,670 ज़्यादा दे रहे हैं। ₹8,360 और 38 दिन बाकी।", allowed).ok).toBe(true);
    expect(digitCheck("लगभग ₹334", allowed).ok).toBe(true);
  });
  it("rejects a number from nowhere", () => {
    expect(digitCheck("₹5,000 बचेंगे", allowed)).toEqual({ ok: false, bad: [5000] });
    expect(digitCheck("₹१,६७१", allowed).bad).toEqual([1671]);
  });
  it("allows the helplines", () => {
    expect(digitCheck("112, 1930, 14416", allowedNumbers(newSession())).ok).toBe(true);
  });
  it("reads Indian grouping and decimals", () => {
    expect(numbersIn("₹1,50,000 और 70.1")).toEqual([150000, 70.1]);
  });
});

describe("banned phrases", () => {
  it.each(["Loan pakka milega", "approve ho jayega", "main loan dilwa dunga", "Guaranteed approval", "आपने गलती की"])("%s", (t) => {
    expect(hasBannedPhrase(t)).toBe(true);
  });
  it("allows the disclaimer", () => {
    expect(hasBannedPhrase("ये सिर्फ़ जानकारी है, लोन की गारंटी नहीं; अपना क्रेडिट लोन नहीं देता।")).toBe(false);
  });
});

describe("speech text", () => {
  it("says amounts in words and helplines digit by digit", () => {
    expect(toSpeech("₹8,360 बाकी")).toBe("आठ हज़ार तीन सौ साठ रुपये बाकी");
    expect(toSpeech("100 दिन")).toBe("सौ दिन");
    expect(toSpeech("₹1,500 फ़ीस")).toBe("पंद्रह सौ रुपये फ़ीस");
    expect(toSpeech("₹1,670")).toBe("एक हज़ार छह सौ सत्तर रुपये");
    expect(toSpeech("14416 पर")).toBe("एक चार चार एक छह पर");
  });
});
