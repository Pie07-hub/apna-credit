// Phase 5.3: fixes from Claude's text run of the finale test sheet, and the Instinct test.
import { describe, expect, it } from "vitest";
import { newSession, step, type Reply, type Session } from "@/lib/dialogue";
import { extractSlots, parseNumbers } from "@/lib/nlu";

const go = (s: Session, t: string) => step(s, { type: "text", text: t });
const start = (door?: "naya" | "purana") => step(newSession(), door ? { type: "start", consented: true, door } : { type: "start", consented: true }).session;
function run(s: Session, lines: string[]) {
  let r = { session: s, replies: [] as Reply[] };
  for (const t of lines) r = go(r.session, t);
  return r;
}
const said = (rs: Reply[]) => rs.map((r) => r.display).join(" ");

describe("0a: the Pappu line in Hindi words (regression from 5.2)", () => {
  it.each([
    ["रोज़ दो सौ बीस, सौ दिन", [220, 100]],
    ["रोज़ दो सौ बीस। सौ दिन", [220, 100]],
    ["दो सौ बीस रुपये सौ दिन", [220, 100]],
    ["रोज़ के दो सौ बीस रुपये, सौ दिन तक", [220, 100]],
    ["पाँच हज़ार, सौ दिन", [5000, 100]],
    ["दो सौ, सौ दिन", [200, 100]],
    ["एक हज़ार। पाँच सौ", [1000, 500]],
    ["दो। सौ", [200]],
    ["एक लाख पचहत्तर। हज़ार", [175000]],
  ])("%s → %j", (t, want) => expect(parseNumbers(t)).toEqual(want));

  it("the full call in Hindi words: ₹70, 100 दिन में 10%, ₹1,670", () => {
    const r = run(start("purana"), ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं", "हाँ"]);
    const d2 = r.session.results!.door2!;
    expect(d2.terms).toMatchObject({ principal: 20000, instalment: 220, frequency: "daily", count: 100 });
    expect(Math.round(d2.cost.flatPer100Term)).toBe(10);
    const text = said(r.replies);
    expect(text).toContain("हर सौ रुपये पे लगभग ₹70");
    expect(text).toContain("₹1,670");
  });
});

describe("0a: shapes the fuzz found with the Hindi-words Pappu line", () => {
  it("'महीने नौ सौ' after 'लिए' is the monthly instalment, and the principal stays", () => {
    expect(extractSlots("शर्मा सेठ से 20 हज़ार लिए, महीने नौ सौ, छत्तीस महीने").loan).toMatchObject({ principal: 20000, instalment: 900, frequency: "monthly", count: 36 });
  });
  it("'बारह महीने पाँच हज़ार' keeps 12 as the count", () => {
    expect(extractSlots("बारह महीने पाँच हज़ार").loan.count).toBe(12);
  });
});

describe("0b: plain, short explanations from one source", () => {
  it("the scheme path and the golden answer say the same Mudra and gold-rate text", async () => {
    const { EXPLAIN, GOLDEN } = await import("@/lib/dialogue/offscript");
    const { productAnswer } = await import("@/lib/dialogue/products");
    expect(productAnswer("mudra").display).toBe(EXPLAIN.mudra.hi);
    expect(GOLDEN.find((g) => g.id === "mudra")!.hi).toBe(EXPLAIN.mudra.hi);
    expect(GOLDEN.find((g) => g.id === "mudra_en")!.en).toBe(EXPLAIN.mudra.en);
    expect(GOLDEN.find((g) => g.id === "gold_rate")!.hi).toBe(EXPLAIN.gold_rate.hi);
    expect(GOLDEN.find((g) => g.id === "fd_loan")!.hi).toBe(productAnswer("fd").display);
  });
  it("Mudra and gold use the exact reviewed texts", async () => {
    const { EXPLAIN } = await import("@/lib/dialogue/offscript");
    expect(EXPLAIN.mudra.hi).toBe("मुद्रा लोन सरकार की योजना है, दुकान या छोटे धंधे के लिए। इसमें कुछ गिरवी नहीं रखना पड़ता। छोटे काम के लिए ₹50,000 तक, और बड़े काम के लिए ₹20 लाख तक मिल सकता है। अपने बैंक की शाखा में पूछिए।");
    expect(EXPLAIN.gold.hi).toBe("गोल्ड लोन में अपने सोने के गहने बैंक में गिरवी रखकर पैसा मिलता है, अक्सर उसी दिन। जैसे एक लाख के सोने पर लगभग ₹85,000 तक। ब्याज कम है, हर ₹100 पर साल का लगभग ₹10, ये सैंपल रेट है। बस ध्यान रहे, समय पर नहीं चुकाया तो बैंक सोना बेच सकता है।");
    expect(EXPLAIN.gold_rate.hi).toBe("बैंक में गोल्ड लोन सस्ता पड़ता है: हर ₹100 पर साल का लगभग ₹9 से ₹10, यानी एक लाख पर साल का लगभग ₹10,000। ये सैंपल रेट है, बैंक से पक्का कर लीजिए।");
  });
  it("every explanation: at most 4 sentences, plain words, no tiers, and examples that follow from the data", async () => {
    const { EXPLAIN, sentenceCount } = await import("@/lib/dialogue/offscript");
    const { getOption } = await import("@/lib/recommend");
    for (const [k, e] of Object.entries(EXPLAIN)) {
      expect(sentenceCount(e.hi), k).toBeLessThanOrEqual(4);
      expect(e.hi.split(/\s+/).length, k).toBeLessThanOrEqual(55);
      expect(e.hi, k).not.toMatch(/collateral|कोलैटरल|श्रेणी|LTV|ओवरड्राफ़्ट|शिशु|किशोर|तरुण/);
    }
    expect(EXPLAIN.gold.hi).toContain(`₹${(100000 * getOption("gold_loan_bank").ltv!).toLocaleString("en-IN")}`);
    expect(EXPLAIN.gold_rate.hi).toContain(`₹${((100000 * getOption("gold_loan_bank").rate_max) / 100).toLocaleString("en-IN")}`);
    expect(EXPLAIN.fd.hi).toContain(`₹${(100000 * getOption("fd_loan_bank").ltv!).toLocaleString("en-IN")}`);
  });
  it("the cost card's 'सुनने में' text is not struck through", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("components/cards/Cost.tsx", "utf8")).not.toContain("line-through");
  });
});
