import { describe, expect, it } from "vitest";
import { detectPurpose, detectSensitive, extractSlots } from "@/lib/nlu";

const LINE4_DEVA = "पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ, बासठ दिन दे चुका हूँ।";
const LINE4_ROMAN = "Pappu bhai se bees hazaar liye the, roz do sau bees deta hoon, baasath din de chuka hoon.";
const LINE13_DEVA =
  "हाँ, दुकान के लिए शादी के सीज़न का माल लेना है। एक ऐप तीस हज़ार दे रहा है, छह महीने तक हर महीने छह हज़ार, पंद्रह सौ फ़ीस कटेगी। ले लूँ?";
const LINE13_ROMAN =
  "Haan, dukaan ke liye shaadi ke season ka maal lena hai. Ek app tees hazaar de raha hai, chhah mahine tak har mahine chhah hazaar, pandrah sau fees kategi. Le loon?";

describe("slots (brief 5.4)", () => {
  it.each([
    ["Devanagari", LINE4_DEVA, "पप्पू भाई"],
    ["Roman", LINE4_ROMAN, "Pappu bhai"],
  ])("N8: demo line 4 (%s)", (_, line, name) => {
    const x = extractSlots(line);
    expect(x.door).toBe("purana");
    expect(x.context).toBe("loan");
    expect(x.loan).toMatchObject({
      principal: 20000,
      instalment: 220,
      frequency: "daily",
      paid: 62,
      lenderType: "moneylender",
      lenderName: name,
    });
    expect(x.loan.count).toBeUndefined();
    expect(x.speaksAs).toBe("m");
  });

  it.each([
    ["Devanagari", LINE13_DEVA],
    ["Roman", LINE13_ROMAN],
  ])("N9: demo line 13 (%s)", (_, line) => {
    const x = extractSlots(line);
    expect(x.door).toBe("naya");
    expect(x.context).toBe("offer");
    expect(x.need.purpose).toBe("business");
    expect(x.profile.businessType).toBe("shop");
    expect(x.offer).toMatchObject({
      principal: 30000,
      fees: 1500,
      instalment: 6000,
      frequency: "monthly",
      count: 6,
      lenderType: "app",
    });
    expect(x.loan).toEqual({});
  });

  it("N9 without punctuation, as speech-to-text returns it", () => {
    const x = extractSlots(LINE13_ROMAN.replace(/[.,?]/g, ""));
    expect(x.offer).toMatchObject({ principal: 30000, fees: 1500, instalment: 6000, frequency: "monthly", count: 6 });
    const y = extractSlots(LINE4_ROMAN.replace(/[.,?]/g, ""));
    expect(y.loan).toMatchObject({ principal: 20000, instalment: 220, frequency: "daily", paid: 62 });
  });

  it("N10: earnings and household in one sentence", () => {
    const x = extractSlots("Kamaai barah sau, ghar ka kharcha chhah sau.");
    expect(x.profile).toMatchObject({ dailyEarnings: 1200, dailyHouseholdSpend: 600 });
    const d = extractSlots("कमाई बारह सौ, घर का खर्च छह सौ।");
    expect(d.profile).toMatchObject({ dailyEarnings: 1200, dailyHouseholdSpend: 600 });
  });

  it("earnings and household by position when the question asked for both", () => {
    const x = extractSlots("1200, 600", { expects: "profile.earningsAndHousehold" });
    expect(x.profile).toMatchObject({ dailyEarnings: 1200, dailyHouseholdSpend: 600 });
  });

  it("N11: ek app tees hazaar de raha hai", () => {
    const x = extractSlots("ek app tees hazaar de raha hai");
    expect(x.offer.principal).toBe(30000);
    expect(x.offer.lenderType).toBe("app");
    expect(x.unbound).toEqual([]);
  });

  it("N12: correction at read-back changes only the instalment", () => {
    const x = extractSlots("nahi, 250 roz");
    expect(x.loan).toEqual({ instalment: 250, frequency: "daily" });
  });

  it("N13: fees known zero", () => {
    expect(extractSlots("Koi fee nahi").loan.fees).toBe(0);
    expect(extractSlots("Nahi", { expects: "loan.fees" }).loan.fees).toBe(0);
    expect(extractSlots("नहीं।", { expects: "loan.fees" }).loan.fees).toBe(0);
    expect(extractSlots("Nahi").loan.fees).toBeUndefined();
    expect(extractSlots("haan, 500 file charge tha").loan.fees).toBe(500);
  });

  it("N14 and E17: quoted rate needs a period", () => {
    expect(extractSlots("paanch rupaye saikda").loan.quotedRate).toEqual({ per100: 5, period: undefined });
    expect(extractSlots("paanch rupaye saikda mahina").loan.quotedRate).toEqual({ per100: 5, period: "month" });
    expect(extractSlots("das taka saal ka").loan.quotedRate).toEqual({ per100: 10, period: "year" });
  });

  it("N15: Aadhaar digits are dropped before parsing", () => {
    const x = extractSlots("mera aadhaar 1234 5678 9012");
    expect(x.sensitive).toContain("aadhaar");
    expect(x.text).not.toMatch(/1234|5678|9012/);
    expect(x.unbound).toEqual([]);
    expect(JSON.stringify(x)).not.toMatch(/1234|5678|9012/);
  });

  it("binds a bare answer to the expected slot", () => {
    expect(extractSlots("सौ दिन।", { expects: "loan.count" }).loan.count).toBe(100);
    expect(extractSlots("100", { expects: "loan.count" }).loan.count).toBe(100);
    expect(extractSlots("30 hazaar", { expects: "need.amount" }).need.amount).toBe(30000);
  });

  it("weekly and monthly instalments", () => {
    expect(extractSlots("10 hazaar liye, har hafte 1100, 10 hafte").loan).toMatchObject({
      principal: 10000,
      instalment: 1100,
      frequency: "weekly",
      count: 10,
    });
    expect(extractSlots("50 hazaar ka loan, 5000 monthly, 12 mahine").loan).toMatchObject({
      principal: 50000,
      instalment: 5000,
      frequency: "monthly",
      count: 12,
    });
  });

  it("need, urgency, gold and vendor", () => {
    const x = extractSlots("thele ke liye pandrah hazaar chahiye, kal tak");
    expect(x.door).toBe("naya");
    expect(x.need).toMatchObject({ amount: 15000, purpose: "business" });
    expect(x.profile.businessType).toBe("street_vendor");
    expect(x.urgencyDays).toBe(1);
    const g = extractSlots("ghar mein sona hai, pachas hazaar turant chahiye");
    expect(g.hasGold).toBe(true);
    expect(g.urgencyDays).toBe(0);
    expect(g.need.amount).toBe(50000);
  });

  it("feminine speaker", () => {
    expect(extractSlots("roz 100 deti hoon").speaksAs).toBe("f");
  });
});

describe("purpose rules", () => {
  it("R3: business words win over wedding", () => {
    expect(detectPurpose("shaadi ke season ka maal")).toBe("business");
    expect(detectPurpose("शादी के सीज़न का माल")).toBe("business");
  });
  it("personal purposes", () => {
    expect(detectPurpose("shaadi ka kharcha")).toBe("personal");
    expect(detectPurpose("bete ki school fees")).toBe("personal");
    expect(detectPurpose("ilaaj ke liye")).toBe("personal");
    expect(detectPurpose("pandrah sau fees kategi")).toBeUndefined();
  });
});

describe("sensitive numbers", () => {
  it("detects and redacts each kind", () => {
    expect(detectSensitive("mera aadhaar 1234-5678-9012 hai").kinds).toEqual(["aadhaar"]);
    expect(detectSensitive("card 4111 1111 1111 1111").kinds).toEqual(["card"]);
    expect(detectSensitive("pan ABCDE1234F").kinds).toEqual(["pan"]);
    expect(detectSensitive("otp 482913 aaya").kinds).toEqual(["otp"]);
    expect(detectSensitive("khata number 123456789012345").kinds).toContain("account");
    const r = detectSensitive("मेरा आधार १२३४ ५६७८ ९०१२");
    expect(r.found).toBe(true);
    expect(r.redacted).not.toMatch(/\d{4}/);
  });
  it("leaves loan amounts alone", () => {
    expect(detectSensitive("20000 liye, roz 220, 100 din").found).toBe(false);
    expect(detectSensitive("1,50,000 ka loan").found).toBe(false);
  });
});
