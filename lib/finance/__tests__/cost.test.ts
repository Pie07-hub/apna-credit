import { describe, expect, it } from "vitest";
import {
  analyseExistingLoan,
  balance,
  benchmark,
  goldNeeded,
  loanCost,
  quotedRateToAnnual,
  reducingLoan,
  roundDerivedTotal,
  roundUpThousand,
  savingVsOffer,
  scaleTerms,
  wholeRate,
  type CostResult,
  type LoanTerms,
} from "@/lib/finance";

const between = (x: number, lo: number, hi: number) => {
  expect(x).toBeGreaterThanOrEqual(lo);
  expect(x).toBeLessThanOrEqual(hi);
};

function ok(terms: LoanTerms): CostResult {
  const r = loanCost(terms);
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r;
}

const pappu: LoanTerms = { principal: 20000, fees: 0, instalment: 220, frequency: "daily", count: 100 };
const appOffer: LoanTerms = { principal: 30000, fees: 1500, instalment: 6000, frequency: "monthly", count: 6 };

describe("loanCost (brief 5.1)", () => {
  it("E1: Pappu bhai, 20,000 for 220 x 100 daily", () => {
    const c = ok(pappu);
    between(c.periodicRate * 100, 0.1918, 0.1921);
    between(c.nominalAnnualPct, 69.5, 70.5);
    expect(c.nominalAnnualPct).toBeCloseTo(70.06, 1);
    between(c.effectiveAnnualPct, 101, 101.7);
    expect(c.totalInterest).toBe(2000);
    expect(c.totalRepay).toBe(22000);
    expect(c.flatPer100Term).toBeCloseTo(10, 6);
    expect(c.dailyEquivalent).toBe(220);
    expect(wholeRate(c.nominalAnnualPct)).toBe(70);
  });

  it("E2: 2,000 fee cut upfront doubles the cost", () => {
    const c = ok({ ...pappu, fees: 2000 });
    expect(c.cashReceived).toBe(18000);
    between(c.nominalAnnualPct, 149.5, 151.5);
    expect(c.totalInterest).toBe(4000);
  });

  it("E3: 10,000 for 1,100 weekly x 10", () => {
    const c = ok({ principal: 10000, fees: 0, instalment: 1100, frequency: "weekly", count: 10 });
    between(c.nominalAnnualPct, 91.5, 92.7);
    between(c.effectiveAnnualPct, 148.5, 150);
  });

  it("E4: flat 2% a month, 50,000 for 5,166.67 x 12", () => {
    const c = ok({ principal: 50000, fees: 0, instalment: 5166.67, frequency: "monthly", count: 12 });
    between(c.nominalAnnualPct, 41.2, 42.2);
    between(c.effectiveAnnualPct, 50.2, 51.2);
  });

  it("E8: zero interest", () => {
    const c = ok({ principal: 12000, fees: 0, instalment: 1000, frequency: "monthly", count: 12 });
    expect(c.nominalAnnualPct).toBe(0);
    expect(c.totalInterest).toBe(0);
  });

  it("E9: repayments below cash received is an error", () => {
    const r = loanCost({ principal: 10000, fees: 0, instalment: 500, frequency: "monthly", count: 10 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("NEGATIVE_COST_ERROR");
  });

  it("E11: app offer, 30,000 with 1,500 fee, 6,000 x 6 monthly", () => {
    const c = ok(appOffer);
    expect(c.cashReceived).toBe(28500);
    between(c.nominalAnnualPct, 84.8, 85.9);
    expect(wholeRate(c.nominalAnnualPct)).toBe(85);
    expect(c.totalInterest).toBe(7500);
    expect(c.dailyEquivalent).toBe(200);
  });

  it("E18: 10,000 loan, 9,000 in hand, 100 daily x 100", () => {
    const c = ok({ principal: 10000, fees: 1000, instalment: 100, frequency: "daily", count: 100 });
    between(c.nominalAnnualPct, 77.3, 77.9);
    expect(wholeRate(c.nominalAnnualPct)).toBe(78);
  });

  it("E19: 10,000 for 1,150 weekly x 10", () => {
    const c = ok({ principal: 10000, fees: 0, instalment: 1150, frequency: "weekly", count: 10 });
    between(c.nominalAnnualPct, 136.2, 136.8);
    expect(wholeRate(c.nominalAnnualPct)).toBe(137);
  });

  it("rejects incomplete terms", () => {
    const r = loanCost({ ...pappu, count: 0 });
    expect(r.ok).toBe(false);
  });
});

describe("sample bank comparison", () => {
  it("E5: 12% reducing, 20,000 daily x 100", () => {
    const b = reducingLoan(20000, 12, 100, "daily");
    between(b.instalment, 203.3, 203.4);
    between(b.totalInterest, 332, 336);
  });

  it("E6: 24% reducing, same loan", () => {
    const b = reducingLoan(20000, 24, 100, "daily");
    between(b.instalment, 206.66, 206.76);
    between(b.totalInterest, 669, 674);
  });

  it("E7: overpay versus the 12% sample, shown as about 1,670", () => {
    const bm = benchmark(ok(pappu), 12);
    between(bm.benchmarkInterest, 332, 336);
    between(bm.overpay, 1664, 1668);
    expect(bm.isFair).toBe(false);
    expect(roundDerivedTotal(bm.overpay)).toBe(1670);
    expect(roundDerivedTotal(bm.benchmarkInterest)).toBe(334);
  });

  it("a loan cheaper than the sample is fair", () => {
    const bm = benchmark(ok({ principal: 12000, fees: 0, instalment: 1000, frequency: "monthly", count: 12 }));
    expect(bm.isFair).toBe(true);
  });

  it("E10: balance after 62 of 100 paid", () => {
    const b = balance({ ...pappu, paid: 62 });
    expect(b).not.toBeNull();
    expect(b!.remainingAmount).toBe(8360);
    expect(b!.remainingCount).toBe(38);
    expect(b!.remainingDays).toBe(38);
    expect(balance(pappu)).toBeNull();
  });

  it("analyseExistingLoan bundles Door 2 results", () => {
    const r = analyseExistingLoan({ ...pappu, paid: 62 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      between(r.cost.nominalAnnualPct, 69.5, 70.5);
      between(r.benchmark.overpay, 1664, 1668);
      expect(r.balance!.remainingAmount).toBe(8360);
    }
  });

  it("E12: Mudra 50,000 at 12% for 12 months", () => {
    const m = reducingLoan(50000, 12, 12, "monthly");
    between(m.instalment, 4442.4, 4442.5);
    between(m.dailyEquivalent, 148.0, 148.1);
    between(m.totalInterest, 3309, 3310);
  });

  it("E13: Pappu's terms scaled to 50,000 is 550 a day", () => {
    expect(scaleTerms(pappu, 50000).instalment).toBeCloseTo(550, 6);
    expect(scaleTerms(pappu, 30000).instalment).toBeCloseTo(330, 6);
  });

  it("E14: Mudra 30,000 at 12% for 12 months", () => {
    const m = reducingLoan(30000, 12, 12, "monthly");
    between(m.instalment, 2665.4, 2665.5);
    between(m.dailyEquivalent, 88.8, 88.9);
    expect(Math.round(m.dailyEquivalent)).toBe(89);
  });

  it("E15: Mudra over the offer's 6 months saves about 6,440", () => {
    const s = savingVsOffer(appOffer, ok(appOffer), 12);
    expect(s.months).toBe(6);
    between(s.bankInstalment, 5176.4, 5176.5);
    between(s.bankInterest, 1058, 1059.5);
    between(s.saving, 6440, 6442.5);
    expect(roundDerivedTotal(s.saving)).toBe(6440);
  });

  it("E16: gold loan 50,000 at 10%, 12 months, 85% LTV", () => {
    const g = reducingLoan(50000, 10, 12, "monthly");
    between(g.instalment, 4395.7, 4395.9);
    between(g.dailyEquivalent, 146.5, 146.6);
    const need = goldNeeded(50000, 0.85);
    expect(Math.round(need)).toBe(58824);
    expect(roundUpThousand(need)).toBe(59000);
  });

  it("E17: quoted 'X rupaye saikda' needs a period", () => {
    expect(quotedRateToAnnual(5, "month")).toEqual({ ok: true, per100PerYear: 60 });
    expect(quotedRateToAnnual(24, "year")).toEqual({ ok: true, per100PerYear: 24 });
    expect(quotedRateToAnnual(5)).toEqual({ ok: false, clarify: "period" });
  });
});
