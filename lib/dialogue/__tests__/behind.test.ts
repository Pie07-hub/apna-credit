// Finale B1: "हिसाब देखिए" on the old-loan card, for the Pappu loan.
import { describe, expect, it } from "vitest";
import { behindTheNumber, newSession, step, type Session } from "@/lib/dialogue";

function pappu() {
  let s: Session = step(newSession(), { type: "start", consented: true, door: "purana" }).session;
  for (const t of ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं", "हाँ"]) s = step(s, { type: "text", text: t }).session;
  return s.results!.door2!;
}

describe("behind the number: Pappu", () => {
  const steps = behindTheNumber(pappu());
  const by = (k: string) => steps.find((s) => s.k === k)!.hi;
  it("walks from ₹220 a day to ₹70 per ₹100 a year, in order", () => {
    expect(steps.map((s) => s.k)).toEqual(["हाथ में आए", "किस्तें", "कुल लौटाएँगे", "असली दर (IRR)", "साल का हिसाब", "इतना क्यों", "बैंक सैंपल"]);
    expect(by("हाथ में आए")).toBe("हाथ में ₹20,000 आए।");
    expect(by("किस्तें")).toBe("रोज़ ₹220, 100 किस्तें।");
    expect(by("कुल लौटाएँगे")).toBe("₹220 × 100 = ₹22,000, यानी ₹2,000 ऊपर से।");
    expect(by("असली दर (IRR)")).toContain("हर दिन लगभग 0.192%।");
    expect(by("साल का हिसाब")).toBe("साल में 365 किस्तें: 0.192% × 365 = हर ₹100 पे साल का लगभग ₹70 (≈70.1%)।");
    expect(by("बैंक सैंपल")).toBe("वही पैसा, वही किस्तें, 12% सालाना घटते बैलेंस पर: ब्याज लगभग ₹334। आप लगभग ₹1,670 ज़्यादा दे रहे हैं।");
  });
  it("a fee shows how the cash in hand comes out", () => {
    const d = pappu();
    const withFee = { ...d, terms: { ...d.terms, fees: 500 }, cost: { ...d.cost, cashReceived: 19500 } };
    expect(behindTheNumber(withFee)[0].hi).toBe("₹20,000 लिए, ₹500 फ़ीस कटी, तो हाथ में ₹19,500 आए।");
  });
  it("has no em dash and an English line for each step", () => {
    for (const s of steps) {
      expect(s.hi + s.en).not.toContain("—");
      expect(s.en.length).toBeGreaterThan(5);
    }
  });
});
