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
