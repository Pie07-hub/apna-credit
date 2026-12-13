// Finale A3: parser and loop fixes, one replay per line of the finale prompt.
import { describe, expect, it } from "vitest";
import { newSession, step, type Reply, type Session } from "@/lib/dialogue";
import { parseNumbers } from "@/lib/nlu";

const go = (s: Session, t: string) => step(s, { type: "text", text: t });
const start = (door?: "naya" | "purana") => step(newSession(), door ? { type: "start", consented: true, door } : { type: "start", consented: true }).session;
function run(s: Session, lines: string[]) {
  let r = { session: s, replies: [] as Reply[] };
  for (const t of lines) r = go(r.session, t);
  return r;
}
const said = (rs: Reply[]) => rs.map((r) => r.display).join(" ");
const PAPPU = "पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन";

describe("A3 numbers", () => {
  it.each(["5L चाहिए", "5 L चाहिए", "5 lakh chahiye"])("%s is ₹5,00,000", (t) => {
    expect(run(start("naya"), [t]).session.slots.need.amount).toBe(500000);
  });
  it.each(["zero", "शून्य", "0", "ज़ीरो"])("'%s' at the fee question is a fee of 0", (t) => {
    const r = run(start("purana"), [PAPPU, t]);
    expect(r.session.slots.loan.fees).toBe(0);
    expect(r.session.ask).toBe("confirm");
  });
  it("a minus sign is never a negative amount", () => {
    expect(run(start("purana"), ["पप्पू भाई से -20000 लिए"]).session.slots.loan.principal).toBe(20000);
    expect(parseNumbers("−5000").every((n) => n >= 0)).toBe(true);
    expect(parseNumbers("-220 रोज़")).toEqual([220]);
  });
  it.each(["ek saal", "एक साल"])("'%s' is 12 months", (t) => {
    const r = run(start("purana"), [`बैंक से एक लाख लिए, हर महीने दस हज़ार, ${t}`]);
    expect(r.session.slots.loan.count).toBe(12);
  });
  it("'do lakh pachaas hazaar' is ₹2,50,000", () => {
    expect(run(start("naya"), ["do lakh pachaas hazaar chahiye"]).session.slots.need.amount).toBe(250000);
  });
  it("'I want a loan of two lakh' is a new loan of ₹2,00,000", () => {
    const r = run(start(), ["I want a loan of two lakh"]);
    expect(r.session.door).toBe("naya");
    expect(r.session.slots.need.amount).toBe(200000);
    expect(r.session.slots.loan.principal).toBeUndefined();
  });
});

describe("A3 loops and checks", () => {
  it("the sanity check comes with the read-back; one हाँ settles it", () => {
    const r = run(start("purana"), ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो हज़ार, सौ दिन", "नहीं", "हाँ"]);
    expect(said(r.replies)).toContain("ये हिसाब बहुत ज़्यादा आ रहा है।");
    expect(r.session.ask).toBe("confirm");
    const after = go(r.session, "हाँ");
    expect(said(after.replies)).not.toContain("एक बार नंबर पक्का कर लें?");
    expect(after.session.ask).toBe("openOffer");
  });
  it("a हाँ to a repair question never asks the same thing again", () => {
    let r = run(start("purana"), ["पप्पू भाई से बीस हज़ार लिए, रोज़ सौ, सौ दिन", "नहीं"]);
    const seen = new Set<string>([said(r.replies)]);
    for (let i = 0; i < 4 && r.session.ask !== "openOffer"; i++) {
      r = go(r.session, "हाँ");
      const l = said(r.replies);
      expect(seen.has(l)).toBe(false);
      seen.add(l);
    }
    expect(r.session.ask).toBe("openOffer");
    expect(said(r.replies)).toContain("इन नंबरों से हिसाब नहीं बनता");
    expect(r.session.results?.door2).toBeUndefined();
  });
  it("a corrected instalment after the low check still computes", () => {
    const r = run(start("purana"), ["पप्पू भाई से बीस हज़ार लिए, रोज़ सौ, सौ दिन", "नहीं", "किस्त", "रोज़ दो सौ बीस", "हाँ"]);
    expect(r.session.results?.door2?.terms.instalment).toBe(220);
  });
});
