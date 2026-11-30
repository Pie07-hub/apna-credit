// Phase 4.2 C8: the conversation stress suite. Each call is driven through the pure machine with
// Sarvam-style text (digits for "एक", Hinglish, fillers, corrections, path switches, small talk, "why?"
// questions, multi-asset answers), including every bug from Payash's three test rounds.
//
// A driver answers whatever Sakshi asks with a default answer, after saying the conversation's own
// lines when a given question first comes up. On every turn it checks the invariants:
//   1. no implausible value is ever stored;
//   2. the identical question is never asked twice in a row;
//   3. nothing pushes the user to typing ("लिखकर");
//   4. a reply that ends with a question is waiting for an answer, and the call ends with goodbye.
import { describe, expect, it } from "vitest";
import { newSession, plausible, step, type Ask, type Input, type Session } from "@/lib/dialogue";
import { detectIntent, extractSlots } from "@/lib/nlu";

const NUM_KEYS = [
  "loan.principal", "loan.instalment", "loan.count", "offer.principal", "offer.instalment", "offer.count", "need.amount",
  "profile.dailyEarnings", "profile.dailyHouseholdSpend",
];
const num = (s: Session, k: string) => {
  const [a, b] = k.split(".");
  return (s.slots as unknown as Record<string, Record<string, number | undefined>>)[a]?.[b];
};

const DEFAULTS: Partial<Record<Ask, string>> = {
  door: "पुराने loan का हिसाब",
  "loan.principal": "बीस हज़ार लिए थे",
  "loan.instalment": "रोज़ 220 देता हूँ",
  "loan.frequency": "रोज़",
  "loan.count": "सौ दिन",
  "loan.fees": "नहीं",
  "loan.quotedPeriod": "महीने का",
  "need.amountPurpose": "पचास हज़ार दुकान के लिए चाहिए",
  "need.amount": "पचास हज़ार",
  "need.purpose": "दुकान के लिए",
  "profile.businessType": "दुकान है",
  "existing.has": "नहीं",
  "existing.instalment": "रोज़ सौ",
  "existing.frequency": "रोज़",
  "offer.has": "नहीं",
  "offer.principal": "तीस हज़ार",
  "offer.instalment": "हर महीने छह हज़ार",
  "offer.frequency": "हर महीने",
  "offer.count": "छह महीने",
  "offer.fees": "पंद्रह सौ",
  "profile.permission": "हाँ, पूछिए",
  "profile.dailyEarnings": "रोज़ बारह सौ",
  "profile.dailyHouseholdSpend": "रोज़ छह सौ",
  "profile.earningsAndHousehold": "रोज़ बारह सौ, घर का खर्च छह सौ",
  "profile.period": "रोज़ का",
  assets: "कुछ नहीं",
  "assets.which": "सोना और FD",
  "assets.value": "पता नहीं",
  "credit.history": "कभी नहीं",
  "credit.ontime": "हाँ, समय पर",
  "credit.score": "पता नहीं",
  confirm: "हाँ",
  "confirm.what": "कुछ नहीं, सही है",
  howTo: "नहीं",
  openOffer: "बस, धन्यवाद",
  productOffer: "नहीं",
  resume: "हाँ",
  save: "नहीं",
  check: "नहीं",
};

interface Script {
  name: string;
  start?: Input;
  /** Said first, in order, before any question-driven answer. */
  open?: string[];
  /** Said (once, in order) the first time this question is pending, before the default answer. */
  at?: Partial<Record<Ask, string[]>>;
  /** Answers that replace the default for a question. */
  answers?: Partial<Record<Ask, string>>;
  expect: (s: Session, seen: string[]) => void;
}

function drive(sc: Script) {
  let s = step(newSession(), sc.start ?? { type: "start", consented: true }).session;
  const seen: string[] = [s.last!.map((r) => r.display).join(" ")];
  const queue = [...(sc.open ?? [])];
  const said = new Set<string>();
  const used = new Map<string, number>();
  let prev = seen[0];
  for (let turn = 0; turn < 70; turn++) {
    let text = queue.shift();
    const a = s.ask;
    if (text === undefined) {
      const extra = a ? sc.at?.[a] : undefined;
      const i = used.get(a ?? "") ?? 0;
      if (extra && i < extra.length && !said.has(`${a}:${i}`)) {
        said.add(`${a}:${i}`);
        used.set(a ?? "", i + 1);
        text = extra[i];
      } else {
        text = (a && (sc.answers?.[a] ?? DEFAULTS[a])) ?? "बस, धन्यवाद";
      }
    }
    const r = step(s, { type: "text", text });
    s = r.session;
    const shown = r.replies.map((x) => x.display).join(" ");
    seen.push(`U: ${text}`, shown);
    const where = `${sc.name}, turn ${turn} ("${text}" -> "${shown}")`;
    // 1. Never an implausible value in the slots.
    for (const k of NUM_KEYS) {
      const v = num(s, k);
      if (v !== undefined) expect(plausible(s, k, v), `${where}: ${k}=${v}`).toBe(true);
    }
    // 2. Never the identical question twice in a row.
    // A repeat request ("क्या आप दोबारा बोल सकते हैं?") is the one time the same words are right.
    if (shown.trim().endsWith("?") && detectIntent(text).intent !== "repeat") expect(shown, `${where}: repeated`).not.toBe(prev);
    prev = shown;
    // 3. Never pushed to typing.
    expect(shown, where).not.toContain("लिखकर");
    // 4. A question is always waiting for an answer.
    const last = r.replies.at(-1);
    if (last && !last.endCall && last.display.trim().endsWith("?")) expect(s.ask, `${where}: no pending ask`).toBeDefined();
    if (last?.endCall) {
      if (process.env.SHOW_STRESS && sc.name.includes(process.env.SHOW_STRESS)) console.log(seen.join("\n"));
      sc.expect(s, seen);
      return { s, seen };
    }
  }
  throw new Error(`${sc.name}: no goodbye after 70 turns\n${seen.join("\n")}`);
}

const door2Fair = (s: Session) => {
  expect(s.results?.door2?.terms).toMatchObject({ principal: 20000, instalment: 220, frequency: "daily", count: 100 });
  expect(Math.round(s.results!.door2!.cost.nominalAnnualPct)).toBeGreaterThan(60);
};
const door1Top = (id?: string) => (s: Session) => {
  expect(s.results?.door1?.top).toBeDefined();
  if (id) expect(s.results!.door1!.top!.id).toBe(id);
};
const card = (door: "naya" | "purana"): Input => ({ type: "start", consented: true, door });

const SCRIPTS: Script[] = [
  // Round 3 (Mon 30 Nov 1:40 PM)
  { name: "C1: Sarvam's '1' for the article", open: ["मुझे 1 पुराने loan के बारे में बात करनी है।"], expect: door2Fair },
  { name: "C1: the same after the old-loan card", start: card("purana"), open: ["मुझे 1 पुराने loan के बारे में बात करनी है।"], expect: door2Fair },
  { name: "C1: '₹1 मतलब?' after a wrong amount", open: ["पुराना loan", "₹1 लिए थे", "₹1 मतलब?"], expect: door2Fair },
  { name: "C1: implausible count, then the right one", at: { "loan.count": ["दो हज़ार किस्तें"] }, open: ["पुराना loan"], expect: door2Fair },
  { name: "C1: 'ऐसा नहीं कहा' after the instalment", at: { "loan.count": ["ऐसा नहीं कहा"] }, open: ["पुराना loan"], expect: door2Fair },
  { name: "C2: new loan, then 'नहीं, नहीं, मुझे पुराने के बारे में'", open: ["I want a new loan", "नहीं, नहीं, मुझे पुराने के बारे में बात करनी है"], expect: door2Fair },
  { name: "C2: switch after the amount was given", open: ["नया लोन", "पचास हज़ार दुकान के लिए चाहिए", "नया नहीं, पुराना loan है"], expect: door2Fair },
  { name: "C2: old loan to new loan mid-call", open: ["पुराना loan", "बीस हज़ार लिए थे", "नहीं, नया loan चाहिए"], expect: door1Top("mudra_shishu") },
  { name: "C2: 'दूसरी बात करनी है' from the new-loan card", start: card("naya"), open: ["दूसरी बात करनी है"], expect: door2Fair },
  { name: "C3: three misses in a row, then an answer", open: ["पुराना loan", "क ख ग", "च छ ज", "ट ठ ड"], expect: door2Fair },
  { name: "C3: silence twice", open: ["पुराना loan", "", ""], expect: door2Fair },
  { name: "C4: gold and FD both, with values", open: ["नया लोन"], answers: { assets: "gold और FD दोनों", "assets.value": "एक लाख का" }, expect: (s) => {
    expect(s.slots.assets).toMatchObject({ gold: true, fd: true, goldValue: 100000, fdValue: 100000 });
    door1Top("fd_loan_bank")(s);
  } },
  { name: "C4: 'FD भी है और सोना भी'", open: ["नया लोन"], answers: { assets: "FD भी है और सोना भी" }, expect: (s) => expect(s.slots.assets).toMatchObject({ gold: true, fd: true }) },
  { name: "C4: why questions on three profile questions", open: ["नया लोन"], at: { "profile.dailyEarnings": ["ये क्यों पूछ रही हो?"], assets: ["इसका क्या करोगी?"], "credit.history": ["क्यों?"] }, expect: door1Top() },
  // Round 2 (Monday morning)
  { name: "A2.8: 'हाँ, मेरे पास है दोनों।'", open: ["नया लोन"], answers: { assets: "हाँ, मेरे पास है दोनों।", "assets.which": "सोना और FD" }, expect: (s) => expect(s.slots.assets).toMatchObject({ gold: true, fd: true }) },
  { name: "A2.8: monthly earnings and spend in one sentence", open: ["नया लोन"], answers: { "profile.dailyEarnings": "मेरे महीने की कमाई लगभग ₹30,000 है और 15,000 घर का खर्च है।" }, expect: (s) => expect(s.slots.profile).toMatchObject({ dailyEarnings: 1000, dailyHouseholdSpend: 500 }) },
  { name: "A2.8: an amount with no period, then 'महीने का है'", open: ["नया लोन"], answers: { "profile.dailyEarnings": "मेरी कमाई 30,000 है", "profile.period": "महीने का है" }, expect: (s) => expect(s.slots.profile.dailyEarnings).toBe(1000) },
  { name: "A2.8: a full-sentence no to the offer question", open: ["नया लोन"], answers: { "offer.has": "नहीं, अभी तक तो मैंने कहीं पे नहीं check करा।" }, expect: (s) => expect(s.flags.offerNone).toBe(true) },
  { name: "A2.3: small talk mid-flow", open: ["पुराना loan"], at: { "loan.instalment": ["आप कैसे हो, साक्षी जी?"], "loan.count": ["धीरे बोलिए"] }, expect: door2Fair },
  { name: "A2.4: a product question mid-flow, then back", open: ["नया लोन"], at: { "profile.dailyEarnings": ["mudra loan kya hai?"] }, expect: door1Top() },
  { name: "A2.4: off-topic, then back", open: ["पुराना loan"], at: { "loan.instalment": ["क्रिकेट का स्कोर क्या है?"] }, expect: door2Fair },
  // Round 1 (Phase 4)
  { name: "Phase 4: 'ठीक है' at the closing offer is not a new loan", open: ["पुराना loan"], answers: { "profile.permission": "अभी नहीं" }, at: { openOffer: ["ठीक है"] }, expect: door2Fair },
  { name: "Phase 4: everything in one Hinglish sentence, with fillers", open: ["अ... pappu bhai se bees hazaar liye the, matlab roz 220 deta hun, sau din, baasath din de chuka"], expect: door2Fair },
  { name: "Phase 4: an app offer is compared, never recommended", open: ["नया लोन", "तीस हज़ार चाहिए दुकान के लिए"], answers: { "offer.has": "हाँ, एक app दे रहा है", "offer.principal": "तीस हज़ार", "offer.instalment": "हर महीने छह हज़ार", "offer.count": "छह महीने", "offer.fees": "पंद्रह सौ" }, expect: (s) => {
    expect(s.results?.door1?.offerRow?.comparisonOnly).toBe(true);
    expect(s.results?.door1?.top?.id).toBe("mudra_shishu");
  } },
  { name: "Phase 4: '1 लाख' in digits is an amount", open: ["नया लोन", "1 लाख चाहिए दुकान के लिए"], expect: (s) => expect(s.results?.door1?.input.amount).toBe(100000) },
  { name: "Save: yes at goodbye", open: ["पुराना loan"], answers: { save: "हाँ, सेव करें" }, expect: door2Fair },
  // Round 4 (Mon 30 Nov 3:10 to 3:20 PM, live on Vercel), word for word from Sarvam's transcripts.
  {
    name: "Live call A: old loan, gold, then FD with a question, then a new loan, cut off mid-sentence",
    start: { type: "start" },
    open: [
      "हाँ।", "मुझे एक पुराने loan का हिसाब समझना है।", "मैंने लगभग ₹20,000 लिए थे पप्पू भाई से।", "मैं रोज़ का 220 रुपया उन्हें देता हूँ।",
      "मुझे उन्हें 100 दिन तक पैसे देने हैं पप्पू भाई को।", "नहीं, ऐसा तो कोई fees नहीं कटी थी और कोई extra पैसा नहीं लिया था उन्होंने मुझसे।", "हाँ, सही है",
      "हाँ, आप पूछ सकते हो मुझसे।", "हाँ मेरे पास ये सोना पड़ा हुआ है थोड़ा।", "मेरे पास एक FD भी है, उससे क्या हो सकता है?",
      "FD के बारे में बता सकते हो मुझे FD वाले loan के बारे में?", "हाँजी बिल्कुल।", "अ मान लो मुझे 50,000 रुपये चाहिए दुकान के लिए।", "जी।",
      "नहीं नहीं, ऐसा कुछ नहीं है।", "30,000 रुपये कमाई है और।", "15,000 घर का खर्च है, महीने का",
    ],
    expect: (s, seen) => {
      const reply = (u: string) => seen[seen.indexOf(`U: ${u}`) + 1];
      expect(reply("मेरे पास एक FD भी है, उससे क्या हो सकता है?")).toContain("FD पर लोन");
      expect(reply("30,000 रुपये कमाई है और।")).toBe("जी, और…?");
      expect(s.slots.assets).toMatchObject({ gold: true, fd: true });
      expect(s.slots.profile).toMatchObject({ dailyEarnings: 1000, dailyHouseholdSpend: 500 });
      expect(s.results?.door1?.top).toBeDefined();
    },
  },
  {
    name: "Live call B: small talk, a new loan, a yes taken back",
    open: [
      "Hello hello.", "कैसे हो? कैसे हो साक्षी जी? आप कैसे हो?",
      "बहुत बढ़िया साक्षी जी, मैं भी बहुत बढ़िया हूँ। मुझे एक नया loan चाहिए, मुझे उसके बारे में आपसे जानकारी चाहिए थी।",
      "लगभग ₹50,000 चाहिए और दुकान के लिए चाहिए मुझे।", "हाँ।", "क्या आप दोबारा बोल सकते हैं?", "कोई offer नहीं है मेरे पास।", "अरे नहीं, यह offer बोल तो रहा हूँ।",
    ],
    expect: (s, seen) => {
      expect(seen[seen.indexOf("U: क्या आप दोबारा बोल सकते हैं?") + 1]).toBe("ऑफ़र कितने का है?");
      expect(seen[seen.indexOf("U: कोई offer नहीं है मेरे पास।") + 1]).toContain("जी, समझ गई, कोई offer नहीं है।");
      expect(s.flags.offerNone).toBe(true);
      expect(s.slots.offer).toEqual({});
      door1Top("mudra_shishu")(s);
    },
  },
  {
    name: "Live call C: new loan, then 'बताओ कैसे मिलेगा?' to the permission",
    open: ["एक नया loan चाहिए था साक्षी जी।", "50,000 चाहिए रुपये चाहिए और दुकान पे काम के लिए चाहिए।", "नहीं।", "बताओ कैसे मिलेगा?"],
    expect: (s) => {
      expect(s.flags.profileOk).toBe(true);
      door1Top("mudra_shishu")(s);
    },
  },
  { name: "Silence after three reprompts gets no new line", open: ["पुराना loan", "", "", "", "", ""], expect: door2Fair },
  // Round 5 (Mon 30 Nov 4:30 to 5:00 PM, live), word for word from Sarvam's transcripts.
  {
    name: "Live call D: the ₹2,000 fee must never become the principal, and Sakshi is never the lender",
    start: { type: "start" },
    open: [
      "हाँ।", "क्या हाल चाल हैं साक्षी जी? कैसी हैं आप?", "मैं अभी ठीक हूँ साक्षी जी, मुझे एक पुराने loan के बारे में बात करनी है आपसे।", "मैंने",
      "मैंने ₹1,00,000 लिए थे CLAD platform से, Cred से।", "महीने की ₹7000 की किस्त है और 18 महीने तक देनी है।",
      "हाँ, मेरे से इन्होंने processing fee के नाम पे ₹2000 लिए थे।", "₹7000.", "₹7,000.", "हाँ जी बोलिए क्या कह रहे हैं आप?", "हाँ, एक FD पड़ी हुई है।",
    ],
    expect: (s, seen) => {
      expect(s.results?.door2?.terms).toMatchObject({ principal: 100000, instalment: 7000, frequency: "monthly", count: 18, fees: 2000 });
      expect(s.results?.door2?.lenderName).toBe("Cred");
      const pct = s.results!.door2!.cost.nominalAnnualPct;
      expect(pct).toBeGreaterThan(25);
      expect(pct).toBeLessThan(45);
      expect(seen.join(" ")).not.toContain("साक्षी जी से");
      expect(seen[seen.indexOf("U: मैंने") + 1]).toBe("जी, बताइए…");
      expect(seen[seen.indexOf("U: ₹7000.") + 1]).toBe("जी, ₹7,000 की किस्त, सही। बाकी सब ठीक है?");
      expect(s.slots.assets?.fd).toBe(true);
    },
  },
  {
    name: "Live call F: a wedding loan names the bank loan first, and 'सबसे सही रास्ता क्या है?' gets it again",
    open: [
      "नया loan चाहिए", "₹2,00,000 चाहिए और शादी है मेरी बेटी की।", "नहीं", "हाँ", "नहीं", "महीने की 40,000 कमाई है", "घर का खर्च 20,000 महीने का",
      "कुछ नहीं", "हाँ, bank से लिया था, समय पर चुकाया", "750 से ऊपर", "हाँ", "तो सबसे सही रास्ता क्या है ये 2,00,000 रुपये पाने का?",
    ],
    expect: (s, seen) => {
      expect(s.slots.need.purpose).toBe("personal");
      expect(s.results?.door1?.top?.id).toBe("bank_unsecured");
      expect(s.results!.door1!.rank.options.map((o) => o.id)).not.toContain("mudra_shishu");
      const again = seen[seen.indexOf("U: तो सबसे सही रास्ता क्या है ये 2,00,000 रुपये पाने का?") + 1];
      expect(again.startsWith("सबसे सस्ता सही रास्ता: बैंक का बिना गारंटी लोन")).toBe(true);
    },
  },
  {
    name: "Live call G: a door with a greeting, then weekly terms",
    open: ["मुझे एक पुराने loan का हिसाब समझना है। Hello साक्षी।", "₹30,000 लिए थे, हर हफ़्ते ₹1,000 देता हूँ।"],
    answers: { "loan.count": "40 हफ़्ते" },
    expect: (s, seen) => {
      expect(seen[2]).toContain("कितने पैसे लिए थे?");
      expect(seen[4]).toContain("कुल कितने हफ़्ते देने हैं?");
      expect(s.results?.door2?.terms).toMatchObject({ principal: 30000, instalment: 1000, frequency: "weekly" });
    },
  },
];

// Phase 4.5: the 5:44 PM live call, and lender names.
describe("Phase 4.5: lender names and the 'सुनने में' line", () => {
  const go = (s: Session, t: string) => step(s, { type: "text", text: t });
  const card = (s: Session) => s.results?.door2;

  it("the 5:44 PM call: Cred, the right numbers, and still Cred after '100 होगा जी मेरे पास'", () => {
    let s = step(newSession(), { type: "start", consented: true }).session;
    for (const t of [
      "नमस्कार साक्षी जी, आप कैसे हैं?", "मैं भी बिल्कुल ठीक हूँ। मैं आपसे एक पुराने loan के बारे में जानकारी चाहता हूँ।", "मैंने ₹1,00,000 लिए थे Cred platform से।",
      "मैं ₹7000 महीने की किश्त देता हूँ।", "मुझे 18 महीने तक किस्त देनी है।", "हाँ, इन लोगों ने ₹2000 processing fee के नाम से काटे थे।", "हाँ, यह सही है, बिल्कुल सही है।",
    ]) s = go(s, t).session;
    const d2 = card(s)!;
    expect(d2.lenderName).toBe("Cred");
    expect(d2.cost.cashReceived).toBe(98000);
    expect(d2.cost.totalRepay).toBe(126000);
    expect(d2.cost.totalInterest).toBe(28000);
    expect(Math.round(d2.cost.flatPer100Term)).toBe(29);
    expect(s.last!.map((r) => r.display).join(" ")).toContain("सुनने में ये 18 महीने में लगभग उनतीस प्रतिशत लगता है");
    for (const t of ["हाँ जी बिल्कुल।", "हाँ।", "100 होगा जी मेरे पास।"]) s = go(s, t).session;
    expect(card(s)!.lenderName).toBe("Cred");
    expect(s.slots.loan.lenderName).toBe("Cred");
    expect(s.slots.loan).toMatchObject({ principal: 100000, instalment: 7000, count: 18, fees: 2000 });
  });

  it("names before a platform word, and after an honorific in a borrowing turn", () => {
    expect(extractSlots("मैंने ₹1,00,000 लिए थे Cred platform से").loan.lenderName).toBe("Cred");
    expect(extractSlots("KreditBee app से लिया था").loan.lenderName).toBe("KreditBee");
    expect(extractSlots("शर्मा जी से बीस हज़ार लिए").loan.lenderName).toBe("शर्मा जी");
    expect(extractSlots("पप्पू भाई से बीस हज़ार लिए").loan.lenderName).toBe("पप्पू भाई");
  });

  it.each(["होगा जी", "100 होगा जी मेरे पास", "ठीक है जी", "हाँ जी बिल्कुल", "बस, धन्यवाद जी", "नमस्कार साक्षी जी"])('"%s" is never a lender', (t) => {
    expect(extractSlots(t).loan.lenderName).toBeUndefined();
  });

  it("the demo call end to end: पप्पू भाई, '100 दिन में 10%', about ₹70 a year, lender unchanged at goodbye", () => {
    let s = step(newSession(), { type: "start", consented: true }).session;
    for (const t of ["मुझे एक पुराने loan के बारे में बात करनी है", "पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस देने हैं, सौ दिन", "नहीं, कोई fees नहीं", "हाँ, सही है"]) s = go(s, t).session;
    const d2 = card(s)!;
    expect(d2.lenderName).toBe("पप्पू भाई");
    expect(Math.round(d2.cost.flatPer100Term)).toBe(10);
    expect(d2.cost.count).toBe(100);
    expect(Math.round(d2.cost.nominalAnnualPct)).toBe(70);
    expect(s.last!.map((r) => r.display).join(" ")).toContain("सुनने में ये 100 दिन में लगभग दस प्रतिशत लगता है");
    expect(s.last!.map((r) => r.display).join(" ")).not.toContain("सैकड़ा");
    for (const t of ["रुकिए, gold loan के बारे में बताइए", "बस, धन्यवाद जी"]) s = go(s, t).session;
    expect(card(s)!.lenderName).toBe("पप्पू भाई");
    expect(s.slots.loan.lenderName).toBe("पप्पू भाई");
  });
});

describe("C8: conversation stress suite", () => {
  it.each(SCRIPTS.map((x) => [x.name, x] as const))("%s", (_n, sc) => {
    drive(sc);
  });

  it("has about 25 conversations", () => expect(SCRIPTS.length).toBeGreaterThanOrEqual(25));
});
