// Parser gaps found in the Gate 1 review.
import { describe, expect, it } from "vitest";
import { detectIntent, extractSlots } from "@/lib/nlu";
import { loanCost as cost } from "@/lib/finance";

describe("review gap (a): door purana phrases", () => {
  it.each([
    "purane loan ka hisaab",
    "purana loan",
    "loan chal raha hai",
    "pehle se loan hai",
    "पुराने लोन का हिसाब",
    "पुराना लोन",
    "लोन चल रहा है",
    "पहले से लोन है",
  ])("%s -> door purana", (s) => {
    expect(extractSlots(s).door).toBe("purana");
    expect(detectIntent(s)).toMatchObject({ intent: "door_purana", door: "purana" });
  });
  it("a new need still wins over an old loan", () => {
    expect(extractSlots("pehle se loan hai, par naya chahiye").door).toBe("naya");
  });
});

describe("review gap (b): haath mein X mile", () => {
  it("sets cash received, so fees are the difference (E18)", () => {
    const x = extractSlots("10000 ka loan, haath mein 9000 mile, sau din roz sau");
    expect(x.loan).toMatchObject({ principal: 10000, inHand: 9000, fees: 1000, instalment: 100, frequency: "daily", count: 100 });
    expect(x.unbound).toEqual([]);
    const c = cost({ principal: 10000, fees: x.loan.fees!, instalment: 100, frequency: "daily", count: 100 });
    expect(c.ok && c.nominalAnnualPct).toBeGreaterThan(77.3);
    expect(c.ok && c.nominalAnnualPct).toBeLessThan(77.9);
  });
  it("Devanagari", () => {
    const x = extractSlots("दस हज़ार का लोन, हाथ में नौ हज़ार मिले, सौ दिन रोज़ सौ");
    expect(x.loan).toMatchObject({ principal: 10000, fees: 1000, instalment: 100, count: 100 });
  });
});

describe("review gap (c): an amount with no cue binds to principal", () => {
  it("group loan das hazaar, har hafte gyarah sau, das hafte", () => {
    const x = extractSlots("group loan das hazaar, har hafte gyarah sau, das hafte");
    expect(x.loan).toMatchObject({ principal: 10000, instalment: 1100, frequency: "weekly", count: 10, lenderType: "mfi" });
  });
  it("works without the word loan", () => {
    const x = extractSlots("das hazaar, har hafte gyarah sau, das hafte");
    expect(x.loan).toMatchObject({ principal: 10000, instalment: 1100, count: 10 });
  });
  it("does not steal an answer to another question", () => {
    const x = extractSlots("sau", { expects: "loan.count" });
    expect(x.loan.principal).toBeUndefined();
    expect(x.loan.count).toBe(100);
  });
});
