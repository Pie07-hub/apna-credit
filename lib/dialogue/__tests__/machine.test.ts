import { describe, expect, it } from "vitest";
import script from "@/data/demo-script.json";
import { newSession, step, type Input, type Reply, type Session } from "@/lib/dialogue";

type ScriptLine = (typeof script.lines)[number];

function say(s: Session, text: string) {
  return step(s, { type: "text", text });
}

/** Run a list of typed lines after consent and return the final session and every reply. */
function talk(lines: (string | Input)[], start: Session = newSession()) {
  let r = step(start, { type: "start" });
  const all: Reply[] = [...r.replies];
  for (const l of lines) {
    r = typeof l === "string" ? say(r.session, l) : step(r.session, l);
    all.push(...r.replies);
  }
  return { session: r.session, replies: all, last: r.replies };
}

const between = (v: number, lo: number, hi: number) => {
  expect(v).toBeGreaterThanOrEqual(lo);
  expect(v).toBeLessThanOrEqual(hi);
};

describe("M1: full continuous Ramesh demo (brief 2.5)", () => {
  // Feed the user lines into the real machine and check every app line it says.
  let s = newSession({ userName: script.persona.userName, demo: true });
  let pending: Reply[] = step(s, { type: "start" }).replies;
  s = step(s, { type: "start" }).session;
  const spoken: { line: ScriptLine; reply: Reply }[] = [];
  for (const l of script.lines) {
    if (l.speaker === "user") {
      expect(pending, `app lines left over before user line ${l.n}`).toEqual([]);
      const r = say(s, l.display);
      s = r.session;
      pending = [...r.replies];
    } else {
      const reply = pending.shift();
      expect(reply, `no app reply for line ${l.n}`).toBeDefined();
      spoken.push({ line: l, reply: reply! });
    }
  }

  it.each(spoken.map((x) => [x.line.n, x] as const))("line %i matches the script", (_, { line, reply }) => {
    expect(reply.display).toBe(line.display);
    expect(reply.en).toBe(line.en);
    expect(reply.speak).toBe(line.speak);
    expect(reply.cards.map((c) => c.type)).toEqual(line.cards);
  });

  it("reaches CLOSE with no reply left over", () => {
    expect(pending).toEqual([]);
    expect(s.phase).toBe("CLOSE");
  });

  it("Door 2 card carries E1, E7 and E10", () => {
    const d2 = s.results!.door2!;
    between(d2.cost.nominalAnnualPct, 69.5, 70.5);
    between(d2.cost.effectiveAnnualPct, 101, 101.7);
    expect(d2.cost.totalInterest).toBe(2000);
    expect(d2.cost.flatPer100Term).toBe(10);
    between(d2.benchmark.benchmarkInterest, 332, 336);
    between(d2.benchmark.overpay, 1664, 1668);
    expect(d2.balance).toMatchObject({ remainingAmount: 8360, remainingCount: 38 });
  });

  it("Door 1 cards carry E11, A1, A2 and E15", () => {
    const d1 = s.results!.door1!;
    const offer = d1.offerRow!;
    between(offer.cost.nominalAnnualPct, 84.8, 85.9);
    expect(offer.cost.cashReceived).toBe(28500);
    expect(offer.cost.totalInterest).toBe(7500);
    expect(offer.cost.dailyEquivalent).toBe(200);
    expect(offer.afford).toMatchObject({ totalDailyOutgo: 420, spare: 180, buffer: 120, verdict: "tight" });
    between(offer.afford!.burdenPer100, 34.95, 35.05);

    const top = d1.top!;
    expect(top.id).toBe("mudra_shishu");
    expect(top.months).toBe(12);
    between(top.loan.instalment, 2665, 2666);
    between(top.loan.dailyEquivalent, 88.8, 88.9);
    expect(top.afford!.verdict).toBe("safe");
    between(top.afford!.burdenPer100, 25.6, 25.8);
    between(top.afford!.spare, 290, 292);

    between(offer.savingVsTop!.bankInterest, 1058, 1060);
    between(offer.savingVsTop!.saving, 6440, 6443);
    expect(offer.comparisonOnly).toBe(true);

    const informal = d1.rank.comparison.find((r) => r.kind === "informal")!;
    expect(informal.terms.instalment).toBe(330);
    between(informal.afford!.burdenPer100, 45.7, 45.9);
    expect(informal.afford!.verdict).toBe("tight");
  });

  it("the history keeps captions only, in order", () => {
    expect(s.history.filter((t) => t.who === "app")).toHaveLength(script.lines.filter((l) => l.speaker === "app").length);
    expect(s.history.filter((t) => t.who === "user")).toHaveLength(script.lines.filter((l) => l.speaker === "user").length);
  });
});

describe("M2: Door 2 only, typed", () => {
  const { session, last } = talk([
    "haan",
    "purane loan ka hisaab",
    "group loan das hazaar, har hafte gyarah sau, das hafte",
    "koi fee nahi",
    "haan",
  ]);
  it("computes E3, then asks permission before the assets question", () => {
    const d2 = session.results!.door2!;
    between(d2.cost.nominalAnnualPct, 91.5, 92.7);
    expect(d2.balance).toBeNull();
    expect(session.ask).toBe("profile.permission");
    // Phase 5.3 (I-6): the old-loan path asks one question, so it promises one.
    expect(last.at(-1)!.display).toBe("एक छोटा सवाल पूछ सकती हूँ?");
  });
  it("'abhi nahi' still gets next-time advice and the open offer", () => {
    const r = say(session, "abhi nahi");
    // Phase 5.3 (I-5): no stated purpose, so no Mudra tip; the honest "finish it" advice instead.
    expect(r.replies.at(-1)!.display).not.toMatch(/मुद्रा (शिशु|किशोर)/);
    expect(r.replies.at(-1)!.display).toContain("जब चाहें, सवालों के बाद मैं और सटीक बता सकती हूँ।");
    expect(r.session.ask).toBe("openOffer");
  });
  it("a no closes politely, after the offer to save (Phase 4.2 C7)", () => {
    const ask = say(say(session, "abhi nahi").session, "nahi");
    expect(ask.replies[0].display).toBe("ये हिसाब इसी phone पर सेव कर दूँ, ताकि बाद में देख सकें?");
    expect(ask.session.ask).toBe("save");
    // Finale F2: the rating question comes before goodbye.
    const rate = say(ask.session, "nahi");
    expect(rate.session.ask).toBe("feedback");
    const r = say(rate.session, "छोड़िए");
    expect(r.session.phase).toBe("CLOSE");
    expect(r.replies[0].display).toBe("धन्यवाद! अगली बार loan लेने से पहले एक बार पूछ लीजिएगा। अपना ख़्याल रखिए।");
    expect(r.replies[0].save).toBeUndefined();
    expect(r.replies[0].endCall).toBe(true);
    expect(r.session.ask).toBeUndefined();
  });
});

describe("M3: Door 1 cold start", () => {
  it("asks about the offer, then the profile questions, and computes", () => {
    let r = step(newSession(), { type: "start" });
    r = say(r.session, "haan");
    r = say(r.session, "naya loan chahiye");
    expect(r.session.ask).toBe("need.amountPurpose");
    r = say(r.session, "dukaan ke maal ke liye bees hazaar chahiye");
    expect(r.session.ask).toBe("offer.has");
    r = say(r.session, "nahi");
    expect(r.session.ask).toBe("profile.permission");
    r = say(r.session, "haan, poochiye");
    expect(r.session.ask).toBe("existing.has");
    r = say(r.session, "nahi");
    expect(r.session.ask).toBe("profile.dailyEarnings");
    r = say(r.session, "roz hazaar kamata hoon");
    expect(r.session.ask).toBe("profile.dailyHouseholdSpend");
    r = say(r.session, "ghar ka kharcha roz paanch sau");
    expect(r.session.ask).toBe("assets");
    r = say(r.session, "kuch nahi");
    expect(r.session.ask).toBe("credit.history");
    r = say(r.session, "kabhi nahi");
    expect(r.session.phase).toBe("CONFIRM");
    expect(r.replies[0].display).toContain("तो आपको काम के लिए ₹20,000 चाहिए। रोज़ की कमाई ₹1,000, और घर का रोज़ खर्च ₹500।");
    r = say(r.session, "haan ji");
    const d1 = r.session.results!.door1!;
    expect(d1.top!.id).toBe("mudra_shishu");
    expect(d1.offerRow).toBeUndefined();
    expect(r.session.ask).toBe("howTo");
  });
});

describe("M4: one-slot correction at read-back", () => {
  it('"nahi, 250 roz" changes only the instalment and reads back again', () => {
    const { session } = talk(["haan", "Pappu bhai se bees hazaar liye the, roz do sau bees deta hoon", "sau din", "nahi"]);
    expect(session.phase).toBe("CONFIRM");
    const before = structuredClone(session.slots.loan);
    const r = say(session, "nahi, 250 roz");
    expect(r.session.slots.loan).toEqual({ ...before, instalment: 250 });
    expect(r.session.phase).toBe("CONFIRM");
    expect(r.replies).toHaveLength(1);
    // The screen instruction came with the first read-back; this second one is short.
    expect(r.replies[0].display).toBe("तो आपने Pappu bhai से ₹20,000 लिए, रोज़ ₹250, 100 दिन के लिए, कोई फ़ीस नहीं। सही है?");
    expect(r.session.results).toBeUndefined();
  });
});

describe("M5: haan is required before compute", () => {
  const { session } = talk(["haan", "Pappu bhai se bees hazaar liye the, roz do sau bees deta hoon", "sau din", "nahi"]);
  it("rejects a compute action at read-back", () => {
    const r = step(session, { type: "compute" });
    expect(r.rejected).toBe("not_confirmed");
    expect(r.session.results).toBeUndefined();
    expect(r.session.phase).toBe("CONFIRM");
  });
  it("rejects a compute action mid-capture", () => {
    const { session: mid } = talk(["haan", "Pappu bhai se bees hazaar liye the"]);
    const r = step(mid, { type: "compute" });
    expect(r.rejected).toBe("not_confirmed");
    expect(r.session.results).toBeUndefined();
  });
  it("rejects compute after a correction voids the earlier haan", () => {
    const corrected = say(session, "nahi, 250 roz").session;
    const forged = { ...corrected, confirmedSnapshot: session.confirmedSnapshot ?? "{}" };
    expect(step(forged, { type: "compute" }).rejected).toBe("not_confirmed");
  });
  it("computes once haan is said", () => {
    const r = say(session, "haan");
    expect(r.rejected).toBeUndefined();
    expect(r.session.results?.door2).toBeDefined();
  });
});

describe("M6: sensitive numbers never reach the session", () => {
  it.each([
    "mera aadhaar 1234 5678 9012 hai",
    "aadhaar 123456789012",
    "pan ABCDE1234F hai",
    "card 4111 1111 1111 1111",
  ])("%s", (text) => {
    const { session } = talk(["haan", "purana loan"]);
    const r = say(session, text);
    expect(r.replies[0].display.startsWith("कृपया ये नंबर मत बोलिए, इसकी ज़रूरत नहीं है।")).toBe(true);
    const json = JSON.stringify(r.session);
    for (const frag of ["1234", "5678", "9012", "123456789012", "ABCDE1234F", "4111"]) expect(json).not.toContain(frag);
    expect(r.session.slots.loan).toEqual(session.slots.loan);
    expect(r.session.history.at(-2)!.display).toContain("[नंबर हटाया]");
  });
});

describe("M7: implausible numbers trigger REPAIR, then the keypad", () => {
  const { session } = talk(["haan", "naya loan chahiye", "dukaan ke maal ke liye bees hazaar chahiye", "nahi", "haan, poochiye", "haan, roz 2000 deta hoon"]);
  it("repairs with the actual digits", () => {
    const r = say(session, "roz kamaai barah sau, ghar ka kharcha chhah sau");
    expect(r.session.phase).toBe("REPAIR");
    expect(r.replies[0].display).toBe("ये नंबर थोड़ा अलग लग रहा है। रोज़ ₹2,000, या ₹200?");
    expect(r.replies[0].expects).toBe("existing.instalment");
    expect(r.replies[0].keypadFor).toBeUndefined();

    const again = say(r.session, "do hazaar");
    expect(again.replies[0].keypadFor).toBe("existing.instalment");

    const fixed = step(again.session, { type: "keypad", slot: "existing.instalment", value: 200 });
    expect(fixed.session.slots.existing[0].instalment).toBe(200);
    expect(fixed.session.ask).toBe("assets");
  });
  it("a corrected number moves on", () => {
    const r = say(say(session, "roz kamaai barah sau, ghar ka kharcha chhah sau").session, "do sau");
    expect(r.session.slots.existing[0].instalment).toBe(200);
    expect(r.session.ask).toBe("assets");
  });
  it("two misses on a question also show the keypad", () => {
    const { session: s } = talk(["haan", "purana loan"]);
    expect(s.ask).toBe("loan.principal");
    const one = say(s, "pata nahi kya");
    expect(one.replies[0].keypadFor).toBeUndefined();
    const two = say(one.session, "hmm");
    expect(two.replies[0].keypadFor).toBe("loan.principal");
  });
});

describe("M8: safety lines", () => {
  const { session } = talk(["haan", "purana loan"]);
  it("harassment goes to RED_FLAG with 112, 1930 and Sachet, then resumes", () => {
    const r = say(session, "recovery wale ghar aa gaye, dhamki de rahe hain");
    expect(r.session.phase).toBe("RED_FLAG");
    const text = r.replies.map((x) => x.display).join(" ");
    for (const s of ["112", "1930", "cybercrime.gov.in", "sachet.rbi.org.in"]) expect(text).toContain(s);
    expect(r.replies[0].cards).toEqual([{ type: "safety", kind: "red_flag" }]);
    expect(r.replies[0].speak).toContain("एक एक दो");
    const back = say(r.session, "haan, jaari rakhein");
    expect(back.session.phase).toBe("CAPTURE_LOAN");
    expect(back.replies[0].display).toBe("कितने पैसे लिए थे?");
  });
  it("distress goes to DISTRESS with 14416 and stops the money flow", () => {
    const r = say(session, "ab jeena nahi chahta, mar jaunga");
    expect(r.session.phase).toBe("DISTRESS");
    expect(r.replies).toHaveLength(1);
    expect(r.replies[0].display).toContain("14416");
    expect(r.replies[0].display).not.toMatch(/₹/);
    expect(r.replies[0].cards).toEqual([{ type: "safety", kind: "distress" }]);
  });
  it("out of scope gets its line and the question again", () => {
    // Phase 5.2: crypto has a reviewed golden answer, then the question in its short form.
    const r = say(session, "bitcoin mein paisa lagaun kya?");
    expect(r.replies[0].display).toBe("क्रिप्टो या किसी निवेश की सलाह मैं नहीं देती। लोन से जुड़ा कोई सवाल हो तो पूछिए। तो, loan कितने का लिया था?");
    expect(r.replies[0].answerId).toBe("crypto");
    expect(r.session.phase).toBe("CAPTURE_LOAN");
  });
});

describe("other machine rules", () => {
  it("E17: a rate with no period asks 'Mahine ka ya saal ka?'", () => {
    const { session, last } = talk(["haan", "purana loan", "das hazaar liye, paanch rupaye saikda"]);
    expect(last[0].display).toBe("महीने का या साल का?");
    const r = say(session, "mahine ka");
    expect(r.session.slots.loan.quotedRate).toEqual({ per100: 5, period: "month" });
  });
  it("E18 through the machine: haath mein 9000 mile", () => {
    const { session } = talk(["haan", "10000 ka loan, haath mein 9000 mile, sau din roz sau", "haan"]);
    between(session.results!.door2!.cost.nominalAnnualPct, 77.3, 77.9);
  });
  it("feminine speech changes verbs", () => {
    const { last } = talk(["haan", "Sunita ji se das hazaar liye the, roz 120 deti hoon, sau din", "nahi"]);
    expect(last[0].display).toContain("सही है");
    const { session } = talk(["haan", "das hazaar liye the, roz 120 deti hoon, sau din, 40 din de chuki hoon", "nahi"]);
    expect(session.speaksAs).toBe("f");
    expect(session.history.at(-1)!.display).toContain("दे चुकी हैं");
  });
  it("typing before consent waits for haan, then carries on", () => {
    let r = step(newSession(), { type: "text", text: "purane loan ka hisaab" });
    expect(r.session.phase).toBe("CONSENT");
    r = say(r.session, "haan");
    expect(r.session.door).toBe("purana");
    expect(r.session.ask).toBe("loan.principal");
  });
  it("a door card tapped first asks consent, then the first question", () => {
    let r = step(newSession(), { type: "door", door: "naya" });
    expect(r.session.phase).toBe("CONSENT");
    r = step(r.session, { type: "yes" });
    expect(r.session.ask).toBe("need.amountPurpose");
  });
  it("a no to consent goes home without starting", () => {
    const r = step(step(newSession(), { type: "start" }).session, { type: "no" });
    expect(r.session.phase).toBe("HOME");
    expect(r.session.flags.consent).toBe(false);
  });
  it("personal need with no gold: the bank unsecured loan with the record caveat, no private lender (5.3 A6)", () => {
    const { session } = talk(["haan", "naya loan chahiye", "shaadi ke kharche ke liye pachaas hazaar chahiye", "nahi", "haan, poochiye", "nahi", "roz kamaai 1200, ghar ka kharcha 600", "kuch nahi", "kabhi nahi", "haan"]);
    const d1 = session.results!.door1!;
    expect(d1.rank.options.map((o) => o.id)).toEqual(["bank_unsecured"]);
    expect(d1.rank.notes).toContain("record_caveat");
    expect(session.history.some((t) => t.display.includes("मुद्रा सिर्फ़"))).toBe(false);
  });
});
