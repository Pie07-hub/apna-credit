// Replays of Payash's Monday test calls (Phase 4.1, A2.8).
import { describe, expect, it } from "vitest";
import { newSession, step, type Session } from "@/lib/dialogue";

const go = (s: Session, t: string) => step(s, { type: "text", text: t });
const atDoor = () => step(newSession(), { type: "start", consented: true }).session;
/** A new-loan call that has reached the profile permission. */
function atPermission() {
  let s = atDoor();
  for (const t of ["नया लोन", "पचास हज़ार दुकान के लिए चाहिए", "नहीं"]) s = go(s, t).session;
  return s;
}
const profile = () => go(go(atPermission(), "हाँ, पूछिए").session, "नहीं").session; // permission, no running loan

describe("A2.8 replays", () => {
  it('"आप कैसे हो, साक्षी जी?" gets small talk, then the help question', () => {
    const r = go(atDoor(), "आप कैसे हो, साक्षी जी?");
    expect(r.replies[0].display).toBe("मैं ठीक हूँ, धन्यवाद! आप बताइए, कैसे हैं? और आज मैं आपकी किस प्रकार सहायता कर सकती हूँ?");
    expect(r.session.ask).toBe("door");
    expect(r.missed).toBeUndefined();
  });

  it('"नहीं, अभी तक तो मैंने कहीं पे नहीं check करा।" to the offer question is a no', () => {
    let s = atDoor();
    for (const t of ["नया लोन", "पचास हज़ार दुकान के लिए चाहिए"]) s = go(s, t).session;
    expect(s.ask).toBe("offer.has");
    const r = go(s, "नहीं, अभी तक तो मैंने कहीं पे नहीं check करा।");
    expect(r.session.flags.offerNone).toBe(true);
    expect(r.session.ask).toBe("profile.permission");
  });

  it('"हाँ, मेरे पास है दोनों।" to the assets question asks which two', () => {
    let s = profile();
    for (const t of ["रोज़ बारह सौ", "रोज़ छह सौ"]) s = go(s, t).session;
    expect(s.ask).toBe("assets");
    const r = go(s, "हाँ, मेरे पास है दोनों।");
    expect(r.replies[0].display).toBe("कौन से दो, सोना, FD, या ज़मीन-मकान?");
    expect(r.replies[0].chips).toEqual(["सोना", "FD", "ज़मीन/मकान"]);
    expect(r.replies[0].display).not.toContain("समझ नहीं पाई");
    const which = go(r.session, "सोना और FD");
    expect(which.session.slots.assets).toMatchObject({ gold: true, fd: true, property: false });
  });

  it('"दोनों है मेरे पास।" right after naming two takes those two', () => {
    let s = profile();
    for (const t of ["रोज़ बारह सौ", "रोज़ छह सौ"]) s = go(s, t).session;
    const r = go(s, "सोना और FD");
    expect(r.session.slots.assets).toMatchObject({ gold: true, fd: true });
  });

  it('"मेरे महीने की कमाई लगभग ₹30,000 है और 15,000 घर का खर्च है।" keeps both, as monthly', () => {
    const r = go(profile(), "मेरे महीने की कमाई लगभग ₹30,000 है और 15,000 घर का खर्च है।");
    expect(r.session.slots.profile).toMatchObject({ dailyEarnings: 1000, dailyHouseholdSpend: 500 });
    expect(r.replies[0].display.startsWith("₹30,000 महीने की कमाई और ₹15,000 महीने का घर खर्च, समझ गई।")).toBe(true);
    expect(r.session.ask).toBe("assets");
  });

  it('"महीने का है" after an amount with no period attaches to it', () => {
    const asked = go(profile(), "मेरी कमाई 30,000 है");
    expect(asked.session.ask).toBe("profile.period");
    expect(asked.replies[0].display).toContain("₹30,000, रोज़ का है, या महीने का?");
    const r = go(asked.session, "महीने का है");
    expect(r.session.slots.profile.dailyEarnings).toBe(1000);
    expect(r.replies[0].display).toContain("₹30,000 महीने की कमाई, समझ गई।");
    expect(r.session.ask).toBe("profile.dailyHouseholdSpend");
  });

  it('"मुझे आप ज़रा मुद्रा loan के बारे में कुछ और बताइए बातें।" explains Mudra, then offers to check', () => {
    const r = go(atDoor(), "मुझे आप ज़रा मुद्रा loan के बारे में कुछ और बताइए बातें।");
    const t = r.replies[0].display;
    expect(t).toContain("मुद्रा लोन सरकार की योजना है");
    // Phase 5.3 0b: no tiers out loud; they stay on the card.
    expect(t).toContain("छोटे काम के लिए ₹50,000 तक");
    expect(t).not.toContain("शिशु");
    expect(t.endsWith("आपके लिए इसका हिसाब लगाऊँ?")).toBe(true);
    expect(r.session.ask).toBe("productOffer");
    const yes = go(r.session, "हाँ");
    expect(yes.replies[0].display).toContain("आप क्या काम करते हैं?");
  });

  it('"gold loan के बारे में आप मुझे बता सकते हैं?" mid-earnings explains gold, then returns to earnings', () => {
    const s = profile();
    expect(s.ask).toBe("profile.dailyEarnings");
    const r = go(s, "gold loan के बारे में आप मुझे बता सकते हैं?");
    const t = r.replies[0].display;
    expect(t).toContain("गोल्ड लोन");
    expect(t).toContain("बैंक सोना बेच सकता है");
    expect(t).toContain("अब आपके लिए हिसाब लगाते हैं।");
    expect(t.endsWith("कमाई कितनी है, माल का खर्च निकालकर? रोज़ की या महीने की।")).toBe(true);
    expect(r.session.ask).toBe("profile.dailyEarnings");
  });

  it("gold loan and FD in one question answers both", () => {
    const t = go(atDoor(), "gold loan और FD के बारे में पता है आपको?").replies[0].display;
    expect(t.indexOf("गोल्ड लोन")).toBeLessThan(t.indexOf("FD पर लोन"));
  });

  it("a product not in our data is not invented", () => {
    const r = go(atDoor(), "home loan के बारे में बताइए");
    expect(r.replies[0].display).toContain("इसकी पक्की जानकारी अभी मेरे पास नहीं है");
  });

  it("the profile starts only after 'हाँ, पूछिए', one question per turn", () => {
    const s = atPermission();
    expect(s.ask).toBe("profile.permission");
    expect(s.last![0].display).toBe("सही सलाह के लिए क्या मैं आपसे चार-पाँच छोटे सवाल पूछ सकती हूँ? किसी का जवाब नहीं देना हो तो 'छोड़िए' बोल दीजिए।");
    expect(s.last![0].chips).toEqual(["हाँ, पूछिए", "अभी नहीं"]);
    const r = go(s, "हाँ, पूछिए");
    expect(r.session.ask).toBe("existing.has");
    expect(r.replies[0].display).toBe("जी, धन्यवाद। अभी कोई और लोन चल रहा है?");
  });

  it("'अभी नहीं' gives general options and the offer to be more exact", () => {
    let s = go(atPermission(), "अभी नहीं").session;
    expect(s.ask).toBe("confirm");
    s = go(s, "हाँ").session;
    expect(s.results!.door1!.top).toBeDefined();
    expect(s.history.some((t) => t.display.includes("जब चाहें, सवालों के बाद मैं और सटीक बता सकती हूँ।"))).toBe(true);
  });

  it("starter cards: the exact new openings, with no double greeting", () => {
    for (const [door, text] of [
      ["purana", "नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप किसी पुराने loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ?"],
      ["naya", "नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप नए loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ?"],
    ] as const) {
      const r = step(newSession(), { type: "start", consented: true, door });
      expect(r.replies).toHaveLength(1);
      expect(r.replies[0].display).toBe(text);
      expect(r.replies[0].display.match(/नमस्ते/g)).toHaveLength(1);
    }
  });

  it("a free first answer after a starter card is acknowledged, not missed", () => {
    const s = step(newSession(), { type: "start", consented: true, door: "purana" }).session;
    const r = go(s, "मुझे अपने पुराने loan का हिसाब जानना है");
    expect(r.missed).toBeUndefined();
    expect(r.replies[0].display).toContain("पहले बताइए, कितने पैसे लिए थे?");
  });

  it("new fees lines", () => {
    let s = step(newSession(), { type: "start", consented: true, door: "purana" }).session;
    s = go(s, "बीस हज़ार लिए, रोज़ 220, सौ दिन").session;
    expect(s.last![0].display).toContain("क्या इस लोन के लिए कोई फ़ीस या extra चार्ज कटा था?");
  });
});

describe("A2.2 no dead-end reprompts", () => {
  it("never the same question twice: plainer the second time, then the offer to skip or type", () => {
    let s = profile();
    const lines: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = go(s, "हम्म");
      lines.push(r.replies[0].display);
      s = r.session;
    }
    expect(lines[0].startsWith("माफ़ कीजिए, मैं समझ नहीं पाई।")).toBe(true);
    expect(lines[1]).toBe("एक दिन में कितना कमाते हैं?");
    expect(lines[2].startsWith("आप 'छोड़िए' बोलकर आगे बढ़ सकते हैं, या नीचे से चुन लीजिए।")).toBe(true);
    expect(new Set(lines).size).toBe(3);
  });

  it("an unclear yes/no asks once 'मतलब हाँ, या नहीं?'", () => {
    let s = atDoor();
    for (const t of ["नया लोन", "पचास हज़ार दुकान के लिए चाहिए"]) s = go(s, t).session;
    expect(go(s, "देखा था कुछ").replies[0].display).toBe("मतलब हाँ, या नहीं?");
  });
});

describe("A2.3 small talk and guardrails", () => {
  const mid = () => profile();
  it.each([
    ["नमस्ते", "नमस्ते जी!"],
    ["धन्यवाद", "जी, आपका स्वागत है।"],
    ["आवाज़ आ रही है?", "जी, मैं सुन रही हूँ।"],
    ["आप कौन हैं?", "मैं साक्षी हूँ, अपना क्रेडिट की AI लोन एक्सपर्ट।"],
    ["क्रिकेट का स्कोर क्या है?", "मैं loan और पैसों से जुड़ी बातों में मदद करती हूँ।"],
    ["तुम पागल हो", "मैं आपकी मदद के लिए हूँ।"],
  ])("%s, then back to the pending question", (said, starts) => {
    const r = go(mid(), said);
    expect(r.replies[0].display.startsWith(starts)).toBe(true);
    expect(r.replies[0].display.endsWith("कमाई कितनी है, माल का खर्च निकालकर? रोज़ की या महीने की।")).toBe(true);
    expect(r.session.ask).toBe("profile.dailyEarnings");
  });

  it('"धीरे बोलिए" marks the reply slower', () => {
    const r = go(mid(), "थोड़ा धीरे बोलिए");
    expect(r.replies[0].slower).toBe(true);
    expect(r.replies[0].display.startsWith("जी, अब थोड़ा धीरे बोलती हूँ।")).toBe(true);
  });

  it('"एक मिनट रुकिए" waits: silence is not a miss', () => {
    const w = go(mid(), "एक मिनट रुकिए");
    expect(w.replies[0].display).toBe("जी, आराम से। जब तैयार हों, बोलिए।");
    const silent = go(w.session, "");
    expect(silent.replies).toEqual([]);
    expect(silent.missed).toBeUndefined();
    expect(go(silent.session, "रोज़ बारह सौ").session.slots.profile.dailyEarnings).toBe(1200);
  });

  it('"बस, धन्यवाद" still ends the call at the closing offer', () => {
    let s = atDoor();
    for (const t of ["पुराना लोन", "बीस हज़ार लिए, रोज़ 220, सौ दिन, बासठ दिन दे चुका", "नहीं", "हाँ", "अभी नहीं"]) s = go(s, t).session;
    expect(s.ask).toBe("openOffer");
    const ask = go(s, "धन्यवाद");
    expect(ask.session.ask).toBe("save");
    // Finale F2: the rating question comes before goodbye.
    const rate = go(ask.session, "नहीं");
    expect(rate.session.ask).toBe("feedback");
    expect(go(rate.session, "छोड़िए").replies[0].endCall).toBe(true);
  });
});
