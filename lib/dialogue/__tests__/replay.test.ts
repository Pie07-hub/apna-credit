// Replays of Payash's test calls (Phase 4, part A).
import { describe, expect, it } from "vitest";
import { newSession, step, type Session } from "@/lib/dialogue";

function call(lines: string[], door?: "naya" | "purana", from?: Session) {
  let r = step(from ?? newSession(), from ? { type: "text", text: lines[0] } : { type: "start", consented: true, door });
  for (const t of from ? lines.slice(1) : lines) r = step(r.session, { type: "text", text: t });
  return { session: r.session, replies: r.replies, text: r.replies.map((x) => x.display).join(" ") };
}

const PAPPU = ["पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ, बासठ दिन दे चुका हूँ", "सौ दिन", "नहीं", "हाँ"];

describe("A4: the ending", () => {
  const done = call(PAPPU, "purana").session;
  it('"ठीक है" after the verdict does not start a new loan', () => {
    for (const t of ["ठीक है", "हाँ जी", "अच्छा"]) {
      const r = step(done, { type: "text", text: t });
      expect(r.replies.map((x) => x.display).join(" "), t).not.toContain("कितने पैसे");
    }
  });
});

describe("A2: picking a path is acknowledged first", () => {
  const atDoor = () => step(newSession(), { type: "start", consented: true }).session;

  it("an old loan with no numbers: acknowledge, say what she'll do, invite a full sentence, ask", () => {
    const r = step(atDoor(), { type: "text", text: "मुझे एक पुराने loan के बारे में बात करनी है" });
    expect(r.replies[0].display).toBe(
      "जी हाँ, ज़रूर। पुराने loan का असली खर्च मिलकर निकालते हैं। आप चाहें तो पूरा एक साथ बता दीजिए, किससे कितना लिया और किस्त कितनी है। पहले बताइए, कितने पैसे लिए थे?",
    );
    expect(r.session.ask).toBe("loan.principal");
  });

  it("a new loan chip", () => {
    const r = step(atDoor(), { type: "text", text: "नया लोन" });
    expect(r.replies[0].display).toBe("जी, ज़रूर। आपके लिए सबसे सस्ता और सुरक्षित रास्ता ढूँढते हैं। बताइए, कितने पैसे चाहिए, और किस काम के लिए?");
  });

  it("the schemes chip asks what work they do", () => {
    const r = step(atDoor(), { type: "text", text: "सरकारी योजना" });
    expect(r.replies[0].display).toBe("जी हाँ। सरकारी योजनाओं में अक्सर सबसे सस्ता loan मिलता है। बताइए, आप क्या काम करते हैं?");
    const work = step(r.session, { type: "text", text: "ठेला लगाता हूँ" });
    expect(work.session.slots.profile.businessType).toBe("street_vendor");
    expect(work.session.ask).toBe("need.amount");
  });

  it("an opening sentence with numbers gets them back instead of the invitation", () => {
    const r = step(atDoor(), { type: "text", text: "पप्पू भाई से 20 हज़ार लिए थे, रोज़ 220 देता हूँ" });
    expect(r.replies[0].display).toBe("जी हाँ, ज़रूर। पप्पू भाई से ₹20,000, रोज़ ₹220, समझ गई। कुल कितने दिन देने हैं?");
  });

  it("short acknowledgements never repeat back to back", () => {
    let s = atDoor();
    const acks: string[] = [];
    for (const t of ["नया लोन", "बीस हज़ार दुकान के लिए चाहिए", "दुकान है", "नहीं", "नहीं", "कमाई हज़ार, खर्च पाँच सौ", "कुछ नहीं", "कभी नहीं"]) {
      const r = step(s, { type: "text", text: t });
      s = r.session;
      const m = r.replies[0].display.match(/^(जी।|अच्छा।|समझ गई।|ठीक है।) /);
      acks.push(m?.[1] ?? "");
    }
    expect(acks.filter(Boolean).length).toBeGreaterThan(1);
    for (let i = 1; i < acks.length; i++) if (acks[i]) expect(acks[i]).not.toBe(acks[i - 1]);
  });
});

describe("A3: the read-back points at the screen once", () => {
  it("the first read-back says how to confirm; the second in the same call does not", () => {
    const first = call(PAPPU.slice(0, 3), "purana");
    expect(first.text).toContain("screen पर लिखी है");
    expect(first.text).toContain("'हाँ, सही है' दबाइए या बोल दीजिए");
    const second = call(["नहीं, 250 रोज़"], undefined, first.session);
    expect(second.session.ask).toBe("confirm");
    expect(second.text).not.toContain("screen");
    expect(second.text.endsWith("सही है?")).toBe(true);
  });
});

describe("A4: after the verdict", () => {
  const verdict = () => step(step(call(PAPPU, "purana").session, { type: "text", text: "हाँ, पूछिए" }).session, { type: "text", text: "कुछ नहीं" });

  it("ends with an open offer, not a loan question", () => {
    const r = verdict();
    expect(r.replies.at(-1)!.display).toContain("बताइए, मैं आपकी और क्या मदद कर सकती हूँ?");
    expect(r.replies.at(-1)!.chips).toEqual(["नया लोन चाहिए", "सरकारी योजनाएँ", "बस, धन्यवाद"]);
  });

  it('"ठीक है" asks what they want to know', () => {
    for (const t of ["ठीक है", "हाँ जी", "अच्छा"]) {
      const r = step(verdict().session, { type: "text", text: t });
      expect(r.replies.map((x) => x.display), t).toEqual(["जी, किस बारे में जानना है?"]);
      expect(r.session.door).toBe("purana");
    }
  });

  it('"बस, धन्यवाद" says goodbye and ends the call', () => {
    for (const t of ["बस, धन्यवाद", "इतना ही", "नहीं"]) {
      const ask = step(verdict().session, { type: "text", text: t });
      expect(ask.replies[0].display, t).toBe("ये हिसाब इसी phone पर सेव कर दूँ, ताकि बाद में देख सकें?");
      // Finale F2: the rating question comes before goodbye.
      const rate = step(ask.session, { type: "text", text: "नहीं" });
      expect(rate.session.ask, t).toBe("feedback");
      const r = step(rate.session, { type: "text", text: "छोड़िए" });
      expect(r.replies[0].display, t).toBe("धन्यवाद! अगली बार loan लेने से पहले एक बार पूछ लीजिएगा। अपना ख़्याल रखिए।");
      expect(r.replies[0].endCall).toBe(true);
      expect(r.session.ask).toBeUndefined();
    }
  });

  it("a clearly asked new loan starts the new-loan questions, keeping the old one as running", () => {
    const r = step(verdict().session, { type: "text", text: "नया लोन चाहिए" });
    expect(r.session.door).toBe("naya");
    expect(r.session.ask).toBe("need.amountPurpose");
    expect(r.session.slots.existing.map((e) => e.source)).toEqual(["door2"]);
  });

  it('"बस सौ दिन" mid-question is an answer, not a goodbye', () => {
    const mid = call(PAPPU.slice(0, 1), "purana").session;
    const r = step(mid, { type: "text", text: "बस सौ दिन" });
    expect(r.session.slots.loan.count).toBe(100);
    expect(r.replies.some((x) => x.endCall)).toBe(false);
  });
});

/** A new-loan call up to the profile block. */
function toProfile(need = "पचास हज़ार दुकान के लिए चाहिए") {
  return call(["नया लोन", need, "नहीं", "हाँ, पूछिए"]).session;
}
const answer = (s: Session, t: string) => step(s, { type: "text", text: t }).session;

describe("A5: the profile questions", () => {
  it("gold and an FD for ₹50,000: the FD loan ranks first, then gold", () => {
    let s = toProfile();
    s = answer(s, "नहीं"); // running loans
    s = answer(s, "रोज़ कमाई 1500, घर का खर्च 600");
    expect(s.ask).toBe("assets");
    s = answer(s, "सोना और FD दोनों हैं");
    // Phase 4.2 C4: both are kept, and each gets its value question, gold first.
    expect(s.ask).toBe("assets.value");
    expect(s.last![0].display).toContain("सोना लगभग कितने का होगा?");
    s = answer(s, "डेढ़ लाख का");
    expect(s.ask).toBe("assets.value");
    expect(s.last![0].display).toContain("FD लगभग कितने की होगी?");
    s = answer(s, "एक लाख");
    expect(s.slots.assets).toMatchObject({ gold: true, fd: true, goldValue: 150000, fdValue: 100000 });
    expect(s.ask).toBe("credit.history");
    s = answer(s, "कभी नहीं");
    expect(s.ask).toBe("confirm");
    s = answer(s, "हाँ");
    expect(s.results!.door1!.rank.options.map((o) => o.id).slice(0, 2)).toEqual(["fd_loan_bank", "gold_loan_bank"]);
  });

  it("a vendor who has never borrowed gets the SVANidhi or Mudra Shishu route", () => {
    let s = call(["नया लोन", "पंद्रह हज़ार ठेले के लिए चाहिए", "नहीं", "हाँ, पूछिए", "नहीं", "रोज़ कमाई 800, घर का खर्च 400", "कुछ नहीं", "कभी नहीं", "हाँ"]).session;
    expect(["pm_svanidhi", "mudra_shishu"]).toContain(s.results!.door1!.top!.id);
    expect(s.history.some((t) => t.display.includes("record बनाइए"))).toBe(true);
    s = answer(s, "नहीं");
    expect(s.ask).toBe("openOffer");
  });

  it("asks at most five profile questions, and never the score when nothing formal was borrowed", () => {
    let s = toProfile("दो लाख दुकान के लिए चाहिए");
    const asks: string[] = [];
    for (const t of ["हाँ", "बैंक को 3000 महीना देता हूँ", "रोज़ कमाई 3000, खर्च 1000", "सोना है", "पचास हज़ार", "हाँ, समय पर"]) {
      asks.push(s.ask!);
      s = answer(s, t);
    }
    expect(s.flags.asked!.length).toBeLessThanOrEqual(5);
    // A bank loan is running, so only the on-time part is asked.
    expect(asks).toContain("credit.ontime");
    expect(s.flags.asked).toEqual(["existing", "earnings", "assets", "assetValue", "history"]);
    expect(s.ask).toBe("confirm");
  });

  it("asks the score only after formal borrowing with nothing to pledge", () => {
    let s = toProfile();
    for (const t of ["नहीं", "रोज़ कमाई 1500, घर का खर्च 600", "कुछ नहीं", "हाँ, समय पर चुकाया"]) s = answer(s, t);
    expect(s.ask).toBe("credit.score");
    s = answer(s, "750 से ऊपर");
    expect(s.slots.score).toBe("high");
    expect(JSON.stringify(s.slots)).not.toContain("750");
    expect(s.ask).toBe("confirm");
  });

  it("every profile question can be skipped, by chip or by voice", () => {
    let s = toProfile();
    const skipped: string[] = [];
    for (const t of ["छोड़िए", "पता नहीं", "रहने दीजिए", "छोड़िए"]) {
      expect(s.ask).not.toBe("confirm");
      skipped.push(s.ask!);
      s = answer(s, t);
    }
    expect(skipped).toEqual(["existing.has", "profile.dailyEarnings", "assets", "credit.history"]);
    expect(s.ask).toBe("confirm");
    s = answer(s, "हाँ");
    // Without earnings there is no affordability check, only cost.
    expect(s.results!.door1!.top!.afford).toBeUndefined();
  });

  it("monthly answers are turned into a day", () => {
    let s = toProfile();
    s = answer(s, "नहीं");
    s = answer(s, "महीने के तीस हज़ार कमाता हूँ, घर का खर्च महीने का पंद्रह हज़ार");
    expect(s.slots.profile).toMatchObject({ dailyEarnings: 1000, dailyHouseholdSpend: 500 });
  });

  it("the old-loan path asks only about assets, then shows the switch and what it saves", () => {
    const r = call(PAPPU, "purana");
    expect(r.session.ask).toBe("profile.permission");
    const asked = step(r.session, { type: "text", text: "हाँ, पूछिए" });
    expect(asked.session.ask).toBe("assets");
    const after = step(asked.session, { type: "text", text: "FD है" });
    expect(after.replies[0].display).toContain("FD पर लोन");
    expect(after.replies[0].display).toMatch(/लगभग ₹[\d,]+ बचेंगे/);
    expect(after.session.ask).toBe("openOffer");
  });
});

describe("demo mode", () => {
  it("plays end to end from the script", async () => {
    const { buildDemo } = await import("@/components/screens/demoTimeline");
    const script = (await import("@/data/demo-script.json")).default;
    const lines = buildDemo();
    expect(lines).toHaveLength(script.lines.length);
    expect(lines.at(-1)!.display).toContain("अपना ख़्याल रखिए");
  });
});

describe("parser: \"ke liye\" means for, not borrowed", () => {
  it("reads the amount needed", async () => {
    const { extractSlots } = await import("@/lib/nlu");
    expect(extractSlots("पचास हज़ार दुकान के लिए चाहिए", { door: "naya" }).need).toMatchObject({ amount: 50000, purpose: "business" });
    expect(extractSlots("बीस हज़ार लिए थे", { door: "purana" }).loan.principal).toBe(20000);
  });
});
