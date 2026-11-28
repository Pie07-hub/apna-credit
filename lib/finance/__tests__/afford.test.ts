import { describe, expect, it } from "vitest";
import { afford, bufferFor, reducingLoan, tenureLadder } from "@/lib/finance";

const ramesh = { dailyEarnings: 1200, dailyHousehold: 600, existingDaily: 220 };

describe("afford (brief 5.2)", () => {
  it("A1: app offer on top of Pappu's loan is tight", () => {
    const a = afford({ ...ramesh, newDaily: 200 });
    expect(a.burdenPer100).toBeCloseTo(35.0, 1);
    expect(a.spare).toBe(180);
    expect(a.buffer).toBe(120);
    expect(a.totalDailyOutgo).toBe(420);
    expect(a.verdict).toBe("tight");
  });

  it("A2: Mudra 30k over 12 months is safe, ladder picks 12", () => {
    const n = reducingLoan(30000, 12, 12).dailyEquivalent;
    const a = afford({ ...ramesh, newDaily: n });
    expect(a.burdenPer100).toBeGreaterThan(25.6);
    expect(a.burdenPer100).toBeLessThan(25.8);
    expect(Math.round(a.spare)).toBe(291);
    expect(a.verdict).toBe("safe");
    expect(tenureLadder(30000, 12, ramesh).chosen.months).toBe(12);
  });

  it("A3: Mudra 50k is tight at 12 months, safe at 18", () => {
    const l = tenureLadder(50000, 12, ramesh);
    expect(l.steps[0].months).toBe(12);
    expect(l.steps[0].afford.burdenPer100).toBeCloseTo(30.7, 1);
    expect(l.steps[0].afford.verdict).toBe("tight");
    expect(l.steps[1].afford.burdenPer100).toBeCloseTo(26.8, 1);
    expect(l.chosen.months).toBe(18);
    expect(l.chosen.afford.verdict).toBe("safe");
  });

  it("A4: overspending is risky", () => {
    const a = afford({ ...ramesh, newDaily: 400 });
    expect(a.burdenPer100).toBeCloseTo(51.7, 1);
    expect(a.spare).toBe(-20);
    expect(a.verdict).toBe("risky");
  });

  it("A5: low burden but thin spare is tight", () => {
    const a = afford({ dailyEarnings: 1000, dailyHousehold: 700, existingDaily: 0, newDaily: 250 });
    expect(a.burdenPer100).toBe(25);
    expect(a.spare).toBe(50);
    expect(a.buffer).toBe(100);
    expect(a.verdict).toBe("tight");
  });

  it("A6: buffer has a ₹50 floor", () => {
    expect(bufferFor(400)).toBe(50);
    expect(bufferFor(1200)).toBe(120);
  });

  it("ladder falls back to 12 months when nothing is safe", () => {
    const l = tenureLadder(50000, 12, { dailyEarnings: 300, dailyHousehold: 250, existingDaily: 0 });
    expect(l.chosen.months).toBe(12);
    expect(l.chosen.afford.verdict).not.toBe("safe");
    expect(l.steps).toHaveLength(3);
  });

  it("refuses a verdict without earnings", () => {
    expect(() => afford({ dailyEarnings: 0, dailyHousehold: 600, existingDaily: 0, newDaily: 100 })).toThrow();
  });
});
