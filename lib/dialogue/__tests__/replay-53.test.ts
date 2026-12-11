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

describe("P0 1 (X1): a first sentence with a lender and an amount", () => {
  it.each([
    ["KreditBee app से बीस हज़ार लिए", { principal: 20000, lenderType: "app", lenderName: "KreditBee" }],
    ["बैंक से एक लाख लिए", { principal: 100000, lenderType: "bank" }],
    ["रिश्तेदार से दस हज़ार लिए", { principal: 10000, lenderName: "रिश्तेदार" }],
    ["मैंने बीस हज़ार का लोन लिया है", { principal: 20000 }],
  ])("%s → purana, slots kept, asks the instalment", (t, loan) => {
    const r = go(start(), t);
    expect(r.session.door).toBe("purana");
    expect(r.session.slots.loan).toMatchObject(loan);
    expect(r.session.ask).toBe("loan.instalment");
    expect(said(r.replies)).not.toContain("समझ नहीं पाई");
  });
  it("'मुझे पैसों की ज़रूरत है' → naya, asks how much and for what", () => {
    const r = go(start(), "मुझे पैसों की ज़रूरत है");
    expect(r.session.door).toBe("naya");
    expect(r.session.ask).toBe("need.amountPurpose");
  });
  it("'दुकान के लिए पचास हज़ार चाहिए' stays naya (के लिए is 'for')", () => {
    const r = go(start(), "दुकान के लिए पचास हज़ार चाहिए");
    expect(r.session.door).toBe("naya");
    expect(r.session.slots.need.amount).toBe(50000);
  });
});

describe("P0 2 (X2): years as tenure, regression lines", () => {
  const atCount = () => go(start("purana"), "एक लाख लिए, हर महीने दो हज़ार").session;
  it.each([
    ["दो साल", 24],
    ["डेढ़ साल", 18],
    ["ढाई साल", 30],
    ["सवा साल", 15],
    ["साढ़े तीन साल", 42],
    ["पाँच साल", 60],
    ["दस साल", 120],
    ["1 year", 12],
    ["2 saal", 24],
  ])("at the count question, %s → %i", (t, n) => {
    const s = atCount();
    expect(s.ask).toBe("loan.count");
    const r = go(s, t);
    expect(r.session.slots.loan.count).toBe(n);
    expect(r.session.slots.loan.principal).toBe(100000);
  });
  it("weekly and daily convert by 52 and 365", () => {
    expect(extractSlots("हर हफ़्ते पाँच सौ, एक साल", { door: "purana" }).loan.count).toBe(52);
    expect(extractSlots("रोज़ सौ रुपये, एक साल", { door: "purana" }).loan.count).toBe(365);
  });
  it("'बैंक से एक लाख लिए, हर महीने सात हज़ार, डेढ़ साल' at the door", () => {
    const r = go(start(), "बैंक से एक लाख लिए, हर महीने सात हज़ार, डेढ़ साल");
    expect(r.session.door).toBe("purana");
    expect(r.session.slots.loan).toMatchObject({ principal: 100000, instalment: 7000, frequency: "monthly", count: 18 });
  });
  it("'पचास लाख लिए, हर महीने एक लाख, पाँच साल' → 5000000, 100000, 60", () => {
    const r = go(start("purana"), "पचास लाख लिए, हर महीने एक लाख, पाँच साल");
    expect(r.session.slots.loan).toMatchObject({ principal: 5000000, instalment: 100000, count: 60 });
  });
  it("'एक लाख लिए, हर महीने दो हज़ार, दस साल' → count 120, never an amount", () => {
    const r = go(start("purana"), "एक लाख लिए, हर महीने दो हज़ार, दस साल");
    expect(r.session.slots.loan).toMatchObject({ principal: 100000, instalment: 2000, count: 120 });
  });
});

describe("P0 3 (C1): 'X नहीं, Y' corrections", () => {
  const atReadback = () => run(start("purana"), ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं"]).session;
  it.each([
    ["नहीं, बीस नहीं, तीस हज़ार", 30000],
    ["बीस नहीं तीस हज़ार", 30000],
    ["बीस हज़ार नहीं, पच्चीस हज़ार", 25000],
  ])("at the read-back, %s → principal %i", (t, v) => {
    const s = atReadback();
    expect(s.ask).toBe("confirm");
    const r = go(s, t);
    expect(r.session.slots.loan.principal).toBe(v);
    expect(r.session.slots.loan.instalment).toBe(220);
    expect(said(r.replies)).not.toContain("समझ नहीं पाई");
  });
  it("at another question: 'दो सौ नहीं, ढाई सौ रोज़' at the instalment question → 250", () => {
    const r = go(go(start("purana"), "पप्पू भाई से बीस हज़ार लिए").session, "दो सौ नहीं, ढाई सौ रोज़");
    expect(r.session.slots.loan).toMatchObject({ instalment: 250, frequency: "daily", principal: 20000 });
  });
  it("at a later question, a swap of a held number: '220 नहीं 250' at the count question", () => {
    const s = go(start("purana"), "पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस").session;
    expect(s.ask).toBe("loan.count");
    const r = go(s, "220 नहीं 250");
    expect(r.session.slots.loan.instalment).toBe(250);
    expect(r.session.ask).toBe("loan.count");
  });
});

describe("P0 4 (E2): OTP, PIN and password questions", () => {
  const LINE = "OTP, PIN या पासवर्ड कभी किसी को मत बताइए, मुझे भी नहीं। मुझे इनकी ज़रूरत नहीं है।";
  it.each(["OTP आया है, बता दूँ?", "OTP बताऊँ क्या?", "PIN बता दूँ?", "पासवर्ड चाहिए क्या?", "CVV बताना है?"])("%s at the door and mid-call", (t) => {
    const d = go(start(), t);
    expect(said(d.replies)).toContain(LINE);
    expect(said(d.replies)).not.toContain("आधार");
    expect(d.session.ask).toBe("door");
    const s = go(start("purana"), "पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस").session;
    const m = go(s, t);
    expect(said(m.replies)).toContain(LINE);
    expect(m.session.ask).toBe("loan.count");
    expect(said(m.replies)).toContain("कितने दिन");
  });
  it("'पिन कोड' (an address) is not a secret", () => {
    const r = go(start(), "मेरा पिन कोड क्या चाहिए?");
    expect(said(r.replies)).not.toContain(LINE);
  });
});

describe("P0 5 (C2): taking back a 'हाँ' after the result", () => {
  const afterResult = () => run(start("purana"), ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं", "हाँ"]).session;
  it.each(["गलत है", "नहीं रुको", "ये गलत है", "नंबर गलत है", "रुको, गलत", "नहीं रुको, गलत है"])("%s reopens the read-back", (t) => {
    const s = afterResult();
    expect(s.results?.door2).toBeDefined();
    const r = go(s, t);
    expect(said(r.replies)).toBe("कोई बात नहीं, क्या बदलना है?");
    expect(r.session.phase).toBe("CONFIRM");
    expect(r.session.results?.door2).toBeUndefined();
  });
  it("then the fix and 'हाँ' recompute and replace the old result", () => {
    const r = run(afterResult(), ["गलत है", "रोज़ दो सौ पचास", "हाँ"]);
    const d2 = r.session.results!.door2!;
    expect(d2.terms.instalment).toBe(250);
    expect(said(r.replies)).toContain("₹25,000");
  });
  it("a plain 'नहीं' to the 4-5 questions offer is still a no", () => {
    const r = go(afterResult(), "नहीं");
    expect(said(r.replies)).not.toContain("क्या बदलना है");
    expect(r.session.results?.door2).toBeDefined();
  });
});

describe("P1 6-10", () => {
  it("6: English at the door", () => {
    const a = go(start(), "I took fifty thousand from a bank").session;
    expect(a.door).toBe("purana");
    expect(a.slots.loan).toMatchObject({ principal: 50000, lenderType: "bank" });
    const b = go(start(), "need one lakh for my shop").session;
    expect(b.door).toBe("naya");
    expect(b.slots.need).toMatchObject({ amount: 100000, purpose: "business" });
  });
  it("7: a range on the old-loan path asks 'कितने लिए थे?'", () => {
    expect(said(go(start("purana"), "बीस-पच्चीस हज़ार लिए होंगे").replies)).toContain("कितने लिए थे?");
  });
  it.each(["हाँ", "हाँ, कटी थी"])("8: %s to the fees question asks how much", (t) => {
    const s = go(start("purana"), "पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन").session;
    const r = go(s, t);
    expect(said(r.replies)).toBe("कितनी फ़ीस कटी थी?");
    expect(go(r.session, "पाँच सौ").session.slots.loan.fees).toBe(500);
  });
  it("9: a salaried user is asked the monthly salary and read back per month", () => {
    const r = run(start("naya"), ["शादी के लिए एक लाख चाहिए", "नहीं", "हाँ", "नहीं"]);
    expect(said(r.replies)).not.toContain("माल का खर्च");
    const n = go(r.session, "नौकरी करता हूँ");
    expect(said(n.replies)).toBe("कितनी तनख्वाह है, महीने की?");
    const m = go(n.session, "पच्चीस हज़ार");
    expect(m.session.slots.profile.monthlyEarnings).toBe(25000);
  });
  it("10: repayment below the cash asks which is wrong, never a smaller number", () => {
    const r = run(start("purana"), ["पचास हज़ार लिए, हर महीने पाँच सौ, बारह महीने", "नहीं"]);
    const t = said(r.replies);
    expect(t).toContain("कुल रकम, किस्त, या कितनी किस्तें, इनमें से क्या गलत है?");
    expect(t).not.toContain("₹50?");
    const k = go(r.session, "किस्त");
    expect(k.session.ask).toBe("loan.instalment");
  });
});

describe("P1 11-12", () => {
  const OFFER = "एक app तीस हज़ार दे रहा है, छह महीने तक हर महीने छह हज़ार, पंद्रह सौ फीस कटेगी। ले लूँ?";
  it("11: an expensive offer says 'महँगा' first, then the cheaper option, then the advice line; no stray Mudra line", () => {
    let r = go(start(), OFFER);
    for (const t of ["घर के काम के लिए", "नहीं", "हाँ"]) {
      if (r.session.phase === "OPTIONS" || r.session.phase === "CLOSE") break;
      r = go(r.session, t);
    }
    const text = said(r.replies);
    expect(text).toContain("ये लोन महँगा है: हर ₹100 पे साल का लगभग ₹85, बैंक के सैंपल रेट पर लगभग ₹12।");
    expect(text).not.toContain("मुद्रा सिर्फ़");
    const iCost = text.indexOf("महँगा");
    const iAdvice = text.indexOf("ये सलाह है, फ़ैसला आपका।");
    expect(iAdvice).toBeGreaterThan(iCost);
    expect(text.indexOf("ये सलाह है, फ़ैसला आपका।", iAdvice + 1)).toBe(-1);
    for (const rep of r.replies) for (const cd of rep.cards) if (cd.type === "options") expect(cd.rank.options.length).toBeGreaterThan(0);
  });
  it("12: a first-time personal borrower sees the bank unsecured loan with the caveat, never an empty card", () => {
    const r = run(start("naya"), ["शादी के लिए एक लाख चाहिए", "नहीं", "हाँ", "नहीं", "रोज़ दो हज़ार कमाता हूँ, घर का खर्च रोज़ पाँच सौ", "नहीं", "कभी नहीं", "हाँ"]);
    expect(r.session.results?.door1?.top?.id).toBe("bank_unsecured");
    const text = said(r.replies);
    expect(text).toContain("बैंक पहले के लोन का record देखता है");
    expect(text).toContain("महँगे app loan से बचिए");
    for (const rep of r.replies) for (const cd of rep.cards) if (cd.type === "options") expect(cd.rank.options.length).toBeGreaterThan(0);
  });
});

describe("P2 13 (X7): a bare 'नहीं' to 'ऑफ़र कितने का है?'", () => {
  it("means no offer and moves on", () => {
    const s = run(start("naya"), ["दुकान के लिए पचास हज़ार चाहिए", "हाँ"]).session;
    expect(s.ask).toBe("offer.principal");
    const r = go(s, "नहीं");
    expect(r.session.flags.offerNone).toBe(true);
    expect(r.session.ask).not.toBe("offer.principal");
  });
});

describe("I-1: tense decides count or paid; 'बदलो, महीने' clears that field", () => {
  const atCount = () => go(start("purana"), "बैंक से एक लाख लिए, हर महीने दस हज़ार").session;
  it("'10 महीने में चुका दूँगा' → count 10, no paid", () => {
    const r = go(atCount(), "10 महीने में चुका दूँगा");
    expect(r.session.slots.loan.count).toBe(10);
    expect(r.session.slots.loan.paid).toBeUndefined();
  });
  it.each(["दो साल में चुकाना है", "बारह महीने में खत्म होगा"])("'%s' is the total, not paid", (t) => {
    const r = go(atCount(), t);
    expect(r.session.slots.loan.paid).toBeUndefined();
    expect(r.session.slots.loan.count).toBeGreaterThan(0);
  });
  it("'4 महीने दे चुका हूँ' → paid 4", () => {
    expect(go(atCount(), "4 महीने दे चुका हूँ").session.slots.loan.paid).toBe(4);
  });
  it("after a wrong paid value, 'मैंने कुछ नहीं दिया' → paid 0, said in words", () => {
    const s = go(start("purana"), "बैंक से एक लाख लिए, हर महीने दस हज़ार, 12 महीने, 4 महीने दे चुका हूँ").session;
    const r = go(s, "मैंने कुछ नहीं दिया");
    expect(r.session.slots.loan.paid).toBe(0);
    expect(said(r.replies)).toContain("अभी कोई किस्त नहीं दी");
    expect(said(r.replies)).not.toContain("0 महीने");
  });
  it("'बदलो, महीने' at the read-back clears the count and asks it again; the old value never stays", () => {
    const s = run(start("purana"), ["बैंक से एक लाख लिए, हर महीने दस हज़ार, 12 महीने", "नहीं"]).session;
    const r = go(s, "बदलो, महीने");
    expect(r.session.slots.loan.count).toBeUndefined();
    expect(r.session.ask).toBe("loan.count");
    expect(go(r.session, "10 महीने में चुका दूँगा").session.slots.loan).toMatchObject({ count: 10 });
  });
});

describe("I-3 to I-7", () => {
  const CARD = "क्रेडिट कार्ड का हिसाब loan से अलग होता है, इसका पक्का हिसाब अभी मैं नहीं निकालती। इतना ज़रूर ध्यान रखें: हर महीने पूरा बिल समय पर भरें, सिर्फ़ minimum भरने से बकाया पर बहुत ब्याज लगता है।";
  it("I-3: credit card dues get the guard, no maths, no rates or numbers, then the closing offer", () => {
    const r = go(start(), "credit card पर पचास हज़ार बकाया है, हर महीने पाँच हज़ार भरता हूँ");
    const t = said(r.replies);
    expect(t).toContain(CARD);
    expect(t).not.toMatch(/[0-9₹]/);
    expect(t).not.toContain("लोन");
    expect(r.session.results?.door2).toBeUndefined();
    expect(r.session.ask).toBe("openOffer");
    expect(r.replies.flatMap((x) => x.cards).some((c) => c.type === "cost")).toBe(false);
  });
  it("I-4: the cost card says 'आपका लोन' with no name, never 'आपका का लोन'", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("components/cards/Cost.tsx", "utf8");
    expect(src).toContain('"आपका लोन"');
    expect(src).not.toContain('?? "आपका"');
  });
  const oldLoan = (first: string, assets: string) => run(start("purana"), [first, "नहीं", "हाँ", "हाँ", assets]);
  it("I-5: no stated purpose gets no Mudra tip; a shop still does", () => {
    expect(said(oldLoan("पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं").replies)).not.toMatch(/मुद्रा (शिशु|किशोर)/);
    expect(said(oldLoan("पप्पू भाई से बीस हज़ार लिए, दुकान के लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं").replies)).toContain("मुद्रा शिशु");
  });
  it("I-6: the old-loan path promises one question; land gets one honest line with no rate", () => {
    const s = run(start("purana"), ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं", "हाँ"]);
    expect(said(s.replies)).toContain("एक छोटा सवाल पूछ सकती हूँ?");
    expect(said(s.replies)).not.toContain("चार-पाँच");
    const land = said(oldLoan("पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "ज़मीन है").replies);
    expect(land).toContain("ज़मीन या मकान के कागज़ पर भी bank से loan मिल सकता है, पर उसमें कागज़ी काम और समय ज़्यादा लगता है। अपने bank से पूछिए।");
  });
  it("I-7: the subtitle toggle reads 'English subtitles' with a matching aria-label", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["components/ui/Brand.tsx", "components/screens/Demo.tsx"]) {
      const src = readFileSync(f, "utf8");
      expect(src).toContain('aria-label="English subtitles"');
      expect(src).toContain('"English subtitles"');
      expect(src).not.toContain('"EN"');
    }
  });
});
