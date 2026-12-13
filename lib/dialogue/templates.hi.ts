// Every line the app says (brief 2.5, 2.8, 2.9). Each template returns display (Devanagari with digit
// amounts), speak (numbers as Hindi words, for TTS) and en (the subtitle). Templates only place engine
// and slot values into sentences; they never compute a rupee themselves beyond rounding for display.

import {
  DEFAULT_SAMPLE_RATE_PCT,
  roundDerivedTotal,
  roundInstalment,
  rupees,
  toHindiWords,
  wholeRate,
  type Frequency,
  type Verdict,
} from "../finance";
import type { LenderType } from "../nlu";
import type { EaseLabel, RankedOption } from "../recommend";
import { romanName } from "./translit";
import type { Door1Result, Door2Result, ExistingLoan, Slots } from "./types";

export type WhyTopic =
  | "permission" | "existing" | "earnings" | "household" | "assets" | "assetValue" | "history" | "score"
  | "loan" | "need" | "offer" | "work" | "general";

const WHY_LINES: Record<WhyTopic, [string, string]> = {
  permission: ["ताकि आपके लिए सबसे सस्ता और सही रास्ता बता सकूँ।", "So I can tell you the cheapest right option for you."],
  existing: ["ताकि चल रही किस्तें जोड़कर देखें कि हाथ तंग तो नहीं होगा।", "So we add your running instalments and see if money gets tight."],
  earnings: ["ताकि नई किस्त आपकी कमाई से आराम से निकल सके।", "So the new instalment fits easily in what you earn."],
  household: ["ताकि घर का खर्च निकालकर देखें कि किस्त के लिए कितना बचता है।", "So we see how much is left for the instalment after home costs."],
  assets: ["क्योंकि सोना, FD या ज़मीन-मकान गिरवी रखकर bank से बहुत सस्ता loan मिल सकता है।", "Because a bank can lend much cheaper against gold, an FD or land or a house."],
  assetValue: ["ताकि पता चले कि इसके बदले कितना loan मिल सकता है।", "So we know how much you could borrow against it."],
  history: ["क्योंकि पहले समय पर चुकाया loan, bank से सस्ता loan पाने में मदद करता है।", "Because a loan repaid on time helps you get a cheaper bank loan."],
  score: ["क्योंकि अच्छे CIBIL score पर bank बिना गिरवी के भी loan दे सकता है।", "Because with a good CIBIL score a bank may lend without security."],
  loan: ["ताकि इस loan का असली खर्च निकाल सकूँ।", "So I can work out what this loan really costs."],
  need: ["ताकि उतने पैसे के लिए सबसे सस्ता रास्ता ढूँढ सकूँ।", "So I can find the cheapest way to get that money."],
  offer: ["ताकि उस offer का असली खर्च निकालकर तुलना कर सकूँ।", "So I can work out that offer's real cost and compare."],
  work: ["क्योंकि कुछ सरकारी योजनाएँ खास काम वालों के लिए हैं।", "Because some government schemes are for particular kinds of work."],
  general: ["ताकि आपको सही हिसाब बता सकूँ।", "So I can give you the right numbers."],
};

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
/** A number as spoken: डेढ़, ढाई, साढ़े x for halves, "x दशमलव y" for other decimals (Phase 5.3 0b). */
function numberWords(plain: string): string {
  const v = Number(plain);
  if (!Number.isInteger(v)) {
    const whole = Math.floor(v);
    if (Math.abs(v - whole - 0.5) < 1e-9) {
      if (whole === 1) return "डेढ़";
      if (whole === 2) return "ढाई";
      return `साढ़े ${toHindiWords(whole)}`;
    }
    const [w, d] = plain.split(".");
    return `${toHindiWords(Number(w))} दशमलव ${[...d].map((x) => DIGIT_WORDS[Number(x)]).join(" ")}`;
  }
  return v === 100 ? "सौ" : v > 1000 && v < 2000 && v % 100 === 0 ? `${toHindiWords(v / 100)} सौ` : toHindiWords(v);
}

const NUM = String.raw`\d+(?:,\d+)*(?:\.\d+)?`;
const UNIT = String.raw`(हज़ार|हजार|लाख|करोड़|करोड)`;
const plainOf = (n: string) => n.replace(/,/g, "");

/**
 * Display text to speech text. Digits become Hindi words, "₹" becomes रुपये after the number and its
 * unit ("₹20 लाख" is "बीस लाख रुपये", "₹5 से ₹10 लाख" is "पाँच से दस लाख रुपये"), "85%" is "पचासी
 * प्रतिशत", and "फ़ीस" / "fees" are said "फीस". Helplines are read digit by digit.
 */
export function toSpeech(display: string): string {
  let t = display;
  // "₹5 से ₹10 लाख": the first amount shares the unit when it is the smaller number.
  t = t.replace(new RegExp(String.raw`₹(${NUM})\s*से\s*₹(${NUM})\s*${UNIT}`, "g"), (m, a: string, b: string, u: string) =>
    Number(plainOf(a)) < Number(plainOf(b)) ? `${numberWords(plainOf(a))} से ${numberWords(plainOf(b))} ${u} रुपये` : m,
  );
  t = t.replace(new RegExp(String.raw`₹(${NUM})\s*${UNIT}`, "g"), (_, a: string, u: string) => `${numberWords(plainOf(a))} ${u} रुपये`);
  t = t.replace(new RegExp(String.raw`(${NUM})\s*%`, "g"), (_, a: string) => `${numberWords(plainOf(a))} प्रतिशत`);
  t = t.replace(new RegExp(String.raw`(₹)?(${NUM})`, "g"), (_, rs: string | undefined, num: string) => {
    const plain = plainOf(num);
    if (!rs && PHONES.has(plain)) return [...plain].map((d) => DIGIT_WORDS[Number(d)]).join(" ");
    const words = numberWords(plain);
    return rs ? `${words} रुपये` : words;
  });
  t = t.replace(/फ़ीस/g, "फीस").replace(/(^|[^A-Za-z])fees?(?![A-Za-z])/gi, "$1फीस");
  return t;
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

/** The affordability check, said in rupees (Phase 4 A5). */
const AFFORD_HI: Record<Verdict, string> = {
  safe: "आपकी बचत से आराम से निकल जाएगी",
  tight: "आपकी बचत से थोड़ी मुश्किल होगी",
  risky: "जो आपकी बचत पर भारी पड़ेगी",
};
const AFFORD_EN: Record<Verdict, string> = {
  safe: "comfortably within what you have spare",
  tight: "a bit of a stretch on what you have spare",
  risky: "too heavy for what you have spare",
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
  /** A call started from the Home "new loan" card: replaces the intro and the first question. */
  openNaya: () =>
    line(
      "नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप नए loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ?",
      "Hello, this is Sakshi. I can see you'd like to know about a new loan. Tell me, how can I help?",
    ),
  /** A call started from the Home "old loan" card. */
  openPurana: () =>
    line(
      "नमस्ते, मैं साक्षी बात कर रही हूँ। जैसा कि मैं देख पा रही हूँ, आप किसी पुराने loan के बारे में जानकारी चाहते हैं। बताइए, मैं किस प्रकार सहायता कर सकती हूँ?",
      "Hello, this is Sakshi. I can see you'd like to know about a loan you already have. Tell me, how can I help?",
    ),
  /** She never claims to be human (design v4.1 A). */
  notHuman: () =>
    line(
      "नहीं, मैं साक्षी हूँ, अपना क्रेडिट की AI लोन एक्सपर्ट। हिसाब पक्का है, और फ़ैसला आपका।",
      "No, I'm Sakshi, Apna Credit's AI loan expert. The maths is sound, and the decision is yours.",
    ),
  // Path picks (Phase 4 A2): acknowledge, say what she will do, invite a full sentence, then ask.
  ackPurana: () =>
    line(
      "जी हाँ, ज़रूर। पुराने loan का असली खर्च मिलकर निकालते हैं। आप चाहें तो पूरा एक साथ बता दीजिए, किससे कितना लिया और किस्त कितनी है।",
      "Yes, of course. Let's work out what your old loan really costs. You can say it all at once: who from, how much, and the instalment.",
    ),
  ackNaya: () =>
    line("जी, ज़रूर। आपके लिए सबसे सस्ता और सुरक्षित रास्ता ढूँढते हैं।", "Sure. Let's find the cheapest and safest way for you."),
  ackSchemes: () =>
    line("जी हाँ। सरकारी योजनाओं में अक्सर सबसे सस्ता loan मिलता है।", "Yes. Government schemes often have the cheapest loans."),
  /** The numbers heard in the opening sentence, read back as an acknowledgement instead of the invitation. */
  ackHeard: (yes: string, parts: string[], partsEn: string[]) => line(`${yes} ${parts.join(", ")}, समझ गई।`, `Sure. ${partsEn.join(", ")}: got it.`),
  leadPurana: () => line("पहले बताइए,", "First, tell me:"),
  leadNaya: () => line("बताइए,", "Tell me:"),
  askWork: () => line("बताइए, आप क्या काम करते हैं?", "Tell me, what work do you do?"),
  /** Short acknowledgement between answers; the word is picked by the machine, never twice in a row. */
  ackWord: (word: string) => line(word, { "जी।": "Okay.", "अच्छा।": "I see.", "समझ गई।": "Got it.", "ठीक है।": "All right." }[word] ?? "Okay."),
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
  askLoanFees: () => line("क्या इस लोन के लिए कोई फ़ीस या extra चार्ज कटा था?", "Was any fee or extra charge cut for this loan?"),
  askOfferFees: () => line("क्या इस लोन के लिए कोई फ़ीस या extra चार्ज लगेगा?", "Will this loan have any fee or extra charge?"),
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
  /** Phase 4.1 A2.1: ask first, then one question per turn. */
  /** Phase 5.3 (I-6): the old-loan path asks one question, so it promises one. */
  askPermission: (one = false) =>
    one
      ? line("एक छोटा सवाल पूछ सकती हूँ?", "May I ask one short question?")
      : line(
          "सही सलाह के लिए क्या मैं आपसे चार-पाँच छोटे सवाल पूछ सकती हूँ? किसी का जवाब नहीं देना हो तो 'छोड़िए' बोल दीजिए।",
          "For the right advice, may I ask you four or five short questions? Say 'skip' for any you'd rather not answer.",
        ),
  /** Phase 5.3 (I-6): land or a house, honestly and with no rate. */
  propertyHonest: () =>
    line(
      "ज़मीन या मकान के कागज़ पर भी bank से loan मिल सकता है, पर उसमें कागज़ी काम और समय ज़्यादा लगता है। अपने bank से पूछिए।",
      "A bank can also lend against land or house papers, but it takes more paperwork and time. Ask your bank.",
    ),
  thanksYes: () => line("जी, धन्यवाद।", "Thank you."),
  laterMoreExact: () => line("जब चाहें, सवालों के बाद मैं और सटीक बता सकती हूँ।", "Whenever you like, I can be more exact after a few questions."),
  askPeriod: (what: string) => line(`${what} रोज़ का है, या महीने का?`, "Is that per day, or per month?"),
  meanYesNo: () => line("मतलब हाँ, या नहीं?", "So is that a yes, or a no?"),
  whichAssets: (two: boolean) =>
    two
      ? line("कौन से दो, सोना, FD, या ज़मीन-मकान?", "Which two: gold, an FD, or land or a house?")
      : line("कौन सा, सोना, FD, या ज़मीन-मकान?", "Which one: gold, an FD, or land or a house?"),
  canSkip: () => line("आप 'छोड़िए' बोलकर आगे बढ़ सकते हैं, या नीचे से चुन लीजिए।", "You can say 'skip', or pick an answer below."),
  // Small talk (A2.3). Each is followed by the question that was pending.
  fineThanks: () => line("मैं ठीक हूँ, धन्यवाद!", "I'm fine, thank you!"),
  fineThanksHelp: () =>
    line("मैं ठीक हूँ, धन्यवाद! आप बताइए, कैसे हैं? और आज मैं आपकी किस प्रकार सहायता कर सकती हूँ?", "I'm fine, thank you! How are you? And how can I help you today?"),
  greetBack: () => line("नमस्ते जी!", "Hello!"),
  welcome: () => line("जी, आपका स्वागत है।", "You're welcome."),
  aboutMe: () =>
    line(
      "मैं साक्षी हूँ, अपना क्रेडिट की AI लोन एक्सपर्ट। मैं loan का असली खर्च समझाती हूँ, और सबसे सस्ता सही रास्ता बताती हूँ।",
      "I'm Sakshi, Apna Credit's AI loan expert. I explain what a loan really costs and the cheapest right way to borrow.",
    ),
  listening: () => line("जी, मैं सुन रही हूँ।", "Yes, I'm listening."),
  slower: () => line("जी, अब थोड़ा धीरे बोलती हूँ।", "Sure, I'll speak a little slower."),
  waiting: () => line("जी, आराम से। जब तैयार हों, बोलिए।", "Sure, take your time. Speak when you're ready."),
  calm: () => line("मैं आपकी मदद के लिए हूँ। चलिए, आपके सवाल पर लौटते हैं।", "I'm here to help. Let's get back to your question."),
  offTopic: () => line("मैं loan और पैसों से जुड़ी बातों में मदद करती हूँ।", "I help with loans and money matters."),
  shortDoor: () => SHORT_ASK.door(),
  talkLoan: () => line("बताइए, किसी loan के बारे में बात करें?", "Shall we talk about a loan?"),
  // Product questions (A2.4)
  backToIt: () => line("अब आपके लिए हिसाब लगाते हैं।", "Now let's work it out for you."),
  offerCalc: () => line("आपके लिए इसका हिसाब लगाऊँ?", "Shall I work it out for you?"),
  offerCheck: () => line("आपके लिए सही loan देखें?", "Shall we find the right loan for you?"),
  notInData: () =>
    line("इसकी पक्की जानकारी अभी मेरे पास नहीं है, बैंक या सरकारी पोर्टल पर पूछ लीजिए।", "I don't have confirmed details on this; please ask a bank or the government portal."),
  nextTimeSaving: (hi: string, en: string, amount: number) =>
    line(`अगली बार ये पैसा ${hi} से लें, तो इसी रकम पर लगभग ${rupees(amount)} कम ब्याज लगेगा।`, `Next time, borrow this from ${en} and you'd pay about ${rupees(amount)} less interest.`),
  // Before the profile block (Phase 4 A5).
  preamble: () =>
    line(
      "सही सलाह के लिए चार-पाँच छोटे सवाल पूछूँगी। किसी का जवाब नहीं देना हो तो 'छोड़िए' बोल दीजिए।",
      "For the right advice I'll ask four or five short questions. Say 'skip' for any you'd rather not answer.",
    ),
  /** Phase 5.3 (X5): "माल का खर्च निकालकर" only for a business. */
  askProfile: (business = true) =>
    business
      ? line(
          "कमाई कितनी है, माल का खर्च निकालकर, और घर का खर्च कितना? रोज़ का या महीने का, जो याद हो।",
          "What do you earn after stock costs, and what does your household spend? Per day or per month, whichever you know.",
        )
      : line("कमाई कितनी है, और घर का खर्च कितना? रोज़ का या महीने का, जो याद हो।", "What do you earn, and what does your household spend? Per day or per month, whichever you know."),
  askEarnings: (business = true) =>
    business
      ? line("कमाई कितनी है, माल का खर्च निकालकर? रोज़ की या महीने की।", "How much do you earn after stock costs? Per day or per month.")
      : line("कमाई कितनी है? रोज़ की या महीने की।", "How much do you earn? Per day or per month."),
  /** Phase 5.3 (X4): "नौकरी करता हूँ" at the earnings question. */
  askSalary: () => line("कितनी तनख्वाह है, महीने की?", "How much is your salary, per month?"),
  askHousehold: () => line("घर का खर्च कितना है? रोज़ का या महीने का।", "How much does your household spend? Per day or per month."),
  askAssets: () =>
    line(
      "अगर आपके पास सोना, FD या ज़मीन-मकान है, तो उसे गिरवी रखकर bank से बहुत सस्ते ब्याज पर loan मिल सकता है। क्या आपके पास इनमें से कुछ है?",
      "If you have gold, an FD or land or a house, a bank can lend against it at a much lower interest. Do you have any of these?",
    ),
  /** "ये क्यों पूछ रही हो?": one line on why, then the same question again (Phase 4.2 C4). */
  why: (topic: WhyTopic) => line(...WHY_LINES[topic]),
  askAssetValue: (kind: "fd" | "gold") =>
    kind === "fd" ? line("FD लगभग कितने की होगी?", "Roughly how much is the FD?") : line("सोना लगभग कितने का होगा?", "Roughly what is the gold worth?"),
  askHistory: () =>
    line("पहले कभी bank, NBFC या सरकारी योजना से loan लिया है?", "Have you ever borrowed from a bank, an NBFC or a government scheme?"),
  askOnTime: () => line("वो किस्त समय पर भर रहे हैं?", "Are you paying those instalments on time?"),
  askScore: () => line("अपना CIBIL score पता है?", "Do you know your CIBIL score?"),
  /** Phase 5.3 (X3): "हाँ" to the fees question. */
  howMuchFee: (offer: boolean) => (offer ? line("कितनी फ़ीस लगेगी?", "How much is the fee?") : line("कितनी फ़ीस कटी थी?", "How much fee was cut?")),
  /** Phase 5.3 (X3): "हाँ" to "पहले कभी loan लिया है?". */
  paidOnTime: () => line("समय पर चुकाया था?", "Did you repay on time?"),
  /** Phase 5.2 B: the balance after an old-loan result. Every number comes from the engine. */
  left: (paid: number, amount: number, count: number, f: Frequency) =>
    line(
      `${paid} ${UNIT_HI[f]} के बाद ${rupees(amount)} बाकी हैं, ${count} ${UNIT_HI[f]} और।`,
      `After ${paid} ${unitEn(f, paid)}, ${rupees(amount)} is left, ${count} more ${unitEn(f, count)}.`,
    ),
  cantLeft: (f: Frequency) =>
    line(`ये हिसाब अभी नहीं कर सकती। कितने ${UNIT_HI[f]} की किस्त दे चुके हैं, वो बताइए।`, `I can't work that out yet. Tell me how many ${unitEn(f, 2)} of instalments you've paid.`),
  whichOfTwo: (low: number, high: number, took = false) =>
    took
      ? line(`${rupees(low)} या ${rupees(high)}, कितने लिए थे?`, `${rupees(low)} or ${rupees(high)}: how much did you take?`)
      : line(`${rupees(low)} या ${rupees(high)}, कितने चाहिए?`, `${rupees(low)} or ${rupees(high)}: how much do you need?`),
  askScoreBand: () => line("लगभग कितना है? 750 से ऊपर, 650 से 750, या 650 से कम?", "Roughly how much? Above 750, 650 to 750, or below 650?"),

  // ----- confirm -----
  confirmWhat: () => line("क्या बदलना है? सही नंबर बोलिए।", "What should I change? Say the right number."),

  // ----- close -----
  howTo: () => line("बताऊँ, कैसे मिलेगा?", "Shall I tell you how to get it?"),
  openOffer: () =>
    line(
      "बताइए, मैं आपकी और क्या मदद कर सकती हूँ? नया loan, मुद्रा जैसी सरकारी योजनाएँ, या bank loan, किसी के बारे में भी पूछ सकते हैं।",
      "How else can I help? You can ask about a new loan, government schemes like Mudra, or a bank loan.",
    ),
  whatAbout: () => line("जी, किस बारे में जानना है?", "Sure, what would you like to know about?"),
  askSave: () =>
    line("ये हिसाब इसी phone पर सेव कर दूँ, ताकि बाद में देख सकें?", "Shall I save this result on this phone, so you can see it later?"),
  saved: () => line("सेव कर दिया। Home पर 'मेरे हिसाब' में मिलेगा।", "Saved. You'll find it under 'My results' on Home."),
  goodbye: () =>
    line(
      "धन्यवाद! अगली बार loan लेने से पहले एक बार पूछ लीजिएगा। अपना ख़्याल रखिए।",
      "Thank you! Do ask me before you take your next loan. Take care.",
    ),
  /** Finale F2: one rating question before goodbye. */
  askFeedback: () =>
    line(
      "जाने से पहले एक छोटा सा सवाल: इस बातचीत को 1 से 5 में कितने नंबर देंगे? 1 मतलब अच्छा नहीं लगा, 5 मतलब बहुत अच्छा लगा।",
      "Before you go: how would you rate this call from 1 to 5? 1 means not good, 5 means very good.",
    ),
  feedbackThanks: () => line("धन्यवाद! आपकी राय से साक्षी और बेहतर बनेगी।", "Thank you! Your rating helps Sakshi get better."),
  share: () => line("शेयर करने के लिए नीचे बटन है।", "The share button is below."),
  explainGeneric: () => line("पूरा हिसाब कार्ड में हिसाब देखिए पर दबाकर देखिए।", "Tap 'Hisaab dekhiye' on the card to see the full calculation."),

  // ----- clarify, repair and safety -----
  notUnderstood: () => line("माफ़ कीजिए, मैं समझ नहीं पाई।", "Sorry, I didn't catch that."),
  /** Phase 4.4: "पहले ₹1,00,000 बताया था, अब ₹2,000 सुना। कौन सा सही है?" A principal is never replaced silently. */
  conflict: (before: number, now: number) =>
    line(`पहले ${rupees(before)} बताया था, अब ${rupees(now)} सुना। कौन सा सही है?`, `You said ${rupees(before)} earlier, and now I heard ${rupees(now)}. Which is right?`),
  /** Phase 4.4: the sanity gate before any verdict. */
  goldCheck: () => line("आपने सोना कहा?", "Did you say gold?"),
  tooHighKept: (inHand: number, repay: number, extra: number) =>
    line(
      `जी, आपके नंबर से हाथ में ${rupees(Math.round(inHand))} आए और ${rupees(Math.round(repay))} चुकाने हैं, यानी ${rupees(Math.round(extra))} ऊपर से, ये बहुत महंगा है।`,
      `With your numbers you got ${rupees(Math.round(inHand))} in hand and repay ${rupees(Math.round(repay))}, so ${rupees(Math.round(extra))} extra, which is very expensive.`,
    ),
  /** Finale A3: repayments below the money received, after two tries. No maths, no loop. */
  lowGiveUp: () =>
    line(
      "इन नंबरों से हिसाब नहीं बनता, क्योंकि लौटाने की रकम मिली रकम से कम है। सही नंबर मिलें तो फिर से पूछिए।",
      "These numbers don't add up, because the repayments come to less than the money received. Ask again when you have the right numbers.",
    ),
  tooHigh: () => line("ये हिसाब बहुत ज़्यादा आ रहा है। एक बार नंबर पक्का कर लें?", "This works out very high. Shall we check the numbers once?"),
  /** Phase 4.4: a bare number at the read-back that matches a slot. */
  numberOk: (what: string, whatEn: string) => line(`जी, ${what}, सही। बाकी सब ठीक है?`, `Yes, ${whatEn}, right. Is the rest correct?`),
  /** Phase 4.4: a bare number at the read-back that matches nothing. */
  whichNumber: (n: number) => line(`${rupees(n)} किस चीज़ का, किस्त या लिए हुए पैसे?`, `What is ${rupees(n)} for, the instalment or the amount borrowed?`),
  /** Phase 4.4: "मैंने" alone; they are still starting. */
  goAhead: () => line("जी, बताइए…", "Yes, go on…"),
  /** Phase 4.3: the user stopped on "और", so they are still talking. */
  goOn: () => line("जी, और…?", "Yes, and…?"),
  /** Phase 4.3: "कोई offer नहीं है" after an earlier yes. */
  noOffer: () => line("जी, समझ गई, कोई offer नहीं है।", "Got it, there's no offer."),
  /** "मतलब?", "ऐसा नहीं कहा": the last value is dropped and asked again (Phase 4.2 C1). */
  misheard: () => line("माफ़ कीजिए, शायद मैंने गलत सुना।", "Sorry, I may have heard that wrong."),
  /** A value outside the plausible range, checked before it is stored. */
  checkHeard: (heard: number, count: boolean) =>
    count
      ? line(`${heard} किस्तें सुना, सही है?`, `I heard ${heard} instalments. Is that right?`)
      : line(`${rupees(heard)} सुना, सही है?`, `I heard ${rupees(heard)}. Is that right?`),
  /** Phase 4.2 C2: the user switched paths mid-call. */
  switchTo: (door: "naya" | "purana") =>
    door === "purana"
      ? line("जी, ठीक है, पुराने loan की बात करते हैं।", "Sure, let's talk about your old loan.")
      : line("जी, ठीक है, नए loan की बात करते हैं।", "Sure, let's talk about a new loan."),
  sensitive: () => line("कृपया ये नंबर मत बोलिए, इसकी ज़रूरत नहीं है।", "Please don't say that number; it isn't needed."),
  /** Phase 5.3 (I-3): credit card dues are not a fixed-instalment loan. No rates, no numbers. */
  cardGuard: () =>
    line(
      "क्रेडिट कार्ड का हिसाब loan से अलग होता है, इसका पक्का हिसाब अभी मैं नहीं निकालती। इतना ज़रूर ध्यान रखें: हर महीने पूरा बिल समय पर भरें, सिर्फ़ minimum भरने से बकाया पर बहुत ब्याज लगता है।",
      "A credit card works differently from a loan, and I don't work out its exact cost yet. Do keep this in mind: pay the full bill on time every month; paying only the minimum puts heavy interest on what's left.",
    ),
  /** Phase 5.3 (E2): "OTP आया है, बता दूँ?" Then the pending question again. */
  secretGuard: () => line("OTP, PIN या पासवर्ड कभी किसी को मत बताइए, मुझे भी नहीं। मुझे इनकी ज़रूरत नहीं है।", "Never tell anyone your OTP, PIN or password, not even me. I don't need them."),
  /** Phase 5.3 (C2): "गलत है" right after a result reopens the read-back. */
  reopenWhat: () => line("कोई बात नहीं, क्या बदलना है?", "No problem, what should I change?"),
  outOfScope: () => line("मैं loan और पैसों से जुड़ी बातों में मदद करती हूँ।", "I help with loans and money matters."),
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
  /** Phase 5.3 (X6): repayments below the cash received. Never offers a smaller number. */
  repairLow: () =>
    line(
      "इन नंबरों से आप जितना मिला उससे कम लौटा रहे हैं। कुल रकम, किस्त, या कितनी किस्तें, इनमें से क्या गलत है?",
      "With these numbers you'd repay less than you got. The total amount, the instalment, or the number of instalments: which one is wrong?",
    ),
  keypad: () => line("कृपया नीचे नंबर दबाकर बताइए।", "Please type the number on the keypad below."),
  negativeCost: () =>
    line(
      "इन नंबरों से आप जितना मिला उससे कम लौटा रहे हैं, ये ठीक नहीं लगता। किस्त फिर से बताइए?",
      "With these numbers you'd repay less than you received, which doesn't look right. Could you tell me the instalment again?",
    ),
  /** Used when a reply fails the digit check. Contains no numbers. */
  safeGeneric: () =>
    line("माफ़ कीजिए, ये हिसाब बोलने में दिक्कत आई। नंबर कार्ड पर देखिए।", "Sorry, something went wrong saying this. Please see the numbers on the card."),
  /** Phase 5.3 (A6): the caveat and one safe next step for a first-time personal borrower. */
  recordCaveat: () =>
    line(
      "बैंक पहले के लोन का record देखता है, इसलिए मिलना तय नहीं। जिस बैंक में तनख्वाह या पैसे आते हैं, वहीं पहले पूछिए, और महँगे app loan से बचिए।",
      "The bank looks at your past repayment record, so it isn't certain. Ask first at the bank where your salary or money comes in, and stay away from costly app loans.",
    ),
  personalNoFormal: () =>
    line(
      "घर के काम के लिए उसी बैंक से पूछिए जहाँ आपके पैसे आते हैं, और महँगे app loan से बचिए। ये सलाह है, फ़ैसला आपका।",
      "For a household need, ask the bank where your money comes in, and stay away from costly app loans. This is advice; the decision is yours.",
    ),
  goldLoss: () => line("ध्यान रहे, किस्त न भरी तो सोना नीलाम हो सकता है।", "Remember, if the loan isn't repaid, the gold can be auctioned."),
  buildHistory: () =>
    line("पहली बार है, तो छोटी रकम से शुरू करके अपना record बनाइए।", "As it's your first time, start small and build a repayment record."),
  securedFirst: () =>
    line("पिछली बार देर हुई थी, इसलिए गिरवी वाले रास्ते पहले रखे हैं।", "Because a payment was late before, I've put the secured options first."),
  unsecuredOk: () => line("आपका score अच्छा है, तो bank का बिना गारंटी loan भी पूछ सकते हैं।", "Your score is good, so you can also ask a bank for an unsecured loan."),
  propertyOption: () =>
    line("ज़मीन-मकान के बदले loan भी पूछ सकते हैं, पर उसमें घर दाँव पर लगता है।", "You could ask about a loan against property, but your home is at stake."),
  propertyNotNeeded: () => line("इतनी रकम के लिए ज़मीन-मकान गिरवी रखने की ज़रूरत नहीं।", "For this amount there's no need to mortgage land or a house."),
  pmegp: () => line("नया काम शुरू कर रहे हैं, तो PMEGP योजना के बारे में भी पूछिए।", "Since you're starting a new unit, ask about the PMEGP scheme too."),
  askedRefinance: () => line("इसे पूरा करना ही ठीक है।", "It's best to finish this one."),
  svanidhiSubsidy: (subsidyPct: number) =>
    line(
      `समय पर किस्त भरने पर सरकार हर सौ पे साल का लगभग ${rupees(subsidyPct)} ब्याज वापस देती है।`,
      `If you repay on time, the government pays back about ${rupees(subsidyPct)} per ₹100 a year of interest.`,
    ),
};

// ---------- read-backs ----------

/** The screen instruction, said only with the first read-back of a call (Phase 4 A3). */
const SCREEN_HI =
  "आपने जो बताया, उसके हिसाब से यही जानकारी screen पर लिखी है। एक बार देख लीजिए। सही है तो 'हाँ, सही है' दबाइए या बोल दीजिए, कुछ बदलना हो तो 'बदलो' बोलिए।";
const SCREEN_EN = "What you told me is written on the screen. Please check it. If it's right, press or say 'Yes, correct'; to change anything, say 'badlo'.";

const confirmTail = (hi: string, en: string, first: boolean) =>
  first ? line(`${hi}। ${SCREEN_HI}`, `${en}. ${SCREEN_EN}`) : line(`${hi}। सही है?`, `${en}. Correct?`);

export function confirmDoor2(loan: Slots["loan"], speaksAs: G, first = false): Line {
  const f = loan.frequency!;
  const [fromHi, fromEn] = loan.lenderName ? [`${loan.lenderName} से `, ` from ${romanName(loan.lenderName)}`] : ["", ""];
  const feeHi = loan.feesUnknown ? "फ़ीस पता नहीं" : loan.fees ? `${rupees(loan.fees)} फ़ीस` : "कोई फ़ीस नहीं";
  const feeEn = loan.feesUnknown ? "fee not known" : loan.fees ? `${rupees(loan.fees)} fee` : "no fee";
  // Phase 5.3 (I-1): nothing paid yet is said in words, never "0 महीने".
  const paidHi = loan.paid === 0 ? ", और अभी कोई किस्त नहीं दी" : loan.paid !== undefined ? `, और ${loan.paid} ${UNIT_HI[f]} दे ${g(speaksAs, "चुके", "चुकी")} हैं` : "";
  const paidEn = loan.paid === 0 ? ", nothing paid yet" : loan.paid !== undefined ? `, ${loan.paid} ${unitEn(f, loan.paid)} already paid` : "";
  return confirmTail(
    `तो आपने ${fromHi}${rupees(loan.principal!)} लिए, ${FREQ_HI[f]} ${rupees(loan.instalment!)}, ${loan.count} ${UNIT_HI[f]} के लिए, ${feeHi}${paidHi}`,
    `So you borrowed ${rupees(loan.principal!)}${fromEn}, ${rupees(loan.instalment!)} ${FREQ_EN[f]} for ${loan.count} ${unitEn(f, loan.count!)}, ${feeEn}${paidEn}`,
    first,
  );
}

function existingHi(e: ExistingLoan): string {
  const amt = e.frequency === "daily" ? `${rupees(e.instalment)} रोज़` : `${rupees(e.instalment)} ${FREQ_HI[e.frequency]}`;
  return `${e.lenderName ?? "पुराने लोन"} के ${amt}`;
}
function existingEn(e: ExistingLoan): string {
  return `${rupees(e.instalment)} ${FREQ_EN[e.frequency]} to ${e.lenderName ? romanName(e.lenderName) : "your other loan"}`;
}

export function confirmDoor1(slots: Slots, amount: number, first = false): Line {
  const o = slots.offer;
  let hi: string;
  let en: string;
  if (o.principal !== undefined && o.instalment !== undefined && o.frequency && o.count !== undefined) {
    const [fromHi, fromEn] = lenderFrom(o);
    const f = o.frequency;
    const tail = `फिर ${o.count} ${UNIT_HI[f]} तक ${FREQ_HI[f]} ${rupees(o.instalment)}`;
    const tailEn = `then ${rupees(o.instalment)} ${FREQ_EN[f]} for ${o.count} ${unitEn(f, o.count)}`;
    if (o.fees) {
      hi = `तो ${fromHi}${rupees(o.principal)} का ऑफ़र, ${rupees(o.fees)} फ़ीस कटकर हाथ में ${rupees(o.principal - o.fees)}, ${tail}`;
      en = `So an offer of ${rupees(o.principal)}${fromEn}, ${rupees(o.principal - o.fees)} in hand after the ${rupees(o.fees)} fee, ${tailEn}`;
    } else {
      const feeHi = o.feesUnknown ? "फ़ीस पता नहीं" : "कोई फ़ीस नहीं";
      const feeEn = o.feesUnknown ? "fee not known" : "no fee";
      hi = `तो ${fromHi}${rupees(o.principal)} का ऑफ़र, ${feeHi}, ${tail}`;
      en = `So an offer of ${rupees(o.principal)}${fromEn}, ${feeEn}, ${tailEn}`;
    }
  } else {
    const business = slots.need.purpose !== "personal";
    hi = `तो आपको ${business ? "काम" : "घर के काम"} के लिए ${rupees(amount)} चाहिए`;
    en = `So you need ${rupees(amount)} for ${business ? "your business" : "a household need"}`;
  }
  const p = slots.profile;
  const money: string[] = [];
  const moneyEn: string[] = [];
  // Phase 5.3 (X4): figures said per month are read back per month.
  if (p.monthlyEarnings !== undefined) {
    money.push(`${p.salaried ? "महीने की तनख्वाह" : "महीने की कमाई"} ${rupees(p.monthlyEarnings)}`);
    moneyEn.push(`${p.salaried ? "salary" : "earnings"} ${rupees(p.monthlyEarnings)} a month`);
  } else if (p.dailyEarnings !== undefined) {
    money.push(`रोज़ की कमाई ${rupees(p.dailyEarnings)}`);
    moneyEn.push(`earnings ${rupees(p.dailyEarnings)} a day`);
  }
  if (p.monthlyHouseholdSpend !== undefined) {
    money.push(`घर का महीने का खर्च ${rupees(p.monthlyHouseholdSpend)}`);
    moneyEn.push(`household ${rupees(p.monthlyHouseholdSpend)} a month`);
  } else if (p.dailyHouseholdSpend !== undefined) {
    money.push(`घर का रोज़ खर्च ${rupees(p.dailyHouseholdSpend)}`);
    moneyEn.push(`household ${rupees(p.dailyHouseholdSpend)} a day`);
  }
  for (const e of slots.existing) {
    money.push(`${existingHi(e)}`);
    moneyEn.push(existingEn(e));
  }
  const a = slots.assets;
  if (a?.fdValue) {
    money.push(`FD लगभग ${rupees(a.fdValue)}`);
    moneyEn.push(`FD about ${rupees(a.fdValue)}`);
  }
  if (a?.goldValue) {
    money.push(`सोना लगभग ${rupees(a.goldValue)}`);
    moneyEn.push(`gold about ${rupees(a.goldValue)}`);
  }
  if (money.length) {
    hi += `। ${listHi(money)}`;
    en += `. ${listEn(moneyEn)}`;
  }
  return confirmTail(hi, en, first);
}

// ---------- results ----------

/** Finale A6: the result's first sentence. Short and in the voice cache, so first audio comes fast. */
export const RESULT_OPENER = "जी, हिसाब तैयार है।";

/** Demo line 11: what the loan really costs. */
export function door2Cost(r: Door2Result, speaksAs: G, userName?: string): Line {
  const c = r.cost;
  const f = c.frequency;
  const flat = c.flatPer100Term;
  const flatRound = Math.round(flat);
  // Phase 4.5: the flat figure is over the whole loan, never a year. Say its period, as a percentage.
  const flatHi = toHindiWords(flatRound);
  const whoHi = userName ? `${userName} जी, आप` : "आप";
  const whoEn = userName ? `${romanName(userName)} ji, you'll` : "You'll";
  const rate = rupees(wholeRate(c.nominalAnnualPct));
  const bank = rupees(roundDerivedTotal(r.benchmark.benchmarkInterest));
  // Finale A6: a short cached first sentence, so her voice starts at once after "हाँ".
  return line(
    `${RESULT_OPENER} ${whoHi} ${c.count} ${UNIT_HI[f]} में ${rupees(c.totalRepay)} ${g(speaksAs, "लौटाएँगे", "लौटाएँगी")}, यानी ${rupees(roundDerivedTotal(c.totalInterest))} ब्याज। सुनने में ये ${c.count} ${UNIT_HI[f]} में लगभग ${flatHi} प्रतिशत लगता है, पर साल के हिसाब से ये हर सौ रुपये पे लगभग ${rate} है, क्योंकि आप हर किस्त में पैसा लौटाते जाते हैं, पर ब्याज पूरी रकम का दे रहे हैं। बैंक के सैंपल रेट पर यही लोन लगभग ${bank} ब्याज का होता।`,
    `Your numbers are ready. ${whoEn} repay ${rupees(c.totalRepay)} in ${c.count} ${unitEn(f, c.count)}: ${rupees(roundDerivedTotal(c.totalInterest))} interest. It sounds like ${flatRound}% over ${c.count} ${unitEn(f, c.count)}, but per year it's about ${rate} on every ₹100, because you keep repaying while paying interest on the full amount. At a sample bank rate, the same loan would cost about ${bank}.`,
  );
}

/** Overpay and what is left. The cheaper switch and the closing offer come after it. */
export function door2Coach(r: Door2Result, speaksAs: G, vendor: boolean): Line {
  const first = r.benchmark.isFair
    ? line("आपका लोन ठीक-ठाक है।", "Your loan is fair.")
    : line(
        `आप लगभग ${rupees(roundDerivedTotal(r.benchmark.overpay))} ज़्यादा दे ${g(speaksAs, "रहे", "रही")} हैं।`,
        `You're paying about ${rupees(roundDerivedTotal(r.benchmark.overpay))} extra.`,
      );
  const b = r.balance;
  const left =
    b && b.remainingCount > 0
      ? line(
          `इस लोन के ${b.remainingCount} ${UNIT_HI[b.frequency]} और ${rupees(b.remainingAmount)} बाकी हैं।`,
          `${b.remainingCount} ${unitEn(b.frequency, b.remainingCount)} and ${rupees(b.remainingAmount)} are left.`,
        )
      : undefined;
  if (r.coaching === "refinance") return left ? join(first, left) : first;
  const next = line(
    `अगली बार ${vendor ? "बैंक से पीएम स्वनिधि लोन पूछिए" : "माल के लिए बैंक का मुद्रा लोन पूछिए"}।`,
    `Next time ask a bank about ${vendor ? "a PM SVANidhi loan" : "a Mudra loan for stock"}.`,
  );
  return left ? join(first, left, next) : join(first, next);
}

/** The cheapest switch for the loan that is still running, and what it saves (Phase 4 A5). */
export function door2Refinance(r: Door2Result): Line {
  const x = r.refinance;
  if (!x || x.saving < 1) return line("अभी इसे बदलने से बचत नहीं होगी, इसे पूरा कीजिए।", "Switching won't save money now; finish this loan.");
  const who = r.lenderName ?? "लेंडर";
  const whoEn = r.lenderName ? romanName(r.lenderName) : "your lender";
  const thing: Record<string, [string, string]> = {
    fd_loan_bank: ["FD पर लोन", "a loan against your FD"],
    gold_loan_bank: ["बैंक का गोल्ड लोन", "a bank gold loan"],
    mudra_shishu: ["बैंक का मुद्रा शिशु लोन", "a Mudra Shishu loan"],
    mudra_kishore: ["बैंक का मुद्रा किशोर लोन", "a Mudra Kishore loan"],
  };
  const [hi, en] = thing[x.optionId] ?? [x.name_hi, x.name_en];
  return line(
    `सबसे सस्ता रास्ता ${hi} है। अगर ${who} बाकी असल ${rupees(roundDerivedTotal(x.payoff))} लेकर लोन बंद करें, तो लगभग ${rupees(roundDerivedTotal(x.saving))} बचेंगे।`,
    `The cheapest switch is ${en}. If ${whoEn} closes the loan for the ${rupees(roundDerivedTotal(x.payoff))} still owed, you'd save about ${rupees(roundDerivedTotal(x.saving))}.`,
  );
}

/** Demo line 18: the offer's real cost and the affordability verdict. */
/** Phase 5.3 (A7): above this multiple of the bank sample rate the verdict says "महँगा" first. */
export const COSTLY_MULTIPLE = 2;
export const ADVICE = () => line("ये सलाह है, फ़ैसला आपका।", "This is advice; the decision is yours.");

/** `verdict` false: the advice line comes later, after the cheaper option. */
export function door1Offer(d: Door1Result, verdict = true): Line {
  const row = d.offerRow!;
  const rate = rupees(wholeRate(row.cost.nominalAnnualPct));
  const bank = rupees(DEFAULT_SAMPLE_RATE_PCT);
  const costly = row.cost.nominalAnnualPct > COSTLY_MULTIPLE * DEFAULT_SAMPLE_RATE_PCT;
  const s1 = costly
    ? line(`ये लोन महँगा है: हर ₹100 पे साल का लगभग ${rate}, बैंक के सैंपल रेट पर लगभग ${bank}।`, `This loan is costly: about ${rate} on every ₹100 a year, against about ${bank} at a bank's sample rate.`)
    : row.terms.fees
      ? line(`फ़ीस मिलाकर ये लोन हर सौ रुपये पे साल का लगभग ${rate} का है।`, `Counting the fee, this loan costs about ${rate} on every ₹100 a year.`)
      : line(`ये लोन हर सौ रुपये पे साल का लगभग ${rate} का है।`, `This loan costs about ${rate} on every ₹100 a year.`);
  const tail = verdict ? [ADVICE()] : [];
  const a = row.afford;
  if (!a) return join(s1, ...tail);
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
  return join(s1, s2, ...tail);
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
  const saveHi = saving && saving.saving > 0 ? ` और इन्हीं ${saving.months} महीनों में भी लगभग ${rupees(roundDerivedTotal(saving.saving))} बचेंगे।` : "";
  const saveEn = saving && saving.saving > 0 ? ` Even over the same ${saving.months} months you'd save about ${rupees(roundDerivedTotal(saving.saving))}.` : "";
  const v = top.afford?.verdict;
  const vHi = v ? `, ${AFFORD_HI[v]}` : "";
  const vEn = v ? `, ${AFFORD_EN[v]}` : "";
  const s2 = line(
    `${top.months} महीने रखें तो नई किस्त लगभग ${daily} रोज़ होगी${vHi}।${saveHi}`,
    `Over ${top.months} months the new instalment is about ${daily} a day${vEn}.${saveEn}`,
  );
  return ask ? join(s1, s2, T.howTo()) : join(s1, s2);
}

/** Finale F3: right after the cheapest-option line. An estimate; the bank decides. */
export function easeLine(easy: RankedOption, label: EaseLabel, cheapest: RankedOption): Line {
  if (easy.id === cheapest.id) return line("यही सबसे सस्ता भी है और मंज़ूरी में भी सबसे आसान।", "This is also the easiest one to get approved.");
  const [nameHi, nameEn] = bankName(easy);
  return line(
    `मंज़ूरी के हिसाब से आपके लिए सबसे आसान: ${nameHi}, क्योंकि ${label.reason_hi}। यह अनुमान है, बैंक तय करेगा।`,
    `Easiest to get approved for you: ${nameEn}, because ${label.reason_en}. This is an estimate; the bank decides.`,
  );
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

/** The numbers in an opening sentence ("पप्पू भाई से ₹20,000, रोज़ ₹220"). */
export function heardParts(door: "naya" | "purana", slots: Slots): [string[], string[]] {
  const hi: string[] = [];
  const en: string[] = [];
  if (door === "purana") {
    const l = slots.loan;
    if (l.principal !== undefined) {
      hi.push(`${l.lenderName ? `${l.lenderName} से ` : ""}${rupees(l.principal)}`);
      en.push(`${rupees(l.principal)}${l.lenderName ? ` from ${romanName(l.lenderName)}` : ""}`);
    }
    if (l.instalment !== undefined && l.frequency) {
      hi.push(`${FREQ_HI[l.frequency]} ${rupees(l.instalment)}`);
      en.push(`${rupees(l.instalment)} ${FREQ_EN[l.frequency]}`);
    }
  } else {
    const o = slots.offer;
    if (o.principal !== undefined) {
      const [fromHi, fromEn] = lenderFrom(o);
      hi.push(`${fromHi}${rupees(o.principal)} का ऑफ़र`);
      en.push(`an offer of ${rupees(o.principal)}${fromEn}`);
    } else if (slots.need.amount !== undefined) {
      hi.push(`${rupees(slots.need.amount)} की ज़रूरत`);
      en.push(`you need ${rupees(slots.need.amount)}`);
    }
  }
  return [hi, en];
}

/** Phase 5.2 A3: pending questions in their short form, said after an off-script answer. */
export const SHORT_ASK = {
  door: () => line("तो, नया loan चाहिए या पुराना loan चल रहा है?", "So, do you need a new loan, or is an old one running?"),
  principal: () => line("तो, loan कितने का लिया था?", "So, how much was the loan?"),
  instalment: () => line("तो, किस्त कितनी है?", "So, how much is the instalment?"),
  frequency: () => line("तो, किस्त रोज़ की है, हफ़्ते की या महीने की?", "So, is the instalment daily, weekly or monthly?"),
  count: () => line("तो, कुल कितनी किस्तें हैं?", "So, how many instalments in all?"),
  fees: () => line("तो, कोई फ़ीस कटी थी?", "So, was any fee deducted?"),
  amountPurpose: () => line("तो, कितने पैसे चाहिए, और किस काम के लिए?", "So, how much do you need, and for what?"),
  amount: () => line("तो, कितने पैसे चाहिए?", "So, how much do you need?"),
  purpose: () => line("तो, पैसे किस काम के लिए चाहिए?", "So, what do you need the money for?"),
  offerHas: () => line("तो, किसी ने loan का offer दिया है?", "So, has anyone offered you a loan?"),
  assets: () => line("तो, आपके पास सोना, FD या ज़मीन है?", "So, do you have gold, an FD or land?"),
  confirm: () => line("तो, कार्ड पर लिखा सही है?", "So, is what's on the card right?"),
};
