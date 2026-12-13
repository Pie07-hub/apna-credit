// Replays of Payash's retest (Phase 4.2, Mon 30 Nov 1:40 PM).
import { describe, expect, it } from "vitest";
import { newSession, step, type Session } from "@/lib/dialogue";
import { parseNumbers } from "@/lib/nlu";

const go = (s: Session, t: string) => step(s, { type: "text", text: t });
const atDoor = () => step(newSession(), { type: "start", consented: true }).session;
const card = (door: "naya" | "purana") => step(newSession(), { type: "start", consented: true, door }).session;

describe("C1: '1' as an article is not an amount", () => {
  it("parses the article as no number, and money as money", () => {
    expect(parseNumbers("मुझे 1 पुराने loan के बारे में बात करनी है।")).toEqual([]);
    expect(parseNumbers("1 बात पूछनी है")).toEqual([]);
    expect(parseNumbers("एक सवाल है")).toEqual([]);
    expect(parseNumbers("1 loan चल रहा है")).toEqual([]);
    expect(parseNumbers("₹1")).toEqual([1]);
    expect(parseNumbers("1 रुपये")).toEqual([1]);
    expect(parseNumbers("1 लाख")).toEqual([100000]);
    expect(parseNumbers("1 हज़ार")).toEqual([1000]);
    expect(parseNumbers("1 महीना")).toEqual([1]);
    expect(parseNumbers("1")).toEqual([1]);
  });

  it('the exact Sarvam output "मुझे 1 पुराने loan के बारे में बात करनी है।" opens the old-loan path with no amount', () => {
    const r = go(atDoor(), "मुझे 1 पुराने loan के बारे में बात करनी है।");
    expect(r.session.door).toBe("purana");
    expect(r.session.slots.loan.principal).toBeUndefined();
    expect(r.session.ask).toBe("loan.principal");
    expect(r.replies[0].display).not.toContain("₹1");
  });

  it("the same words after the old-loan card also store nothing", () => {
    const r = go(card("purana"), "मुझे 1 पुराने loan के बारे में बात करनी है।");
    expect(r.session.slots.loan.principal).toBeUndefined();
    expect(r.session.ask).toBe("loan.principal");
  });

  it("an implausible principal is checked, not stored", () => {
    let s = go(atDoor(), "पुराना loan").session;
    const r = go(s, "₹1 लिए थे");
    expect(r.session.slots.loan.principal).toBeUndefined();
    expect(r.session.ask).toBe("check");
    expect(r.replies[0].display).toContain("₹1 सुना, सही है?");
    // "नहीं" drops it and asks again, with an apology.
    const no = go(r.session, "नहीं");
    expect(no.session.slots.loan.principal).toBeUndefined();
    expect(no.session.ask).toBe("loan.principal");
    expect(no.replies[0].display).toContain("माफ़ कीजिए, शायद मैंने गलत सुना।");
    // A new number in the answer is taken.
    s = go(r.session, "बीस हज़ार").session;
    expect(s.slots.loan.principal).toBe(20000);
  });

  it("a confirmed odd value is kept", () => {
    const s = go(go(atDoor(), "पुराना loan").session, "₹300 लिए थे").session;
    expect(s.ask).toBe("check");
    const yes = go(s, "हाँ, सही है");
    expect(yes.session.slots.loan.principal).toBe(300);
    expect(yes.session.ask).toBe("loan.instalment");
  });

  it("plausibility covers instalment, count and earnings", () => {
    let s = go(go(atDoor(), "पुराना loan").session, "बीस हज़ार लिए थे").session;
    let r = go(s, "रोज़ पच्चीस हज़ार");
    expect(r.session.slots.loan.instalment).toBeUndefined();
    expect(r.session.ask).toBe("check");
    s = go(go(s, "रोज़ 220").session, "रोज़").session;
    r = go(s, "दो हज़ार किस्तें");
    expect(r.session.ask).toBe("check");
    expect(r.session.slots.loan.count).toBeUndefined();
  });

  it('"₹1 मतलब?" after a wrong value apologises, drops it and asks again', () => {
    let s = go(atDoor(), "पुराना loan").session;
    s = go(s, "₹300 लिए थे").session;
    s = go(s, "हाँ").session;
    expect(s.slots.loan.principal).toBe(300);
    const r = go(s, "₹300 मतलब?");
    expect(r.replies[0].display).toContain("माफ़ कीजिए, शायद मैंने गलत सुना।");
    expect(r.session.slots.loan.principal).toBeUndefined();
    expect(r.session.ask).toBe("loan.principal");
  });

  it.each(["ऐसा नहीं कहा", "गलत है", "मैंने ये नहीं बोला", "नहीं, वो नहीं", "क्या मतलब"])('"%s" drops the value just heard', (t) => {
    let s = go(atDoor(), "पुराना loan").session;
    s = go(s, "बीस हज़ार लिए थे").session;
    s = go(s, "रोज़ 220 देता हूँ").session;
    expect(s.slots.loan.instalment).toBe(220);
    const r = go(s, t);
    expect(r.replies[0].display).toContain("माफ़ कीजिए, शायद मैंने गलत सुना।");
    expect(r.session.slots.loan.instalment).toBeUndefined();
    expect(r.session.slots.loan.principal).toBe(20000);
    expect(r.session.ask).toBe("loan.instalment");
  });

  it('a bare "मतलब?" with nothing just said back rephrases the question', () => {
    const s = go(atDoor(), "पुराना loan").session;
    const r = go(s, "मतलब?");
    expect(r.replies[0].display).toContain("माफ़ कीजिए, शायद मैंने गलत सुना।");
    expect(r.session.ask).toBe("loan.principal");
  });

  it('"मतलब" as a filler does not count as a correction', () => {
    const s = go(atDoor(), "पुराना loan").session;
    const r = go(s, "मतलब, बीस हज़ार लिए थे");
    expect(r.session.slots.loan.principal).toBe(20000);
  });
});

describe("C2: switching paths mid-call", () => {
  it("the exact sequence: 'I want a new loan', then 'नहीं, नहीं, मुझे पुराने के बारे में बात करनी है'", () => {
    const a = go(atDoor(), "I want a new loan");
    expect(a.session.door).toBe("naya");
    expect(a.session.ask).toBe("need.amountPurpose");
    const b = go(a.session, "नहीं, नहीं, मुझे पुराने के बारे में बात करनी है");
    expect(b.session.door).toBe("purana");
    expect(b.replies[0].display).toBe("जी, ठीक है, पुराने loan की बात करते हैं। कितने पैसे लिए थे?");
    expect(b.session.ask).toBe("loan.principal");
    expect(b.missed).toBeUndefined();
  });

  it("drops the slots of the old path and keeps the profile", () => {
    let s = go(atDoor(), "नया लोन").session;
    s = go(s, "पचास हज़ार दुकान के लिए चाहिए").session;
    expect(s.slots.need.amount).toBe(50000);
    const r = go(s, "नया नहीं, पुराना loan है");
    expect(r.session.door).toBe("purana");
    expect(r.session.slots.need.amount).toBeUndefined();
    expect(r.session.ask).toBe("loan.principal");
  });

  it.each([
    ["नहीं, पुराने के बारे में", "purana"],
    ["नया नहीं", "purana"],
    ["पुराना loan", "purana"],
    ["दूसरी बात करनी है", "purana"],
  ] as const)('"%s" in the new-loan path switches to %s', (t, to) => {
    const s = go(atDoor(), "नया लोन").session;
    const r = go(s, t);
    expect(r.session.door).toBe(to);
    expect(r.replies[0].display.startsWith("जी, ठीक है, पुराने loan की बात करते हैं।")).toBe(true);
  });

  it("and back: 'नहीं, नया loan चाहिए' from the old-loan path", () => {
    let s = go(atDoor(), "पुराना loan").session;
    s = go(s, "बीस हज़ार लिए थे").session;
    const r = go(s, "नहीं, नया loan चाहिए");
    expect(r.session.door).toBe("naya");
    expect(r.session.slots.loan.principal).toBeUndefined();
    expect(r.replies[0].display.startsWith("जी, ठीक है, नए loan की बात करते हैं।")).toBe(true);
    expect(r.session.ask).toBe("need.amountPurpose");
  });

  it("numbers in the switch sentence are kept for the new path", () => {
    const s = go(atDoor(), "नया लोन").session;
    const r = go(s, "नहीं, पुराने loan में बीस हज़ार लिए थे");
    expect(r.session.door).toBe("purana");
    expect(r.session.slots.loan.principal).toBe(20000);
  });

  it("after a Home card opening, the switch works too", () => {
    const r = go(card("naya"), "नहीं, नहीं, मुझे पुराने के बारे में बात करनी है");
    expect(r.session.door).toBe("purana");
    expect(r.session.ask).toBe("loan.principal");
  });

  it("a running loan named in answer to 'कोई और loan चल रहा है?' is not a switch", () => {
    let s = go(atDoor(), "नया लोन").session;
    for (const t of ["पचास हज़ार दुकान के लिए चाहिए", "नहीं", "हाँ, पूछिए"]) s = go(s, t).session;
    expect(s.ask).toBe("existing.has");
    const r = go(s, "हाँ, एक पुराना loan चल रहा है");
    expect(r.session.door).toBe("naya");
  });

  it("a door said with a negation at the door question", () => {
    expect(go(atDoor(), "नया नहीं, पुराना").session.door).toBe("purana");
  });
});

/** A new-loan call at the assets question. */
function atAssets() {
  let s = atDoor();
  for (const t of ["नया लोन", "पचास हज़ार दुकान के लिए चाहिए", "नहीं", "हाँ, पूछिए", "नहीं", "रोज़ बारह सौ", "रोज़ छह सौ"]) s = go(s, t).session;
  return s;
}

describe("C4: the assets question", () => {
  it("leads with the reason", () => {
    const s = atAssets();
    expect(s.ask).toBe("assets");
    expect(s.last![0].display).toContain("अगर आपके पास सोना, FD या ज़मीन-मकान है, तो उसे गिरवी रखकर bank से बहुत सस्ते ब्याज पर loan मिल सकता है। क्या आपके पास इनमें से कुछ है?");
  });

  it.each(["सोना और FD", "gold और FD दोनों", "FD भी है और सोना भी"])('"%s" keeps both, then asks gold value, then FD value', (t) => {
    const r = go(atAssets(), t);
    expect(r.session.slots.assets).toMatchObject({ gold: true, fd: true });
    expect(r.session.ask).toBe("assets.value");
    expect(r.replies[0].display).toContain("सोना लगभग कितने का होगा?");
    const fd = go(r.session, "एक लाख का");
    expect(fd.session.slots.assets?.goldValue).toBe(100000);
    expect(fd.replies[0].display).toContain("FD लगभग कितने की होगी?");
    const after = go(fd.session, "पता नहीं");
    expect(after.session.ask).not.toBe("assets.value");
  });

  it.each(["ये क्यों पूछ रही हो?", "ये क्यों?", "इसका क्या करोगी?"])('"%s" gets the reason, then the same question', (t) => {
    const r = go(atAssets(), t);
    expect(r.replies[0].display).toContain("क्योंकि सोना, FD या ज़मीन-मकान गिरवी रखकर bank से बहुत सस्ता loan मिल सकता है।");
    expect(r.replies[0].display).not.toContain("समझ नहीं पाई");
    expect(r.session.ask).toBe("assets");
    expect(r.missed).toBeUndefined();
  });

  it("every profile question has its own why", () => {
    let s = atDoor();
    for (const t of ["नया लोन", "पचास हज़ार दुकान के लिए चाहिए", "नहीं", "हाँ, पूछिए", "नहीं"]) s = go(s, t).session;
    expect(s.ask).toBe("profile.dailyEarnings");
    expect(go(s, "क्यों पूछ रही हो").replies[0].display).toContain("ताकि नई किस्त आपकी कमाई से आराम से निकल सके।");
    s = go(s, "रोज़ बारह सौ").session;
    expect(go(s, "ये क्यों").replies[0].display).toContain("ताकि घर का खर्च निकालकर देखें");
  });

  it('"क्यों नहीं" is not a why question', () => {
    let s = atDoor();
    for (const t of ["नया लोन", "पचास हज़ार दुकान के लिए चाहिए", "नहीं"]) s = go(s, t).session;
    expect(s.ask).toBe("profile.permission");
    expect(go(s, "क्यों नहीं, पूछिए").session.flags.profileOk).toBe(true);
  });
});

describe("C7: saving a result on the phone", () => {
  const door2 = () => {
    let s = atDoor();
    for (const t of ["पुराना लोन", "पप्पू भाई से बीस हज़ार लिए, रोज़ 220, सौ दिन, बासठ दिन दे चुका", "नहीं", "हाँ", "अभी नहीं"]) s = go(s, t).session;
    return s;
  };

  it("offers once at goodbye; yes saves only the summary", () => {
    const ask = go(door2(), "बस, धन्यवाद");
    expect(ask.replies[0].display).toBe("ये हिसाब इसी phone पर सेव कर दूँ, ताकि बाद में देख सकें?");
    expect(ask.replies[0].chips).toEqual(["हाँ, सेव करें", "नहीं"]);
    const yes = go(ask.session, "हाँ, सेव करें");
    const saved = yes.replies.find((r) => r.save)!.save!;
    expect(saved).toMatchObject({ door: "purana", principal: 20000, instalment: 220, frequency: "daily", count: 100 });
    expect(saved.per100Year).toBeGreaterThan(60);
    // Numbers and names only: no transcript, no history.
    expect(JSON.stringify(saved)).not.toContain("पप्पू भाई से");
    expect(Object.keys(saved).sort()).toEqual(expect.arrayContaining(["door", "per100Year"]));
    // Finale F2: the rating question comes before goodbye.
    expect(yes.session.ask).toBe("feedback");
    expect(go(yes.session, "छोड़िए").replies.at(-1)!.endCall).toBe(true);
  });

  it("no saves nothing and says goodbye", () => {
    const ask = go(door2(), "बस, धन्यवाद");
    const no = go(ask.session, "नहीं");
    expect(no.replies.some((r) => r.save)).toBe(false);
    expect(no.session.ask).toBe("feedback");
    expect(go(no.session, "छोड़िए").replies[0].endCall).toBe(true);
  });

  it("a call with no result just says goodbye", () => {
    const rate = go(go(atDoor(), "नया लोन").session, "बस, धन्यवाद");
    expect(rate.session.ask).toBe("feedback");
    const r = go(rate.session, "छोड़िए");
    expect(r.replies[0].endCall).toBe(true);
  });
});

describe("Phase 4.4: last fixes before lock", () => {
  const purana = () => go(atDoor(), "पुराना loan").session;

  it("a second principal is never taken silently: 'पहले … बताया था, अब … सुना। कौन सा सही है?'", () => {
    let s = go(purana(), "एक लाख लिए थे").session;
    const r = go(s, "दो हज़ार लिए थे, रोज़ सौ देता हूँ");
    expect(r.replies[0].display).toContain("पहले ₹1,00,000 बताया था, अब ₹2,000 सुना। कौन सा सही है?");
    expect(r.session.slots.loan.principal).toBe(100000);
    s = go(r.session, "पहले वाला").session;
    expect(s.slots.loan.principal).toBe(100000);
    const r2 = go(r.session, "दो हज़ार");
    expect(r2.session.slots.loan.principal).toBe(2000);
  });

  it("the sanity gate stops an absurd yearly cost; a second हाँ gets plain totals, never a loop", () => {
    let s = purana();
    // Every number is plausible on its own, but ₹48,000 back on ₹10,000 is 4.8 times the loan.
    // Finale A3: the check runs before the read-back, so the warning comes with it and one "हाँ" settles it.
    let last = go(s, "दस हज़ार लिए थे");
    for (const t of ["हर महीने दो हज़ार", "चौबीस महीने", "नहीं"]) last = go(last.session, t);
    s = last.session;
    expect(s.ask).toBe("confirm");
    const warned = last.replies.map((x) => x.display).join(" ");
    expect(warned).toContain("ये हिसाब बहुत ज़्यादा आ रहा है। एक बार नंबर पक्का कर लें?");
    expect(s.results?.door2).toBeUndefined();
    expect(warned).not.toMatch(/\d{3,}%/);
    // Phase 5.2 F1: a second "हाँ" used to ask "क्या बदलना है?" for ever. Now the engine's totals, no
    // yearly percentage, then the closing offer.
    const again = go(s, "हाँ");
    const said = again.replies.map((x) => x.display).join(" ");
    expect(said).toContain("जी, आपके नंबर से हाथ में ₹10,000 आए और ₹48,000 चुकाने हैं, यानी ₹38,000 ऊपर से, ये बहुत महंगा है।");
    expect(said).not.toMatch(/%/);
    expect(again.session.ask).toBe("openOffer");
    expect(again.session.results?.door2).toBeUndefined();
  });

  it("a bare number at the read-back that fits no slot asks what it is for", () => {
    let s = purana();
    for (const t of ["बीस हज़ार लिए थे", "रोज़ 220 देता हूँ", "सौ दिन", "नहीं"]) s = go(s, t).session;
    expect(s.ask).toBe("confirm");
    const r = go(s, "₹250");
    expect(r.replies[0].display).toBe("₹250 किस चीज़ का, किस्त या लिए हुए पैसे?");
    const k = go(r.session, "किस्त");
    expect(k.session.slots.loan.instalment).toBe(250);
    expect(k.session.ask).toBe("confirm");
  });

  it("'मैंने' alone is not a miss", () => {
    const r = go(purana(), "मैंने");
    expect(r.replies[0].display).toBe("जी, बताइए…");
    expect(r.missed).toBeUndefined();
    expect(r.session.ask).toBe("loan.principal");
  });
});
