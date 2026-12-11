// Phase 5.2 F1: rule gaps the dialogue fuzz (npm run stress) found, kept fixed.
import { describe, expect, it } from "vitest";
import { detectIntent, extractSlots, parseNumbers, tokenize } from "@/lib/nlu";

describe("F1: English number words", () => {
  it.each([
    ["two thousand two hundred", 2200],
    ["one lakh fifty thousand", 150000],
    ["twenty five thousand", 25000],
    ["one hundred sixty", 160],
    ["three thousand six hundred thirty", 3630],
  ])("%s is %i", (t, n) => expect(parseNumbers(t)).toEqual([n]));
  it("'one' alone is still the article, not ₹1", () => expect(parseNumbers("one app se liya")).toEqual([]));
});

describe("F1: a stray । from speech-to-text inside a number", () => {
  it("before हज़ार or लाख the number goes on", () => {
    expect(parseNumbers("एक लाख पचहत्तर। हज़ार")).toEqual([175000]);
    expect(parseNumbers("1। लाख लिए थे")).toEqual([100000]);
  });
  it("a word number before सौ joins; a digit before सौ does not", () => {
    expect(parseNumbers("पाँच। सौ फ़ीस कटी थी")).toEqual([500]);
    expect(parseNumbers("बीस हज़ार लिए, रोज़ 220, सौ दिन")).toEqual([20000, 220, 100]);
  });
});

describe("F1: words glued together by speech-to-text", () => {
  it.each([
    ["दसहजारलिए थे", "दस|हजार|लिए|थे"],
    ["एकलाखपचास हज़ार", "एक|लाख|पचास|हजार"],
    ["पाँच सौफ़ीस कटी थी", "पांच|सौ|फीस|कटी|थी"],
    ["loan लिया थासमूह से", "loan|लिया|था|समूह|से"],
    ["loan लिया थाजीजा से", "loan|लिया|था|जीजा|से"],
  ])("%s", (t, want) => expect(tokenize(t).map((x) => x.norm).join("|")).toBe(want));
  it("ordinary words stay whole", () => {
    expect(tokenize("सौदा एकदम दोस्त नौकरी मरना").length).toBe(5);
  });
  it("'जीना नहीं है' is never split, so distress is still heard", () => {
    expect(tokenize("जीना नहीं है अब")[0].norm).toBe(tokenize("जीना")[0].norm);
    expect(detectIntent("जीना नहीं है अब").intent).toBe("distress");
  });
  it("a glued 'था' is never a lender's name", () => {
    expect(extractSlots("₹60,000 का loan लिया थासमूह से 60 दिन तक रोज़ 1,060 की किस्त").loan.lenderName).toBeUndefined();
  });
});

describe("F1: a tenure in years", () => {
  it("'एक साल' with a monthly instalment is 12 months, 'डेढ़ साल' 18", () => {
    expect(extractSlots("हर महीने 2,200, एक साल").loan).toMatchObject({ count: 12, frequency: "monthly" });
    expect(extractSlots("डेढ़ साल", { expects: "loan.count", frequency: "monthly" }).loan.count).toBe(18);
    expect(extractSlots("2 years", { expects: "loan.count", frequency: "weekly" }).loan.count).toBe(104);
  });
  it("with no frequency known, a year count is left alone, never read as 1", () => {
    expect(extractSlots("एक साल", { expects: "loan.count" }).loan.count).toBeUndefined();
  });
  it("'साल का 24 टका' is still a quoted rate, not a tenure", () => {
    expect(extractSlots("सालाना 24 टका").loan.count).toBeUndefined();
  });
});

describe("F3: repeated misreads from the voice run", () => {
  it("'महीने के पाँच हज़ार' and 'हफ़्ते का आठ सौ' carry the frequency", () => {
    expect(extractSlots("महीने के पाँच हज़ार", { expects: "loan.instalment" }).loan).toMatchObject({ instalment: 5000, frequency: "monthly" });
    expect(extractSlots("हफ़्ते के आठ सौ देती हूँ", { expects: "loan.instalment" }).loan).toMatchObject({ instalment: 800, frequency: "weekly" });
  });
  it("'सौ दिन के लिए' is still a count", () => {
    expect(extractSlots("सौ दिन के लिए").loan.count).toBe(100);
  });
  it("'बच्चों की फ़र्ज़ के लिए' (फ़ीस misheard) is personal; a business word still wins", () => {
    expect(extractSlots("बच्चों की फ़र्ज़ के लिए 20,000 चाहिए").need.purpose).toBe("personal");
    expect(extractSlots("बच्चों के कपड़ों की दुकान के लिए 20,000 चाहिए").need.purpose).toBe("business");
  });
});
