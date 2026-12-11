import { describe, expect, it } from "vitest";
import { ltvFor, OPTIONS, rank, refinance, type RankInput } from "@/lib/recommend";
import { balance } from "@/lib/finance";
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
      expect(o.last_checked).toMatch(/^2026-11-2[89]$/);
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

  it("R2: personal purpose with no gold: only the bank unsecured loan, with the record caveat (5.3 A6); no private lender", () => {
    expect(detectPurpose("shaadi ka kharcha")).toBe("personal");
    const r = rank({ amount: 30000, purpose: "personal", profile: { dailyEarnings: 1200, dailyHousehold: 600 } });
    expect(r.options.map((o) => o.id)).toEqual(["bank_unsecured"]);
    expect(r.notes).toContain("record_caveat");
    expect(r.notes).not.toContain("personal_no_formal");
    // A late repayment gets no unsecured loan: then it is the bank conversation only.
    const late = rank({ amount: 30000, purpose: "personal", history: "late" });
    expect(late.options).toEqual([]);
    expect(late.notes).toContain("personal_no_formal");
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

  it("a cheaper gold loan ranks above Mudra (secured first when cheaper), with the auction warning", () => {
    const r = rank({ amount: 50000, purpose: "business", businessType: "shop", hasGold: true });
    expect(r.options[0].id).toBe("gold_loan_bank");
    expect(r.options[1].id).toBe("mudra_shishu");
    expect(r.notes).toContain("gold_loss");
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

describe("A5: assets and credit history", () => {
  const base = { amount: 50000, purpose: "business" as const, businessType: "shop" as const, profile: { dailyEarnings: 1500, dailyHousehold: 600 } };

  it("gold and an FD for ₹50,000: the FD loan first, then gold", () => {
    const r = rank({ ...base, hasGold: true, hasFd: true, fdValue: 100000 });
    expect(r.options.map((o) => o.id).slice(0, 2)).toEqual(["fd_loan_bank", "gold_loan_bank"]);
    expect(r.options[0].ratePct).toBe(7.25);
  });

  it("an FD too small for the amount is listed as not enough, not offered", () => {
    const r = rank({ ...base, hasFd: true, fdValue: 40000 });
    expect(r.options.map((o) => o.id)).not.toContain("fd_loan_bank");
  });

  it("a vendor who has never borrowed gets SVANidhi or Mudra Shishu, to build a history", () => {
    const r = rank({ amount: 15000, purpose: "business", businessType: "street_vendor", history: "never", profile: { dailyEarnings: 800, dailyHousehold: 400 } });
    expect(["pm_svanidhi", "mudra_shishu"]).toContain(r.options[0].id);
    expect(r.options.map((o) => o.id)).not.toContain("bank_unsecured");
    expect(r.notes).toContain("build_history");
  });

  it("after a late repayment the secured option leads", () => {
    const r = rank({ amount: 15000, purpose: "business", businessType: "street_vendor", history: "late", hasGold: true });
    expect(r.options[0].record.collateral).toBe("gold");
    expect(r.notes).toContain("secured_first");
  });

  it("a high score opens the unsecured bank loan; a low one does not", () => {
    expect(rank({ ...base, amount: 200000, history: "ontime", score: "high" }).options.map((o) => o.id)).toContain("bank_unsecured");
    expect(rank({ ...base, amount: 200000, history: "ontime", score: "low" }).options.map((o) => o.id)).not.toContain("bank_unsecured");
    expect(rank({ ...base, amount: 200000 }).options.map((o) => o.id)).not.toContain("bank_unsecured");
  });

  it("property is mentioned only above ₹5 lakh", () => {
    expect(rank({ ...base, hasProperty: true }).notes).toContain("property_not_needed");
    expect(rank({ ...base, amount: 600000, hasProperty: true }).notes).toContain("property_option");
  });

  it("gold loan-to-value follows the RBI tiers", () => {
    const o = OPTIONS.find((x) => x.id === "gold_loan_bank")!;
    expect([ltvFor(o, 250000), ltvFor(o, 300000), ltvFor(o, 600000)]).toEqual([0.85, 0.8, 0.75]);
  });
});

describe("A5: refinancing a running loan", () => {
  const pappuTerms = { principal: 20000, fees: 0, instalment: 220, frequency: "daily" as const, count: 100, paid: 62 };
  const bal = balance(pappuTerms)!;

  it("prices the cheapest switch and what it saves, in rupees", () => {
    const r = refinance(pappuTerms, bal, {}, true)!;
    expect(r.optionId).toBe("mudra_shishu");
    expect(r.payoff).toBeGreaterThan(7900);
    expect(r.payoff).toBeLessThan(bal.remainingAmount);
    expect(r.saving).toBeGreaterThan(100);
    expect(r.saving).toBeLessThan(400);
  });

  it("uses the FD first when there is one, and nothing when there is no option", () => {
    expect(refinance(pappuTerms, bal, { hasFd: true, hasGold: true }, true)!.optionId).toBe("fd_loan_bank");
    expect(refinance(pappuTerms, bal, {}, false)).toBeNull();
  });
});
