import { describe, expect, it } from "vitest";
import {
  HINDI_NUMBERS,
  formatINR,
  oneDecimal,
  roundDerivedTotal,
  roundInstalment,
  rupees,
  toHindiWords,
} from "@/lib/finance";

describe("formatting (E20)", () => {
  it("uses Indian digit grouping", () => {
    expect(formatINR(150000)).toBe("1,50,000");
    expect(formatINR(8360)).toBe("8,360");
    expect(formatINR(999)).toBe("999");
    expect(formatINR(10000000)).toBe("1,00,00,000");
    expect(formatINR(-1670)).toBe("-1,670");
    expect(rupees(28500)).toBe("₹28,500");
  });

  it("rounds derived numbers per the card rules", () => {
    expect(roundInstalment(88.85)).toBe(89);
    expect(roundDerivedTotal(1666.14)).toBe(1670);
    expect(roundDerivedTotal(6441.29)).toBe(6440);
    expect(roundDerivedTotal(333.86)).toBe(334);
    expect(oneDecimal(70.0561)).toBe("70.1");
  });

  it("writes numbers as Hindi words for TTS", () => {
    expect(toHindiWords(8360)).toBe("आठ हज़ार तीन सौ साठ");
    expect(toHindiWords(4442)).toBe("चार हज़ार चार सौ बयालीस");
    expect(toHindiWords(150000)).toBe("एक लाख पचास हज़ार");
    expect(toHindiWords(99)).toBe("निन्यानवे");
    expect(toHindiWords(1670)).toBe("एक हज़ार छह सौ सत्तर");
    expect(toHindiWords(220)).toBe("दो सौ बीस");
    expect(toHindiWords(0)).toBe("शून्य");
  });

  it("has every number from 1 to 99 exactly once", () => {
    expect(HINDI_NUMBERS.map((h) => h.n)).toEqual(Array.from({ length: 99 }, (_, i) => i + 1));
  });
});
