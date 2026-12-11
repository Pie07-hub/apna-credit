// Phase 5.2 B: the new-loan door and the offer check, hardened. Each line ends at the right card.
import { describe, expect, it } from "vitest";
import { newSession, step, type Reply, type Session } from "@/lib/dialogue";

function call(lines: string[], door: "naya" | "purana", from?: Session) {
  let r = from ? { session: from, replies: [] as Reply[] } : step(newSession(), { type: "start", consented: true, door });
  const all: Reply[] = [];
  for (const t of lines) {
    r = step(r.session, { type: "text", text: t });
    all.push(...r.replies);
  }
  return { session: r.session, replies: r.replies, all, text: r.replies.map((x) => x.display).join(" ") };
}
const ids = (s: Session) => s.results?.door1?.rank.options.map((o) => o.id) ?? [];
const PROFILE = ["नहीं", "हाँ, पूछिए", "नहीं", "रोज़ दो हज़ार", "रोज़ एक हज़ार"];

describe("B: new-loan replays", () => {
  it("shop, ₹50,000, with an FD and gold: FD loan, then gold loan, then Mudra", () => {
    const r = call(["दुकान के लिए पचास हज़ार चाहिए", ...PROFILE, "FD और सोना दोनों हैं", "एक लाख", "एक लाख", "हाँ", "हाँ", "हाँ"], "naya");
    expect(ids(r.session)).toEqual(["fd_loan_bank", "gold_loan_bank", "mudra_shishu"]);
  });

  it("shop, ₹50,000, no assets: Mudra, then the bank; no SVANidhi for a shop", () => {
    const r = call(["दुकान के लिए पचास हज़ार चाहिए", ...PROFILE, "नहीं", "हाँ", "हाँ", "750 से ऊपर", "हाँ"], "naya");
    expect(ids(r.session)).toEqual(["mudra_shishu", "bank_unsecured"]);
  });

  it("a street vendor's ₹15,000 brings SVANidhi in", () => {
    const r = call(["ठेले के लिए पंद्रह हज़ार चाहिए", ...PROFILE, "नहीं", "नहीं", "हाँ"], "naya");
    expect(ids(r.session)).toContain("pm_svanidhi");
  });

  it("a wedding, ₹1 lakh: the bank personal loan first, no Mudra", () => {
    const r = call(["शादी के लिए एक लाख चाहिए", ...PROFILE, "नहीं", "हाँ", "हाँ", "750 से ऊपर", "हाँ"], "naya");
    expect(ids(r.session)[0]).toBe("bank_unsecured");
    expect(ids(r.session).some((i) => i.startsWith("mudra"))).toBe(false);
  });

  it("school fees, ₹20,000: the personal path, no Mudra", () => {
    const r = call(["बच्चों की फ़ीस के लिए बीस हज़ार चाहिए", ...PROFILE, "नहीं", "हाँ", "हाँ", "750 से ऊपर", "हाँ"], "naya");
    expect(r.session.slots.need.purpose).toBe("personal");
    expect(ids(r.session).some((i) => i.startsWith("mudra"))).toBe(false);
  });

  it("the app offer: about ₹85 per ₹100 a year (85.4%), a verdict, and 'फ़ैसला आपका'", () => {
    const r = call(["एक app तीस हज़ार दे रहा है, छह महीने तक हर महीने छह हज़ार, पंद्रह सौ फीस कटेगी। ले लूँ?", "दुकान के लिए", "हाँ", "नहीं", "हाँ"], "naya");
    const offer = r.session.results!.door1!.rank.comparison.find((c) => c.kind === "offer")!;
    expect(offer.cost.nominalAnnualPct).toBeCloseTo(85.4, 1);
    expect(r.text).toContain("ये लोन महँगा है: हर ₹100 पे साल का लगभग ₹85, बैंक के सैंपल रेट पर लगभग ₹12।");
    expect(r.text).toContain("फ़ैसला आपका");
    expect(r.replies.flatMap((x) => x.cards).some((c) => c.type === "offer")).toBe(true);
  });
});

describe("B: after an old-loan result", () => {
  const done = call(["पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ", "सौ दिन", "नहीं", "हाँ"], "purana").session;
  it("'बासठ दिन दे चुका हूँ, कितना बचा?' gives ₹8,360 and 38 days left", () => {
    const r = call(["बासठ दिन दे चुका हूँ, कितना बचा?"], "purana", done);
    expect(r.text).toContain("62 दिन के बाद ₹8,360 बाकी हैं, 38 दिन और।");
    expect(r.session.results!.door2!.balance).toMatchObject({ remainingAmount: 8360, remainingCount: 38 });
  });
  it("'कितना बचा?' with no paid count says it can't yet, never a number", () => {
    const r = call(["कितना बचा?"], "purana", done);
    expect(r.text).toContain("ये हिसाब अभी नहीं कर सकती");
    expect(r.text).not.toMatch(/₹\d/);
  });
});

describe("B: number forms and switches", () => {
  it("'डेढ़ लाख' is ₹1,50,000", () => {
    expect(call(["दुकान के लिए डेढ़ लाख चाहिए"], "naya").session.slots.need.amount).toBe(150000);
  });
  it("'पचास-साठ हज़ार' asks which, and the pick keeps the rest of the turn", () => {
    const ask = call(["दुकान के लिए पचास-साठ हज़ार चाहिए"], "naya");
    expect(ask.text).toBe("₹50,000 या ₹60,000, कितने चाहिए?");
    expect(ask.session.slots.need.amount).toBeUndefined();
    const pick = call(["साठ"], "naya", ask.session);
    expect(pick.session.slots.need).toMatchObject({ amount: 60000, purpose: "business" });
  });
  it("a door switch from new to old and back", () => {
    const r = call(["दुकान के लिए पचास हज़ार चाहिए", "नहीं, पुराने loan के बारे में बात करनी है"], "naya");
    expect(r.session.door).toBe("purana");
    expect(r.session.ask).toBe("loan.principal");
    const back = call(["नहीं, नया loan चाहिए"], "naya", r.session);
    expect(back.session.door).toBe("naya");
    expect(back.session.ask).toBe("need.amountPurpose");
  });
  it("'छोड़िए' to the offer question moves on", () => {
    const r = call(["दुकान के लिए पचास हज़ार चाहिए", "छोड़िए"], "naya");
    expect(r.session.ask).toBe("profile.permission");
  });
  it("assets named at 'कोई और loan चल रहा है?' are kept and no instalment is asked", () => {
    const r = call(["दुकान के लिए पचास हज़ार चाहिए", "नहीं", "हाँ, पूछिए", "FD और सोना दोनों हैं"], "naya");
    expect(r.session.ask).toBe("profile.dailyEarnings");
    expect(r.session.slots.assets).toMatchObject({ gold: true, fd: true });
    expect(r.session.slots.existingDraft).toBeUndefined();
  });
  it("'हाँ' to 'पहले कभी loan लिया है?' and to 'CIBIL score पता है?' is understood", () => {
    // Phase 5.3 (X3): "हाँ" asks "समय पर चुकाया था?" first.
    const q = call(["दुकान के लिए पचास हज़ार चाहिए", ...PROFILE, "नहीं", "हाँ"], "naya");
    expect(q.text).toBe("समय पर चुकाया था?");
    const r = call(["हाँ"], "naya", q.session);
    expect(r.session.slots.history).toBe("ontime");
    const s = call(["हाँ"], "naya", r.session);
    expect(s.text).toBe("लगभग कितना है? 750 से ऊपर, 650 से 750, या 650 से कम?");
  });
});

describe("F3: a bare सौ at the assets question", () => {
  const atAssets = () => call(["दुकान के लिए पचास हज़ार चाहिए", "नहीं", "हाँ, पूछिए", "नहीं", "रोज़ दो हज़ार", "रोज़ एक हज़ार"], "naya").session;
  it.each(["100", "सौ", "100 रुपये"])("'%s' asks 'आपने सोना कहा?', and हाँ records gold", (t) => {
    const r = call([t], "naya", atAssets());
    expect(r.text).toBe("आपने सोना कहा?");
    const y = call(["हाँ"], "naya", r.session);
    expect(y.session.slots.assets).toMatchObject({ gold: true, fd: false });
    expect(y.session.ask).toBe("assets.value");
  });
  it("नहीं asks the assets question again", () => {
    const r = call(["सौ", "नहीं"], "naya", atAssets());
    expect(r.session.ask).toBe("assets");
    expect(r.session.slots.assets).toBeUndefined();
  });
});
