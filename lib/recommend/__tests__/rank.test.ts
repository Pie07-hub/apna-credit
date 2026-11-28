import { describe, expect, it } from "vitest";
import { OPTIONS, rank, type RankInput } from "@/lib/recommend";
import { detectPurpose } from "@/lib/nlu";
import type { LoanTerms } from "@/lib/finance";

const between = (x: number, lo: number, hi: number) => {
  expect(x).toBeGreaterThanOrEqual(lo);
  expect(x).toBeLessThanOrEqual(hi);
};

const appOffer: LoanTerms & { lenderType: "app" } = {
  principal: 30000,
  fees: 1500,
  instalment: 6000,
  frequency: "monthly",
  count: 6,
  lenderType: "app",
};
const pappu = { principal: 20000, fees: 0, instalment: 220, frequency: "daily" as const, count: 100, lenderName: "Pappu bhai" };
const ramesh: RankInput = {
  amount: 30000,
  purpose: "business",
  businessType: "shop",
  profile: { dailyEarnings: 1200, dailyHousehold: 600 },
  existingDaily: 220,
  offer: appOffer,
  informal: pappu,
};

describe("options.json", () => {
  it("every record carries the required fields and a sample status", () => {
    for (const o of OPTIONS) {
      for (const k of ["id", "name_hi", "name_en", "min_amt", "max_amt", "rate_min", "rate_max", "subsidy_pct", "fee_pct_sample", "tenure_months", "collateral", "speed", "docs", "where_hi", "eligibility", "source_url", "source_status", "last_checked"]) {
        expect(o, `${o.id}.${k}`).toHaveProperty(k);
      }
      expect(["sample", "official-limit"]).toContain(o.source_status);
      expect(o.last_checked).toBe("2026-11-28");
    }
  });
});

describe("rank (brief 5.3)", () => {
  it("R1: Ramesh gets Mudra Shishu, app and moneylender are comparison only", () => {
    const r = rank(ramesh);
    const top = r.options[0];
    expect(top.id).toBe("mudra_shishu");
    expect(top.months).toBe(12);
    between(top.loan.instalment, 2665.4, 2665.5);
    expect(Math.round(top.loan.dailyEquivalent)).toBe(89);
    expect(top.afford!.verdict).toBe("safe");
    between(top.afford!.burdenPer100, 25.6, 25.8);
    expect(Math.round(top.afford!.spare)).toBe(291);

    const sv = r.ineligible.find((i) => i.id === "pm_svanidhi");
    expect(sv?.reason_hi).toContain("ठेला");
    expect(r.options.map((o) => o.id)).not.toContain("pm_svanidhi");

    const offer = r.comparison.find((c) => c.kind === "offer")!;
    expect(offer.comparisonOnly).toBe(true);
    between(offer.cost.nominalAnnualPct, 84.8, 85.9);
    expect(offer.afford!.verdict).toBe("tight");
    expect(offer.afford!.totalDailyOutgo).toBe(420);
    between(offer.savingVsTop!.saving, 6440, 6442.5);
    expect(r.notes).toContain("app_rbi_list");

    const informal = r.comparison.find((c) => c.kind === "informal")!;
    expect(informal.comparisonOnly).toBe(true);
    expect(informal.terms.instalment).toBeCloseTo(330, 6);
    between(informal.afford!.burdenPer100, 45.7, 45.9);
    expect(informal.afford!.verdict).toBe("tight");

    // Never recommend a private lender or an app.
    for (const o of r.options) expect(o.record.collateral === "none" || o.id === "gold_loan_bank").toBe(true);
  });

  it("R2: personal purpose with no gold has no formal row and no private lender", () => {
    expect(detectPurpose("shaadi ka kharcha")).toBe("personal");
    const r = rank({ amount: 30000, purpose: "personal", profile: { dailyEarnings: 1200, dailyHousehold: 600 } });
    expect(r.options).toEqual([]);
    expect(r.notes).toContain("personal_no_formal");
    expect(r.ineligible.find((i) => i.id === "mudra_shishu")?.reason_hi).toContain("दुकान या काम");
    expect(r.comparison).toEqual([]);
  });

  it("R3: 'shaadi ke season ka maal' is business, so Mudra is offered", () => {
    const purpose = detectPurpose("shaadi ke season ka maal");
    expect(purpose).toBe("business");
    expect(rank({ amount: 30000, purpose: purpose!, businessType: "shop" }).options[0].id).toBe("mudra_shishu");
  });

  it("R4: a street vendor needing 15,000 gets PM SVANidhi first, with the subsidy line", () => {
    const r = rank({ amount: 15000, purpose: "business", businessType: "street_vendor", profile: { dailyEarnings: 600, dailyHousehold: 350 } });
    expect(r.options[0].id).toBe("pm_svanidhi");
    expect(r.options[0].subsidyPct).toBe(7);
    expect(r.options[0].effectiveRatePct).toBe(5);
    expect(r.options[0].months).toBe(12);
    expect(r.notes).toContain("svanidhi_subsidy");
    expect(r.options.map((o) => o.id)).toContain("mudra_shishu");
  });

  it("SVANidhi above the first tranche needs earlier repayment", () => {
    const r = rank({ amount: 25000, purpose: "business", businessType: "street_vendor" });
    expect(r.options[0].id).toBe("mudra_shishu");
    expect(r.ineligible.find((i) => i.id === "pm_svanidhi")?.reason_hi).toContain("15,000");
    expect(rank({ amount: 25000, purpose: "business", businessType: "street_vendor", svanidhiTranche: 2 }).options[0].months).toBe(18);
  });

  it("R5: 50,000 within 7 days with gold puts the gold loan first, with the loss warning", () => {
    const r = rank({ amount: 50000, purpose: "business", businessType: "shop", urgencyDays: 3, hasGold: true });
    const top = r.options[0];
    expect(top.id).toBe("gold_loan_bank");
    expect(top.warnings).toContain("gold_loss");
    expect(r.notes).toContain("gold_loss");
    expect(Math.round(top.goldNeeded!)).toBe(58824);
    expect(top.goldNeededDisplay).toBe(59000);
    between(top.loan.instalment, 4395.7, 4395.9);
  });

  it("without urgency, collateral-free Mudra beats gold within 3 points", () => {
    const r = rank({ amount: 50000, purpose: "business", businessType: "shop", hasGold: true });
    expect(r.options[0].id).toBe("mudra_shishu");
    expect(r.options[1].id).toBe("gold_loan_bank");
  });

  it("personal purpose with gold offers only the gold loan", () => {
    const r = rank({ amount: 40000, purpose: "personal", hasGold: true });
    expect(r.options.map((o) => o.id)).toEqual(["gold_loan_bank"]);
    expect(r.notes).not.toContain("personal_no_formal");
  });

  it("R6: business 80,000 goes to Mudra Kishore", () => {
    const r = rank({ amount: 80000, purpose: "business", businessType: "shop" });
    expect(r.options[0].id).toBe("mudra_kishore");
    expect(r.options.map((o) => o.id)).not.toContain("mudra_shishu");
  });

  it("A3 through the ranker: Mudra 50k picks 18 months", () => {
    const r = rank({ ...ramesh, amount: 50000, offer: undefined, informal: undefined });
    expect(r.options[0].id).toBe("mudra_shishu");
    expect(r.options[0].months).toBe(18);
    expect(r.options[0].ladder!.map((s) => s.afford.verdict)).toEqual(["tight", "safe"]);
  });

  it("keeps a risky option only when nothing else is left", () => {
    const r = rank({ amount: 50000, purpose: "business", businessType: "shop", profile: { dailyEarnings: 300, dailyHousehold: 280 } });
    expect(r.options[0].afford!.verdict).toBe("risky");
    expect(r.notes).toContain("all_risky");
  });
});
