// Every line the app says (brief 2.5, 2.8, 2.9). Each template returns display (Devanagari with digit
// amounts), speak (numbers as Hindi words, for TTS) and en (the subtitle). Templates only place engine
// and slot values into sentences; they never compute a rupee themselves beyond rounding for display.

import {
  roundDerivedTotal,
  roundInstalment,
  rupees,
  toHindiWords,
  wholeRate,
  type Frequency,
  type Verdict,
} from "../finance";
import type { LenderType } from "../nlu";
import type { RankedOption } from "../recommend";
import { romanName } from "./translit";
import type { Door1Result, Door2Result, ExistingLoan, Slots } from "./types";

export interface Line {
  display: string;
  speak: string;
  en: string;
}

type G = "m" | "f";

// ---------- speech ----------

const PHONES = new Set(["112", "1930", "14416"]);
const DIGIT_WORDS = ["शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ"];

/**
 * Display text to TTS text: "₹8,360" -> "आठ हज़ार तीन सौ साठ रुपये"; helplines digit by digit.
 * Round hundreds from 1,100 to 1,900 are said the way users count them: ₹1,500 -> "पंद्रह सौ रुपये".
 */
export function toSpeech(display: string): string {
  return display.replace(/(₹)?(\d+(?:,\d+)*(?:\.\d+)?)/g, (_, rs: string | undefined, num: string) => {
    const plain = num.replace(/,/g, "");
    if (!rs && PHONES.has(plain)) return [...plain].map((d) => DIGIT_WORDS[Number(d)]).join(" ");
    const n = Math.round(Number(plain));
    const words = n === 100 ? "सौ" : n > 1000 && n < 2000 && n % 100 === 0 ? `${toHindiWords(n / 100)} सौ` : toHindiWords(n);
    return rs ? `${words} रुपये` : words;
  });
}

export function line(display: string, en: string): Line {
  return { display, speak: toSpeech(display), en };
}

function join(...parts: Line[]): Line {
  return line(parts.map((p) => p.display).join(" "), parts.map((p) => p.en).join(" "));
}

// ---------- words ----------

const FREQ_HI: Record<Frequency, string> = { daily: "रोज़", weekly: "हर हफ़्ते", monthly: "हर महीने" };
const FREQ_EN: Record<Frequency, string> = { daily: "a day", weekly: "a week", monthly: "a month" };
const UNIT_HI: Record<Frequency, string> = { daily: "दिन", weekly: "हफ़्ते", monthly: "महीने" };
const UNIT_EN: Record<Frequency, [string, string]> = {
  daily: ["day", "days"],
  weekly: ["week", "weeks"],
  monthly: ["month", "months"],
};
const unitEn = (f: Frequency, n: number) => UNIT_EN[f][n === 1 ? 0 : 1];
const g = (s: G, m: string, f: string) => (s === "f" ? f : m);

const VERDICT_HI: Record<Verdict, string> = { safe: "हाथ खुला रहेगा", tight: "हाथ तंग रहेगा", risky: "किस्त भारी पड़ेगी" };
const VERDICT_EN: Record<Verdict, string> = {
  safe: "you'll have room to breathe",
  tight: "money will be tight",
  risky: "the instalments will be too heavy",
};
const VERDICT_EN_TAIL: Record<Verdict, string> = {
  safe: "leaving room to breathe",
  tight: "but money will be tight",
  risky: "but the instalments will be too heavy",
};

const LENDER_FROM_HI: Partial<Record<LenderType, string>> = {
  app: "ऐप से ",
  bank: "बैंक से ",
  nbfc: "फ़ाइनेंस वाले से ",
  mfi: "ग्रुप लोन वालों से ",
  card: "कार्ड से ",
};
const LENDER_FROM_EN: Partial<Record<LenderType, string>> = {
  app: " from the app",
  bank: " from the bank",
  nbfc: " from the finance company",
  mfi: " from the group lender",
  card: " on the card",
};

function lenderFrom(t: Slots["offer"]): [string, string] {
  if (t.lenderName) return [`${t.lenderName} से `, ` from ${romanName(t.lenderName)}`];
  const lt = t.lenderType ?? "unknown";
  return [LENDER_FROM_HI[lt] ?? "", LENDER_FROM_EN[lt] ?? ""];
}

function listHi(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")}, और ${items[items.length - 1]}`;
}
function listEn(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function bankName(o: RankedOption): [string, string] {
  const hi = o.record.name_hi.startsWith("बैंक") ? o.record.name_hi : `बैंक का ${o.record.name_hi}`;
  const en = /^bank\b/i.test(o.record.name_en) ? `a ${o.record.name_en.toLowerCase()}` : `a bank ${o.record.name_en}`;
  return [hi, en];
}

// ---------- fixed lines ----------

export const T = {
  // Demo line 1
  consent: () =>
    line(
      "नमस्ते! मैं साक्षी हूँ, अपना क्रेडिट की AI लोन एक्सपर्ट। आपकी आवाज़ सिर्फ़ हिसाब के लिए इस्तेमाल होगी, कहीं सेव नहीं होगी। आधार या पैन नंबर मत बोलिए। शुरू करें?",
      "Namaste! I'm Sakshi, Apna Credit's AI loan expert. Your voice is used only for the calculation and isn't saved. Please don't say Aadhaar or PAN numbers. Shall we start?",
    ),
  /** Call start (design v4.1 A): the opening line when the call starts after Welcome consent. */
  intro: () => line("नमस्ते! मैं साक्षी बात कर रही हूँ, आपकी AI लोन एक्सपर्ट।", "Hello! I'm Sakshi, your AI loan expert."),
  /** Call start from the Home call button: the intro is followed by this, plus 3 quick replies. */
  howCanIHelp: () => line("बताइए, आपकी किस प्रकार सहायता कर सकती हूँ?", "How can I help you today?"),
  /** Door 1's first question when the call starts from a starter. */
  openNaya: () => line("नया लोन चाहिए? बताइए, कितने पैसे और किस काम के लिए?", "Need a new loan? Tell me how much, and for what?"),
  /** Door 2's first question when the call starts from a starter. */
  openPurana: () => line("पुराने लोन का हिसाब देखते हैं। किससे लिया था, और कितना?", "Let's look at your loan. Who did you borrow from, and how much?"),
  /** She never claims to be human (design v4.1 A). */
  notHuman: () =>
    line(
      "नहीं, मैं साक्षी हूँ, अपना क्रेडिट की AI लोन एक्सपर्ट। हिसाब पक्का है, और फ़ैसला आपका।",
      "No, I'm Sakshi, Apna Credit's AI loan expert. The maths is sound, and the decision is yours.",
    ),
  consentDeclined: () => line("कोई बात नहीं। जब मन हो, शुरू करें दबाइए।", "No problem. Tap start whenever you're ready."),
  // Demo line 3
  door: () =>
    line(
      "बताइए, नया लोन लेना है, या किसी पुराने लोन का हिसाब समझना है?",
      "Do you want a new loan, or to understand a loan you already have?",
    ),

  // ----- Door 2 asks -----
  askLoanPrincipal: () => line("कितने पैसे लिए थे?", "How much did you borrow?"),
  askInstalment: (who: "loan" | "existing" | "offer") =>
    who === "offer"
      ? line("उसकी किस्त कितनी होगी, और रोज़, हफ़्ते या महीने की?", "How much is each instalment, and is it daily, weekly or monthly?")
      : who === "existing"
        ? line("उसकी किस्त कितनी है, और रोज़, हफ़्ते या महीने की?", "How much is its instalment, and is it daily, weekly or monthly?")
        : line("किस्त कितनी देते हैं, और रोज़, हफ़्ते या महीने की?", "How much is each instalment, and is it daily, weekly or monthly?"),
  askFrequency: () => line("ये किस्त रोज़ की है, हर हफ़्ते की, या हर महीने की?", "Is this instalment daily, weekly or monthly?"),
  // Demo line 5 ends with this
  askCount: (f: Frequency) =>
    line(`कुल कितने ${UNIT_HI[f]} देने हैं?`, `For how many ${unitEn(f, 2)} in total?`),
  askOfferCount: (f: Frequency) =>
    line(`कुल कितने ${UNIT_HI[f]} तक किस्त देनी होगी?`, `For how many ${unitEn(f, 2)} would you pay?`),
  // Demo line 7
  askLoanFees: () => line("कोई फ़ाइल चार्ज, या पहले से कटा हुआ पैसा था?", "Was there a file charge, or money cut upfront?"),
  askOfferFees: () => line("कोई फ़ीस, या पहले से कटने वाला पैसा है?", "Is there a fee, or money cut upfront?"),
  askQuotedPeriod: () => line("महीने का या साल का?", "Per month or per year?"),
  /** "ठीक है, रोज़ ₹220।" before the next question (demo line 5). */
  ackInstalment: (instalment: number, f: Frequency) =>
    line(`ठीक है, ${FREQ_HI[f]} ${rupees(instalment)}।`, `Okay, ${rupees(instalment)} ${FREQ_EN[f]}.`),

  // ----- Door 1 asks -----
  askNeedAmountPurpose: () => line("कितने पैसे चाहिए, और किस काम के लिए?", "How much do you need, and for what?"),
  askNeedAmount: () => line("कितने पैसे चाहिए?", "How much do you need?"),
  askNeedPurpose: () =>
    line("ये पैसा दुकान या धंधे के लिए है, या घर के किसी काम के लिए?", "Is this money for your shop or business, or for something at home?"),
  askBusinessType: () => line("आपकी दुकान है, या ठेला-रेहड़ी लगाते हैं?", "Do you have a shop, or do you run a cart or stall?"),
  askExistingHas: () => line("अभी कोई और लोन चल रहा है?", "Is any other loan running right now?"),
  askOfferHas: () =>
    line("क्या किसी ने लोन ऑफ़र किया है, जैसे कोई ऐप या फ़ाइनेंस वाला?", "Has anyone offered you a loan, like an app or a finance company?"),
  askOfferPrincipal: () => line("ऑफ़र कितने का है?", "How much is the offer for?"),
  // Demo line 14
  askProfile: () =>
    line(
      "सही सलाह के लिए, रोज़ की कमाई (माल का खर्च निकालकर) और घर का रोज़ का खर्च बताइए?",
      "For the right advice, tell me your daily earnings after stock costs, and your daily household spend?",
    ),
  askEarnings: () => line("रोज़ की कमाई कितनी है, माल का खर्च निकालकर?", "How much do you earn a day, after stock costs?"),
  askHousehold: () => line("घर का रोज़ का खर्च कितना है?", "How much does your household spend a day?"),
  askGold: () => line("क्या आपके पास सोना या गहने हैं?", "Do you have any gold or jewellery?"),

  // ----- confirm -----
  confirmWhat: () => line("क्या बदलना है? सही नंबर बोलिए।", "What should I change? Say the right number."),

  // ----- close -----
  bridge: () => line("क्या नया पैसा भी चाहिए?", "Do you need new money too?"),
  howTo: () => line("बताऊँ, कैसे मिलेगा?", "Shall I tell you how to get it?"),
  // Demo line 22
  anythingElse: () => line("और कुछ पूछना है? शेयर करना हो तो नीचे बटन है।", "Anything else? The share button is below."),
  goodbye: () => line("धन्यवाद! अपना ख़्याल रखिए।", "Thank you! Take care."),
  share: () => line("शेयर करने के लिए नीचे बटन है।", "The share button is below."),
  explainGeneric: () => line("पूरा हिसाब कार्ड में हिसाब देखिए पर दबाकर देखिए।", "Tap 'Hisaab dekhiye' on the card to see the full calculation."),

  // ----- clarify, repair and safety -----
  notUnderstood: () => line("माफ़ कीजिए, मैं समझ नहीं पाई।", "Sorry, I didn't catch that."),
  sensitive: () => line("कृपया ये नंबर मत बोलिए, इसकी ज़रूरत नहीं है।", "Please don't say that number; it isn't needed."),
  outOfScope: () => line("मैं सिर्फ़ लोन और ब्याज का हिसाब समझाती हूँ।", "I only explain loans and interest."),
  redFlag: () =>
    line(
      "अगर कोई धमकाए या मार-पीट करे, तुरंत 112 पर कॉल कीजिए। लोन ऐप परेशान करे तो 1930 पर या cybercrime.gov.in पर शिकायत कीजिए। ग़ैर-क़ानूनी लेंडर की शिकायत RBI के सचेत पोर्टल (sachet.rbi.org.in) पर भी कर सकते हैं।",
      "If anyone threatens you or turns violent, call 112 right away. If a loan app harasses you, complain on 1930 or at cybercrime.gov.in. You can also report an illegal lender on RBI's Sachet portal (sachet.rbi.org.in).",
    ),
  redFlagResume: () =>
    line("जब ठीक लगे, हाँ बोलिए, हम हिसाब वहीं से जारी रखेंगे।", "When you're ready, say yes and we'll continue from where we left off."),
  distress: () =>
    line(
      "आप अकेले नहीं हैं। अभी टेली-मानस पर 14416 पर मुफ़्त बात कर सकते हैं, दिन-रात। जब मन हो, हम हिसाब बाद में कर सकते हैं।",
      "You're not alone. You can talk to Tele-MANAS free on 14416 right now, day or night. Whenever you feel ready, we can do the calculation later.",
    ),
  repair: (value: number, f?: Frequency) => {
    const tenth = value / 10;
    if (Number.isInteger(tenth) && tenth >= 1) {
      const pre = f ? `${FREQ_HI[f]} ` : "";
      const post = f ? ` ${FREQ_EN[f]}` : "";
      return line(
        `ये नंबर थोड़ा अलग लग रहा है। ${pre}${rupees(value)}, या ${rupees(tenth)}?`,
        `That number looks a little off. ${rupees(value)}${post}, or ${rupees(tenth)}?`,
      );
    }
    return line(
      `ये नंबर थोड़ा अलग लग रहा है। ${rupees(value)} की जगह सही नंबर बताइए?`,
      `That number looks a little off. What is the right number instead of ${rupees(value)}?`,
    );
  },
  keypad: () => line("कृपया नीचे नंबर दबाकर बताइए।", "Please type the number on the keypad below."),
  negativeCost: () =>
    line(
      "इन नंबरों से आप जितना मिला उससे कम लौटा रहे हैं, ये ठीक नहीं लगता। किस्त फिर से बताइए?",
      "With these numbers you'd repay less than you received, which doesn't look right. Could you tell me the instalment again?",
    ),
  /** Used when a reply fails the digit check. Contains no numbers. */
  safeGeneric: () =>
    line("माफ़ कीजिए, ये हिसाब बोलने में दिक्कत आई। नंबर कार्ड पर देखिए।", "Sorry, something went wrong saying this. Please see the numbers on the card."),
  personalNoFormal: () =>
    line(
      "मुद्रा सिर्फ़ दुकान या काम के लिए है। घर के काम के लिए अपने बैंक से बात कीजिए। ये सलाह है, फ़ैसला आपका।",
      "Mudra is only for a shop or business. For a household need, talk to your own bank. This is advice; the decision is yours.",
    ),
  goldLoss: () => line("ध्यान रहे, किस्त न भरी तो गहने जा सकते हैं।", "Remember, if instalments are missed, the jewellery can be lost."),
  svanidhiSubsidy: (subsidyPct: number) =>
    line(
      `समय पर किस्त भरने पर सरकार हर सौ पे साल का लगभग ${rupees(subsidyPct)} ब्याज वापस देती है।`,
      `If you repay on time, the government pays back about ${rupees(subsidyPct)} per ₹100 a year of interest.`,
    ),
};

// ---------- read-backs ----------

/** Demo line 9. */
export function confirmDoor2(loan: Slots["loan"], speaksAs: G): Line {
  const f = loan.frequency!;
  const [fromHi, fromEn] = loan.lenderName ? [`${loan.lenderName} से `, ` from ${romanName(loan.lenderName)}`] : ["", ""];
  const feeHi = loan.feesUnknown ? "फ़ीस पता नहीं" : loan.fees ? `${rupees(loan.fees)} फ़ीस` : "कोई फ़ीस नहीं";
  const feeEn = loan.feesUnknown ? "fee not known" : loan.fees ? `${rupees(loan.fees)} fee` : "no fee";
  const paidHi = loan.paid !== undefined ? `, ${loan.paid} ${UNIT_HI[f]} दे ${g(speaksAs, "चुके", "चुकीं")}` : "";
  const paidEn = loan.paid !== undefined ? `, ${loan.paid} ${unitEn(f, loan.paid)} paid` : "";
  return line(
    `तो: ${fromHi}${rupees(loan.principal!)} लिए, ${FREQ_HI[f]} ${rupees(loan.instalment!)}, ${loan.count} ${UNIT_HI[f]}, ${feeHi}${paidHi}। सही है?`,
    `So: ${rupees(loan.principal!)}${fromEn}, ${rupees(loan.instalment!)} ${FREQ_EN[f]} for ${loan.count} ${unitEn(f, loan.count!)}, ${feeEn}${paidEn}. Correct?`,
  );
}

function existingHi(e: ExistingLoan): string {
  const amt = e.frequency === "daily" ? `${rupees(e.instalment)} रोज़` : `${rupees(e.instalment)} ${FREQ_HI[e.frequency]}`;
  return `${e.lenderName ?? "पुराने लोन"} के ${amt}`;
}
function existingEn(e: ExistingLoan): string {
  return `${rupees(e.instalment)} ${FREQ_EN[e.frequency]} to ${e.lenderName ? romanName(e.lenderName) : "your other loan"}`;
}

/** Demo line 16. */
export function confirmDoor1(slots: Slots, amount: number): Line {
  const o = slots.offer;
  let hi: string;
  let en: string;
  if (o.principal !== undefined && o.instalment !== undefined && o.frequency && o.count !== undefined) {
    const [fromHi, fromEn] = lenderFrom(o);
    const f = o.frequency;
    const tail = `फिर ${o.count} ${UNIT_HI[f]} तक ${FREQ_HI[f]} ${rupees(o.instalment)}।`;
    const tailEn = `then ${rupees(o.instalment)} ${FREQ_EN[f]} for ${o.count} ${unitEn(f, o.count)}.`;
    if (o.fees) {
      hi = `तो: ${fromHi}${rupees(o.principal)}, ${rupees(o.fees)} फ़ीस कटकर हाथ में ${rupees(o.principal - o.fees)}, ${tail}`;
      en = `So: ${rupees(o.principal)}${fromEn}, ${rupees(o.principal - o.fees)} in hand after the ${rupees(o.fees)} fee, ${tailEn}`;
    } else {
      const feeHi = o.feesUnknown ? "फ़ीस पता नहीं" : "कोई फ़ीस नहीं";
      const feeEn = o.feesUnknown ? "fee not known" : "no fee";
      hi = `तो: ${fromHi}${rupees(o.principal)}, ${feeHi}, ${tail}`;
      en = `So: ${rupees(o.principal)}${fromEn}, ${feeEn}, ${tailEn}`;
    }
  } else {
    const business = slots.need.purpose !== "personal";
    hi = `तो: ${rupees(amount)} चाहिए, ${business ? "काम" : "घर के काम"} के लिए।`;
    en = `So: you need ${rupees(amount)} for ${business ? "your business" : "a household need"}.`;
  }
  const p = slots.profile;
  hi += ` रोज़ की कमाई ${rupees(p.dailyEarnings!)}, घर का खर्च ${rupees(p.dailyHouseholdSpend!)}`;
  en += ` Earnings ${rupees(p.dailyEarnings!)} a day, household ${rupees(p.dailyHouseholdSpend!)}`;
  if (slots.existing.length) {
    hi += `, और ${slots.existing.map(existingHi).join(" और ")}`;
    en += `, plus ${slots.existing.map(existingEn).join(" and ")}`;
  }
  return line(`${hi}। सही है?`, `${en}. Correct?`);
}

// ---------- results ----------

/** Demo line 11: what the loan really costs. */
export function door2Cost(r: Door2Result, speaksAs: G, userName?: string): Line {
  const c = r.cost;
  const f = c.frequency;
  const flat = c.flatPer100Term;
  const flatRound = Math.round(flat);
  const flatHi = Number.isInteger(flat) ? toHindiWords(flat) : `लगभग ${toHindiWords(flatRound)}`;
  const flatEn = Number.isInteger(flat) ? `${flat}` : `about ${flatRound}`;
  const whoHi = userName ? `${userName} जी, आप` : "आप";
  const whoEn = userName ? `${romanName(userName)} ji, you'll` : "You'll";
  const rate = rupees(wholeRate(c.nominalAnnualPct));
  const bank = rupees(roundDerivedTotal(r.benchmark.benchmarkInterest));
  return line(
    `${whoHi} ${c.count} ${UNIT_HI[f]} में ${rupees(c.totalRepay)} ${g(speaksAs, "लौटाएँगे", "लौटाएँगी")}, यानी ${rupees(roundDerivedTotal(c.totalInterest))} ब्याज। सुनने में ${flatHi} सैकड़ा लगता है, पर साल के हिसाब से ये हर सौ रुपये पे लगभग ${rate} है। बैंक के सैंपल रेट पर यही लोन लगभग ${bank} ब्याज का होता।`,
    `${whoEn} repay ${rupees(c.totalRepay)} in ${c.count} ${unitEn(f, c.count)}: ${rupees(roundDerivedTotal(c.totalInterest))} interest. It sounds like ${flatEn} per hundred, but per year it's about ${rate} on every ₹100. At a sample bank rate, the same loan would cost about ${bank}.`,
  );
}

/** Demo line 12: overpay, what is left, the better path, and the bridge to Door 1. */
export function door2Coach(r: Door2Result, speaksAs: G, vendor: boolean): Line {
  const first = r.benchmark.isFair
    ? line("आपका लोन ठीक-ठाक है।", "Your loan is fair.")
    : line(
        `आप लगभग ${rupees(roundDerivedTotal(r.benchmark.overpay))} ज़्यादा दे ${g(speaksAs, "रहे", "रही")} हैं।`,
        `You're paying about ${rupees(roundDerivedTotal(r.benchmark.overpay))} extra.`,
      );
  const coachHi =
    r.coaching === "ask_refinance"
      ? "बैंक का मुद्रा लोन लेकर इसे जल्दी ख़त्म करने के बारे में बैंक से पूछिए।"
      : `इसे पूरा कीजिए, और अगली बार ${vendor ? "बैंक से पीएम स्वनिधि लोन पूछिए" : "माल के लिए बैंक का मुद्रा लोन पूछिए"}।`;
  const coachEn =
    r.coaching === "ask_refinance"
      ? "ask a bank whether a Mudra loan could help you close it early."
      : `finish this loan, and next time ask a bank about ${vendor ? "a PM SVANidhi loan" : "a Mudra loan for stock"}.`;
  const b = r.balance;
  const middle =
    b && b.remainingCount > 0
      ? line(
          `इस लोन के ${b.remainingCount} ${UNIT_HI[b.frequency]} और ${rupees(b.remainingAmount)} बाकी हैं: ${coachHi}`,
          `${b.remainingCount} ${unitEn(b.frequency, b.remainingCount)} and ${rupees(b.remainingAmount)} are left: ${coachEn}`,
        )
      : line(coachHi, coachEn.charAt(0).toUpperCase() + coachEn.slice(1));
  return join(first, middle, T.bridge());
}

/** Demo line 18: the offer's real cost and the affordability verdict. */
export function door1Offer(d: Door1Result): Line {
  const row = d.offerRow!;
  const rate = rupees(wholeRate(row.cost.nominalAnnualPct));
  const s1 = row.terms.fees
    ? line(`फ़ीस मिलाकर ये लोन हर सौ रुपये पे साल का लगभग ${rate} का है।`, `Counting the fee, this loan costs about ${rate} on every ₹100 a year.`)
    : line(`ये लोन हर सौ रुपये पे साल का लगभग ${rate} का है।`, `This loan costs about ${rate} on every ₹100 a year.`);
  const verdict = line("ये सलाह है, फ़ैसला आपका।", "This is advice; the decision is yours.");
  const a = row.afford;
  if (!a) return join(s1, verdict);
  const outgo = rupees(roundInstalment(a.totalDailyOutgo));
  const per100 = rupees(Math.round(a.burdenPer100));
  let withHi = "रोज़ लगभग";
  let withEn = "About";
  if (d.existingDaily > 0) {
    withHi = `${d.existingName ?? "पुराने लोन"} के साथ रोज़ लगभग`;
    withEn = d.existingName ? `With ${romanName(d.existingName)}'s loan, about` : "With your other loan, about";
  }
  const s2 = line(
    `${withHi} ${outgo} जाएँगे, यानी हर ₹100 कमाई में से ${per100}: ${VERDICT_HI[a.verdict]}।`,
    `${withEn} ${outgo} a day goes out, ${per100} of every ₹100 you earn: ${VERDICT_EN[a.verdict]}.`,
  );
  return join(s1, s2, verdict);
}

/** Demo line 19: the cheapest right path. `ask` adds "बताऊँ, कैसे मिलेगा?". */
export function door1Top(d: Door1Result, ask: boolean): Line {
  const top = d.top!;
  const [nameHi, nameEn] = bankName(top);
  const rate = rupees(wholeRate(top.ratePct));
  const s1 = line(
    `सबसे सस्ता सही रास्ता: ${nameHi}, हर सौ पे साल का लगभग ${rate} (सैंपल रेट)।`,
    `The cheapest right path: ${nameEn}, about ${rate} per ₹100 a year (sample rate).`,
  );
  const daily = rupees(roundInstalment(top.loan.dailyEquivalent));
  const saving = d.offerRow?.savingVsTop;
  const saveHi = saving && saving.saving > 0 ? `, और इन्हीं ${saving.months} महीनों में भी लगभग ${rupees(roundDerivedTotal(saving.saving))} बचेंगे` : "";
  const saveEn = saving && saving.saving > 0 ? `, and even over the same ${saving.months} months you'd save about ${rupees(roundDerivedTotal(saving.saving))}` : "";
  const vHi = top.afford ? `, ${VERDICT_HI[top.afford.verdict]}` : "";
  const vEn = top.afford ? `, ${VERDICT_EN_TAIL[top.afford.verdict]}` : "";
  const s2 = line(
    `${top.months} महीने की किस्त रखें तो रोज़ लगभग ${daily}${vHi}${saveHi}।`,
    `Over ${top.months} monthly instalments it's about ${daily} a day${vEn}${saveEn}.`,
  );
  return ask ? join(s1, s2, T.howTo()) : join(s1, s2);
}

/** Demo line 21. */
export function nextSteps(top: RankedOption): Line {
  const r = top.record;
  return line(
    `ये कागज़ तैयार रखिए: ${listHi(r.docs)}। ${r.where_hi} और ब्याज दर वहीं पक्की कीजिए। ये सिर्फ़ जानकारी है, लोन की गारंटी नहीं; अपना क्रेडिट लोन नहीं देता।`,
    `Keep these ready: ${listEn(r.docs_en)}. ${r.where_en} and confirm the rate there. This is information, not a loan guarantee; Apna Credit doesn't lend.`,
  );
}

/** "Kaise nikala?" after Door 2. */
export function explainDoor2(r: Door2Result, speaksAs: G): Line {
  const c = r.cost;
  return line(
    `आपको ${rupees(c.cashReceived)} मिले और आप ${rupees(c.totalRepay)} ${g(speaksAs, "लौटाएँगे", "लौटाएँगी")}। बीच का ${rupees(roundDerivedTotal(c.totalInterest))} ब्याज है, और इसे साल के हिसाब से देखें तो हर सौ पे लगभग ${rupees(wholeRate(c.nominalAnnualPct))} बनता है। पूरा हिसाब कार्ड में है।`,
    `You received ${rupees(c.cashReceived)} and will repay ${rupees(c.totalRepay)}. The ${rupees(roundDerivedTotal(c.totalInterest))} in between is interest, which works out to about ${rupees(wholeRate(c.nominalAnnualPct))} per ₹100 a year. The full working is on the card.`,
  );
}
