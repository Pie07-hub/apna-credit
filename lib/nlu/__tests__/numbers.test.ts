import { describe, expect, it } from "vitest";
import { normalise, parseNumber, parseNumbers } from "@/lib/nlu";

describe("numbers (brief 5.4)", () => {
  it("N1: bees hazaar", () => {
    expect(parseNumber("bees hazaar")).toBe(20000);
    expect(parseNumber("बीस हज़ार")).toBe(20000);
    expect(parseNumber("bees hajar")).toBe(20000);
  });

  it("N2: do sau bees", () => {
    expect(parseNumber("do sau bees")).toBe(220);
    expect(parseNumber("दो सौ बीस")).toBe(220);
  });

  it("N3: sau din", () => {
    expect(parseNumber("sau din")).toBe(100);
    expect(parseNumber("सौ दिन")).toBe(100);
  });

  it("N4: digit forms", () => {
    for (const s of ["20k", "20K", "20,000", "₹20,000", "20000", "Rs 20000", "rs.20000"]) expect(parseNumber(s)).toBe(20000);
    expect(parseNumber("1,50,000")).toBe(150000);
    expect(parseNumber("२२०")).toBe(220);
  });

  it("N5: fractions", () => {
    expect(parseNumber("dhai sau")).toBe(250);
    expect(parseNumber("dedh lakh")).toBe(150000);
    expect(parseNumber("sava sau")).toBe(125);
    expect(parseNumber("saadhe teen hazaar")).toBe(3500);
    expect(parseNumber("paune do sau")).toBe(175);
    expect(parseNumber("ढाई सौ")).toBe(250);
    expect(parseNumber("डेढ़ लाख")).toBe(150000);
    expect(parseNumber("साढ़े तीन हज़ार")).toBe(3500);
  });

  it("N6: compound forms", () => {
    expect(parseNumber("ek hazaar chhah sau sattar")).toBe(1670);
    expect(parseNumber("pandrah sau")).toBe(1500);
    expect(parseNumber("barah sau")).toBe(1200);
    expect(parseNumber("पंद्रह सौ")).toBe(1500);
    expect(parseNumber("do lakh pachas hazaar")).toBe(250000);
    expect(parseNumber("20 hazaar")).toBe(20000);
  });

  it("N7: baasath", () => {
    expect(parseNumber("baasath")).toBe(62);
    expect(parseNumber("basath")).toBe(62);
    expect(parseNumber("बासठ")).toBe(62);
  });

  it("keeps separate numbers separate", () => {
    expect(parseNumbers("kamaai barah sau, ghar ka kharcha chhah sau")).toEqual([1200, 600]);
    expect(parseNumbers("bees hazaar, do sau bees, baasath din")).toEqual([20000, 220, 62]);
  });

  it("speech without punctuation still splits sensibly", () => {
    expect(parseNumbers("har mahine chhah hazaar pandrah sau fees")).toEqual([6000, 1500]);
    expect(parseNumbers("bees hazaar do sau bees")).toEqual([20220]);
    expect(parseNumbers("1200 600")).toEqual([1200, 600]);
  });

  it("ek app is not 1, and de do is not 2", () => {
    expect(parseNumbers("ek app tees hazaar de raha hai")).toEqual([30000]);
    expect(parseNumbers("mujhe de do")).toEqual([]);
    expect(parseNumbers("ek din")).toEqual([1]);
  });

  it("collisions: tees vs teis, saath vs saat", () => {
    expect(parseNumber("tees")).toBe(30);
    expect(parseNumber("teis")).toBe(23);
    expect(parseNumber("saath")).toBe(60);
    expect(parseNumber("saat")).toBe(7);
    expect(parseNumber("उनासी")).toBe(79);
    expect(parseNumber("उन्यासी")).toBe(79);
  });

  it("N17: रोज़ and रोज normalise the same", () => {
    expect(normalise("रोज़")).toBe(normalise("रोज"));
    expect(normalise("हाँ")).toBe(normalise("हां"));
    expect(normalise("roz")).toBe(normalise("roj"));
    expect(normalise("hazaar")).toBe(normalise("hajar"));
  });
});
