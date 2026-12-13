// Slot extraction: numbers bind to slots only through nearby cue words (brief 5.4 "Context").
// Pure rules. The optional LLM helper (Phase 3) only fills what these rules leave empty.

import type { Frequency } from "../finance/types";
import { findNumbers, type NumberSpan } from "./numbers";
import { hasPhrase, lexicon, normWord, tokenize, type Token } from "./normalise";
import { detectSensitive, type SensitiveKind } from "./sensitive";
import { isNo } from "./intents";

export type LenderType = "moneylender" | "mfi" | "nbfc" | "bank" | "app" | "card" | "unknown";
export type Purpose = "business" | "personal";
export type BusinessType = "shop" | "street_vendor" | "other";
export type Door = "naya" | "purana";

export interface LoanSlots {
  principal?: number;
  instalment?: number;
  frequency?: Frequency;
  count?: number;
  /** 0 means "known to be zero". Undefined means not said yet. */
  fees?: number;
  paid?: number;
  remaining?: number;
  /** "haath mein 9000 mile": the cash actually received. Fees = principal - inHand. */
  inHand?: number;
  lenderType?: LenderType;
  lenderName?: string;
  /** "X rupaye saikda": X per ₹100, with the period if said. */
  quotedRate?: { per100: number; period?: "month" | "year" };
}

export interface ProfileSlots {
  businessType?: BusinessType;
  dailyEarnings?: number;
  dailyHouseholdSpend?: number;
  /** Phase 5.3 (X4): the figures as said per month, so the read-back says them per month. */
  monthlyEarnings?: number;
  monthlyHouseholdSpend?: number;
  /** Phase 5.3 (X4): "नौकरी करता हूँ", "salary है". */
  salaried?: boolean;
}

export interface NeedSlots {
  amount?: number;
  purpose?: Purpose;
}

export type SlotKey =
  | "loan.principal"
  | "loan.instalment"
  | "loan.frequency"
  | "loan.count"
  | "loan.fees"
  | "offer.principal"
  | "offer.fees"
  | "offer.instalment"
  | "offer.count"
  | "need.amount"
  | "profile.dailyEarnings"
  | "profile.dailyHouseholdSpend"
  | "profile.earningsAndHousehold"
  | "urgencyDays";

export interface Extraction {
  /** The text with sensitive numbers removed. Use this for captions and history. */
  text: string;
  sensitive: SensitiveKind[];
  door?: Door;
  /** Whether loan terms in this sentence describe an existing loan or a new offer. */
  context: "loan" | "offer";
  loan: LoanSlots;
  offer: LoanSlots;
  need: NeedSlots;
  profile: ProfileSlots;
  urgencyDays?: number;
  hasGold?: boolean;
  speaksAs?: "m" | "f";
  /** Numbers that no cue claimed. */
  unbound: number[];
}

// ---------- lexicons (all normalised) ----------

const FREQ_WORD: [Set<string>, Frequency][] = [
  [lexicon("roz", "roj", "rojana", "rozana", "daily", "रोज", "रोज़", "रोजाना", "रोज़ाना", "प्रतिदिन"), "daily"],
  [lexicon("weekly", "saptahik", "साप्ताहिक"), "weekly"],
  [lexicon("monthly", "emi", "masik", "मासिक", "ईएमआई"), "monthly"],
];
const UNIT_WORD: [Set<string>, Frequency][] = [
  [lexicon("din", "dino", "dinon", "days", "day", "दिन", "दिनों"), "daily"],
  [lexicon("hafta", "hafte", "hafton", "hapte", "week", "weeks", "हफ्ता", "हफ्ते", "हफ़्ते", "हफ्तों", "सप्ताह"), "weekly"],
  [lexicon("mahina", "mahine", "mahino", "mahinon", "month", "months", "महीना", "महीने", "महीनों"), "monthly"],
];
const KIST = lexicon("kist", "kisht", "kiste", "kishte", "installment", "instalment", "किस्त", "किस्तें", "क़िस्त");
// Finale (English replies): "220 a day", "6,000 a month" read like "per day".
const HAR = lexicon("har", "per", "prati", "a", "every", "हर", "प्रति");
const MAX_COUNT: Record<Frequency, number> = { daily: 1000, weekly: 200, monthly: 120 };

const PAID_AFTER = lexicon("chuka", "chuki", "chuke", "chuka", "diye", "bhare", "paid", "चुका", "चुकी", "चुके", "दिए", "भरे", "भर");
/** Phase 5.3 (I-1): a plan, not a past payment: "10 महीने में चुका दूँगा", "में चुकाना है", "में खत्म होगा". */
const FUTURE_AFTER = lexicon(
  "dunga", "dungi", "dunge", "denge", "chukana", "chukane", "chukaunga", "chukaungi", "bharunga", "bharungi", "hoga", "hogi", "khatam", "khatm",
  "दूँगा", "दूंगा", "दूँगी", "दूंगी", "देंगे", "चुकाना", "चुकाने", "चुकाऊँगा", "चुकाऊंगा", "चुकाऊँगी", "भरूँगा", "भरूंगा", "भरूँगी", "होगा", "होगी", "खत्म", "ख़त्म",
);
const REMAINING_AFTER = lexicon("baki", "baaki", "bache", "bacha", "बाकी", "बाक़ी", "बचे", "बचा");
const PAY_VERB = lexicon("deta", "deti", "dete", "dena", "dene", "bharta", "bharti", "bharna", "chukata", "देता", "देती", "देते", "देना", "देने", "भरता", "भरती", "भरना");

const PRINCIPAL_AFTER = lexicon("liye", "lie", "liya", "lia", "liyе", "udhar", "udhaar", "karj", "karja", "karza", "लिए", "लिये", "लिया", "उधार", "कर्ज", "कर्जा", "कर्ज़");
const LOAN_WORD = lexicon("loan", "lon", "karj", "karja", "लोन", "कर्ज", "कर्जा", "ऋण");
const OFFER_AFTER = lexicon("de", "raha", "rahi", "rahe", "mil", "offer", "dene", "दे", "रहा", "रही", "रहे", "मिल", "ऑफर", "देने");
const OFFER_BEFORE = lexicon("app", "offer", "ऐप", "एप", "एप्प", "ऑफर", "ऑफ़र");
/** Phase 5.3 (B5): English verbs before the amount: "I took fifty thousand", "need one lakh". */
const TOOK_BEFORE = lexicon("took", "borrowed", "taken", "borrow", "got");
const NEED_BEFORE = lexicon("need", "needs", "want", "wants", "require", "chahiye", "चाहिए");
const NEED_AFTER = lexicon("chahiye", "chahie", "chaiye", "chahiyе", "jarurat", "jarurt", "चाहिए", "चाहिये", "जरूरत", "ज़रूरत");
const FEE_WORD = lexicon("fee", "fees", "fis", "charge", "charj", "chaarj", "processing", "kat", "kata", "kati", "kate", "katega", "kategi", "katenge", "फीस", "फ़ीस", "चार्ज", "कटेगी", "कटेगा", "कटेंगे", "कटा", "कटी", "काटा", "काटे", "कट");
const RATE_AFTER = lexicon("saikda", "saikra", "sekda", "sekra", "saikada", "taka", "pratishat", "percent", "सैकड़ा", "सैकडा", "टका", "प्रतिशत", "परसेंट");
const MONTH_WORD = lexicon("mahina", "mahine", "monthly", "महीना", "महीने");
const YEAR_WORD = lexicon("saal", "sal", "salana", "yearly", "annual", "साल", "सालाना", "year", "years", "वर्ष", "baras", "बरस");
/**
 * Phase 5.2 F1: relatives people borrow from. Listed so a word glued by speech-to-text splits
 * ("थाजीजा" -> "था जीजा"); a relative is never read as a lender's name on its own.
 */
export const RELATIVE_WORD = lexicon("चाचा", "चाची", "मामा", "मामी", "जीजा", "मौसी", "मौसा", "भाभी", "भैया", "दीदी", "बहन", "ताऊ", "फूफा", "बुआ", "नाना", "दादा", "chacha", "mama", "jija", "mausi", "bhabhi", "bhaiya", "didi");
const SALANA = lexicon("salana", "yearly", "annual", "सालाना");
const PER_YEAR: Record<Frequency, number> = { daily: 365, weekly: 52, monthly: 12 };
const EARN_WORD = lexicon("kamai", "kamaai", "kamata", "kamati", "kamate", "income", "amdani", "aamdani", "munafa", "कमाई", "कमाता", "कमाती", "कमाते", "आमदनी", "मुनाफा");
const HOUSE_WORD = lexicon("kharch", "kharcha", "kharche", "kharach", "kharchaa", "खर्च", "खर्चा", "खर्चे");
const HAND_WORD = lexicon("hath", "haath", "हाथ");
const RECEIVED_AFTER = lexicon("mile", "mila", "mili", "aaye", "aye", "aya", "मिले", "मिला", "मिली", "आए", "आये", "आया");
const NO_WORD = lexicon("nahi", "nahin", "nai", "nhi", "na", "no", "नहीं", "नही", "ना", "koi");

const LENDER: [Set<string>, LenderType][] = [
  [lexicon("app", "ऐप", "एप", "एप्प", "application"), "app"],
  [lexicon("bank", "बैंक"), "bank"],
  [lexicon("finance", "nbfc", "फाइनेंस", "फ़ाइनेंस", "फाइनेन्स"), "nbfc"],
  [lexicon("samuh", "group", "mfi", "microfinance", "समूह", "ग्रुप"), "mfi"],
  [lexicon("card", "कार्ड"), "card"],
  [lexicon("bhai", "bhaiya", "bhaiyya", "sahukar", "seth", "sethji", "mahajan", "byajvala", "भाई", "भैया", "साहूकार", "सेठ", "महाजन"), "moneylender"],
];
/** Sakshi's own name (Sarvam sometimes hears "सैकड़ा जी") and yes words are never a lender (Phase 4.4). */
const NOT_LENDER = lexicon(
  "sakshi", "saakshi", "साक्षी", "सैकड़ा", "सैकडा", "saikda", "haan", "han", "ha", "हाँ", "हां", "हा", "जी", "ji", "aap", "आप", "बोलिए",
  // Phase 4.5: verbs, fillers and courtesy words are never a name ("100 होगा जी मेरे पास").
  "hoga", "hogi", "hai", "tha", "thi", "the", "theek", "thik", "bilkul", "sahi", "accha", "achha", "dhanyavad", "dhanyawad", "shukriya", "namaste", "namaskar", "bas", "nahi", "are", "arre",
  "होगा", "होगी", "है", "था", "थी", "थे", "ठीक", "बिल्कुल", "सही", "अच्छा", "धन्यवाद", "शुक्रिया", "नमस्ते", "नमस्कार", "बस", "नहीं", "अरे", "हूँ", "हूं", "हैं",
);
/** "Cred platform से", "KreditBee app से": the name is the word before these. */
const NAME_CARRIER = lexicon("platform", "app", "application", "company", "vale", "valon", "wale", "walon", "ऐप", "एप", "एप्प", "कंपनी", "वाले", "वालों", "प्लेटफॉर्म", "प्लेटफार्म");
/** Words before "से" that are not a lender name: "मेरे से", "platform से". */
const NOT_SE_NAME = lexicon(
  "mere", "mujh", "un", "in", "unhone", "inhone", "aap", "hum", "kis", "jis", "platform", "app", "pehle", "baad", "kab", "tab", "abhi", "ghar", "dukan",
  "मेरे", "मुझ", "उन", "इन", "उन्होंने", "इन्होंने", "आप", "हम", "किस", "जिस", "पहले", "बाद", "कब", "तब", "अभी", "घर", "दुकान", "दिन", "महीने", "हफ्ते", "साल", "ऐप",
);
const SE = lexicon("se", "से");
const HONORIFIC = lexicon("bhai", "bhaiya", "bhaiyya", "seth", "sethji", "ji", "chacha", "भाई", "भैया", "सेठ", "जी", "चाचा");

const BUSINESS_WORD = lexicon(
  "mal", "maal", "stock", "dukan", "dukaan", "shop", "saman", "samaan", "dhandha", "dhanda", "dhande", "machine", "mashin", "thela", "thele", "rehri", "rehdi", "business", "bijnes", "karobar", "vyapar", "kirana",
  "माल", "स्टॉक", "स्टाक", "दुकान", "सामान", "धंधा", "धंधे", "मशीन", "ठेला", "ठेले", "रेहड़ी", "कारोबार", "बिजनेस", "व्यापार", "किराना",
);
const PERSONAL_WORD = lexicon(
  "shadi", "shaadi", "vivah", "byah", "ilaj", "ilaaj", "davai", "hospital", "aspatal", "padhai", "school", "college", "personal",
  "wedding", "marriage", "medical", "treatment", "education",
  "शादी", "विवाह", "ब्याह", "इलाज", "दवाई", "अस्पताल", "पढ़ाई", "स्कूल", "कॉलेज",
  // Phase 5.2 F3: speech-to-text hears "बच्चों की फ़ीस" as "बच्चों की फ़र्ज़"; a child's need is personal.
  // A business word still wins ("बच्चों के कपड़ों की दुकान").
  "बच्चों", "बच्चे", "बच्चा", "बच्ची", "bachche", "bachchon", "bacchon", "bachon",
);
const SCHOOL_FEE = lexicon("fees", "fis", "फीस");
const SHOP_WORD = lexicon("dukan", "dukaan", "shop", "store", "kirana", "दुकान", "किराना");
/** "के" before "लिए" makes it "for". */
const FOR_BEFORE = lexicon("ke", "k", "के");
const VENDOR_WORD = lexicon("thela", "thele", "rehri", "rehdi", "redi", "patri", "pheri", "feri", "ठेला", "ठेले", "रेहड़ी", "रेहडी", "पटरी", "फेरी");
const GOLD_WORD = lexicon("sona", "gold", "gehne", "gahne", "gehna", "jevar", "zevar", "jewellery", "सोना", "गहने", "गहना", "जेवर", "ज़ेवर");

// ---------- helpers ----------

const has = (set: Set<string>, t?: Token) => !!t && set.has(t.norm);

function freqOf(t?: Token): Frequency | undefined {
  if (!t) return undefined;
  for (const [set, f] of FREQ_WORD) if (set.has(t.norm)) return f;
  return undefined;
}
function unitOf(t?: Token): Frequency | undefined {
  if (!t) return undefined;
  for (const [set, f] of UNIT_WORD) if (set.has(t.norm)) return f;
  return undefined;
}

/** A frequency cue starting at token i: "roz", "daily", or "har din" / "har mahine". */
function freqCueAt(tokens: Token[], i: number): Frequency | undefined {
  const f = freqOf(tokens[i]);
  if (f) return f;
  if (has(HAR, tokens[i])) return unitOf(tokens[i + 1]);
  if (has(HAR, tokens[i - 1])) return unitOf(tokens[i]);
  // Phase 5.2 F3: "महीने के पाँच हज़ार", "हफ़्ते का आठ सौ": a unit, का/के/की, then an amount. Not
  // "सौ दिन के लिए", where a number comes before the unit and it is the count.
  const u = unitOf(tokens[i]);
  const isNum = (t?: Token) => !!t && findNumbers([t]).length > 0;
  if (u && KA_KE.has(tokens[i + 1]?.norm ?? "") && isNum(tokens[i + 2]) && !isNum(tokens[i - 1])) return u;
  // Phase 5.3: "महीने नौ सौ", "महीना 5,400": a unit word right before an amount, with no number before it
  // ("बारह महीने, पाँच हज़ार" is a count, then an amount).
  if (u && isNum(tokens[i + 1]) && !isNum(tokens[i - 1]) && !tokens[i].brk) return u;
  return undefined;
}
const KA_KE = lexicon("ka", "ke", "ki", "का", "के", "की");

/** The first frequency word in a sentence: "roz", "har hafte", "mahine ki". For "is it daily or monthly?" answers. */
export function detectFrequency(text: string): Frequency | undefined {
  const tokens = tokenize(text);
  for (let i = 0; i < tokens.length; i++) {
    const f = freqCueAt(tokens, i) ?? unitOf(tokens[i]);
    if (f) return f;
  }
  return undefined;
}

/** Any frequency cue or unit word in the turn: "हर महीने 3,500, डेढ़ साल" is monthly. */
function freqAnywhere(tokens: Token[]): Frequency | undefined {
  for (let i = 0; i < tokens.length; i++) {
    const f = freqCueAt(tokens, i) ?? unitOf(tokens[i]);
    if (f) return f;
  }
  return undefined;
}

/** Distance from span to the nearest token matching pred, looking `before` tokens back and `after` forward. */
function near(
  tokens: Token[],
  span: NumberSpan,
  pred: (i: number) => boolean,
  before: number,
  after: number,
): number {
  let best = Infinity;
  for (let d = 1; d <= before; d++) {
    const i = span.start - d;
    if (i < 0 || tokens[i].brk) break; // a comma or full stop ends the clause
    if (pred(i)) {
      best = Math.min(best, d);
      break;
    }
  }
  for (let d = 1; d <= after; d++) {
    const i = span.end - 1 + d;
    if (i >= tokens.length || tokens[i - 1].brk) break;
    if (pred(i)) {
      best = Math.min(best, d);
      break;
    }
  }
  return best;
}

function titleCase(s: string): string {
  return /[ऀ-ॿ]/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function isNumberToken(tokens: Token[], spans: NumberSpan[], i: number) {
  return spans.some((s) => i >= s.start && i < s.end);
}

// ---------- door and context ----------

const PURANA_PHRASES = [
  "liye the", "liya tha", "liye thi", "li thi", "le rakha", "le rakhe", "le rakhi", "chal raha", "chal rahi", "de chuka", "de chuki", "bhar chuka", "bhar chuki",
  "deta hun", "deti hun", "deta hu", "deti hu", "bharta hun", "bharti hun", "purana", "purane", "purani", "pehle se", "pahle se",
  "loan ka hisab", "loan ka hisaab", "loan hai", "loan chal", "old loan", "existing loan", "running loan",
  "लिए थे", "लिया था", "ली थी", "ले रखा", "चल रहा", "चल रही", "दे चुका", "दे चुकी", "भर चुका", "देता हूं", "देती हूं", "देता हू", "भरता हूं", "पुराना", "पुराने", "पुरानी", "पहले से",
  "लोन का हिसाब", "लोन है", "लोन चल",
];
const NAYA_PHRASES = [
  "chahiye", "chahie", "chaiye", "le lun", "le lu", "le lum", "lena hai", "leni hai", "lena chahta", "naya", "nya", "new loan", "want a loan", "need a loan",
  "चाहिए", "चाहिये", "ले लूं", "ले लू", "लेना है", "लेनी है", "नया",
];
const OFFER_PHRASES = [
  "de raha", "de rahi", "de rahe", "offer", "mil raha", "mil rahi", "le lun", "le lu",
  "दे रहा", "दे रही", "दे रहे", "ऑफर", "मिल रहा", "मिल रही", "ले लूं", "ले लू",
];

export function detectDoor(normText: string): Door | undefined {
  const purana = hasPhrase(normText, PURANA_PHRASES);
  const naya = hasPhrase(normText, NAYA_PHRASES) || hasPhrase(normText, OFFER_PHRASES);
  if (naya && !purana) return "naya";
  if (purana && !naya) return "purana";
  if (naya && purana) {
    // "pehle se chal raha hai, aur naya chahiye": the newer need decides the door.
    return "naya";
  }
  return undefined;
}

/** Purpose rules: business words win ("shaadi ke season ka maal" is business). */
export function detectPurpose(text: string): Purpose | undefined {
  const tokens = tokenize(text);
  const spans = findNumbers(tokens);
  let personal = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (BUSINESS_WORD.has(t.norm)) return "business";
    if (PERSONAL_WORD.has(t.norm)) personal = true;
    // "fees" is a loan fee next to a number, and school fees otherwise.
    if (SCHOOL_FEE.has(t.norm) && !isNumberToken(tokens, spans, i - 1) && !isNumberToken(tokens, spans, i + 1)) personal = true;
  }
  const norm = tokens.map((t) => t.norm).join(" ");
  if (hasPhrase(norm, ["ghar ke liye", "ghar banana", "ghar banane", "ghar ki marammat", "घर के लिए", "घर बनाना"])) personal = true;
  return personal ? "personal" : undefined;
}

export function detectBusinessType(tokens: Token[]): BusinessType | undefined {
  if (tokens.some((t) => VENDOR_WORD.has(t.norm))) return "street_vendor";
  if (tokens.some((t) => SHOP_WORD.has(t.norm))) return "shop";
  return undefined;
}

function detectLender(tokens: Token[]): { type?: LenderType; name?: string } {
  let type: LenderType | undefined;
  for (const [set, lt] of LENDER) {
    if (tokens.some((t) => set.has(t.norm))) {
      type = lt;
      break;
    }
  }
  let name: string | undefined;
  // Phase 4.5: an honorific names a lender only in a turn about borrowing ("शर्मा जी से", "X जी का loan",
  // or a borrowing verb), never "नमस्कार साक्षी जी" or "100 होगा जी".
  const borrowing = tokens.some((t) => PRINCIPAL_AFTER.has(t.norm) || LOAN_WORD.has(t.norm));
  for (let i = 1; i < tokens.length; i++) {
    const after = tokens[i + 1]?.norm;
    const tied = after !== undefined && (SE.has(after) || after === normWord("का") || after === normWord("ka") || after === normWord("ke") || after === normWord("के"));
    if (HONORIFIC.has(tokens[i].norm) && (borrowing || tied)) {
      const prev = tokens[i - 1];
      const known = /^\d/.test(prev.norm) || NO_WORD.has(prev.norm) || NOT_LENDER.has(prev.norm) || LENDER.some(([s]) => s.has(prev.norm));
      if (!known && prev.raw.length > 1) {
        name = `${titleCase(prev.raw)} ${tokens[i].raw.toLowerCase()}`;
        if (tokens[i].norm !== normWord("ji") && tokens[i].norm !== normWord("जी")) type = type ?? "moneylender";
        break;
      }
    }
  }
  // "Cred से लिए थे": a name right before "से" in a sentence about borrowing. The last one wins
  // ("CLAD platform से, Cred से" is Cred).
  if (!name && tokens.some((t) => PRINCIPAL_AFTER.has(t.norm))) {
    for (let i = tokens.length - 2; i >= 0; i--) {
      if (!SE.has(tokens[i + 1].norm)) continue;
      // "Cred platform से": skip the carrier word and take the name before it.
      const j = NAME_CARRIER.has(tokens[i].norm) && i > 0 ? i - 1 : i;
      const t = tokens[j];
      if (/^\d/.test(t.norm) || t.raw.length < 2 || NOT_SE_NAME.has(t.norm) || NOT_LENDER.has(t.norm) || NO_WORD.has(t.norm)) continue;
      if (LENDER.some(([set]) => set.has(t.norm))) break;
      // Brand names keep their own capitals ("KreditBee").
      name = /[A-Z]/.test(t.raw.slice(1)) ? t.raw : titleCase(t.raw);
      break;
    }
  }
  return { type, name };
}

function detectUrgency(tokens: Token[], spans: NumberSpan[]): number | undefined {
  const norm = tokens.map((t) => t.norm).join(" ");
  if (hasPhrase(norm, ["aaj", "turant", "abhi", "foran", "fauran", "आज", "तुरंत", "अभी", "फौरन"])) return 0;
  if (hasPhrase(norm, ["kal", "कल"])) return 1;
  if (hasPhrase(norm, ["isi hafte", "is hafte", "jaldi", "इसी हफ्ते", "इस हफ्ते", "जल्दी"])) return 7;
  for (const s of spans) {
    if (unitOf(tokens[s.end]) === "daily" && hasPhrase(`${tokens[s.end + 1]?.norm ?? ""}`, ["mein", "me", "में", "मे"])) {
      return s.value;
    }
  }
  return undefined;
}

function detectGold(tokens: Token[]): boolean | undefined {
  const i = tokens.findIndex((t) => GOLD_WORD.has(t.norm));
  if (i < 0) return undefined;
  const after = tokens.slice(i + 1, i + 4);
  return !after.some((t) => NO_WORD.has(t.norm) && t.norm !== normWord("koi"));
}

function detectQuotedPeriod(tokens: Token[], at: number): "month" | "year" | undefined {
  for (let d = -4; d <= 4; d++) {
    const t = tokens[at + d];
    if (!t) continue;
    if (MONTH_WORD.has(t.norm)) return "month";
    if (YEAR_WORD.has(t.norm)) return "year";
  }
  return undefined;
}

// ---------- main ----------

export interface ExtractContext {
  /** The slot the last question asked for. Unclaimed numbers bind to it. */
  expects?: SlotKey;
  /** Door already chosen, if any. */
  door?: Door;
  /** Phase 5.2 F1: the instalment frequency already known, so "एक साल" can become 12 months. */
  frequency?: Frequency;
}

export function extractSlots(input: string, ctx: ExtractContext = {}): Extraction {
  const sens = detectSensitive(input);
  const tokens = tokenize(sens.redacted);
  const spans = findNumbers(tokens);
  const normText = tokens.map((t) => t.norm).join(" ");

  const door = detectDoor(normText) ?? ctx.door;
  const offerCue =
    hasPhrase(normText, OFFER_PHRASES) && tokens.some((t) => LENDER.some(([s, lt]) => s.has(t.norm) && lt !== "moneylender"));
  const context: "loan" | "offer" =
    offerCue || ctx.expects?.startsWith("offer.") || (door === "naya" && hasPhrase(normText, OFFER_PHRASES)) ? "offer" : "loan";

  const out: Extraction = {
    text: sens.redacted,
    sensitive: sens.kinds,
    door,
    context,
    loan: {},
    offer: {},
    need: {},
    profile: {},
    unbound: [],
  };
  const terms = context === "offer" ? out.offer : out.loan;

  for (const span of spans) {
    const v = span.value;
    const next = tokens[span.end];

    // 1. Quoted rate: "paanch rupaye saikda".
    if (has(RATE_AFTER, next)) {
      terms.quotedRate = { per100: v, period: detectQuotedPeriod(tokens, span.end) };
      continue;
    }

    // 2a. Phase 5.2 F1: a tenure in years ("एक साल", "डेढ़ साल", "2 years") becomes a count in the
    // known frequency. With no frequency known yet the number is left alone, never read as 1 or 1.5.
    if (YEAR_WORD.has(next?.norm ?? "") && !SALANA.has(next!.norm) && v > 0 && v <= 10 && !has(HAR, tokens[span.start - 1])) {
      const f = terms.frequency ?? freqAnywhere(tokens) ?? ctx.frequency;
      const per = f ? PER_YEAR[f] : undefined;
      const tail = tokens.slice(span.end + 1, span.end + 4);
      const future = tail.some((t) => FUTURE_AFTER.has(t.norm));
      if (per && Number.isInteger(v * per) && (future || !tail.some((t) => PAID_AFTER.has(t.norm) || REMAINING_AFTER.has(t.norm)))) {
        terms.count = v * per;
        if (!terms.frequency) terms.frequency = f;
      }
      continue;
    }

    // 2. A unit right after: "sau din", "chhah mahine", "baasath din de chuka".
    const unit = unitOf(next) ?? (has(KIST, next) ? terms.frequency : undefined);
    const unitIsKist = has(KIST, next);
    if ((unit || unitIsKist) && !has(HAR, tokens[span.start - 1])) {
      const f = unit ?? "daily";
      if (!unitIsKist && v > MAX_COUNT[f]) {
        // "chhah hazaar mahina" is an instalment, not 6,000 months.
        terms.instalment = v;
        terms.frequency = f;
        continue;
      }
      const tail = tokens.slice(span.end + 1, span.end + 4);
      // Phase 5.3 (I-1): tense decides. "में चुका दूँगा" is the total; "दे चुका हूँ" is paid so far.
      if (tail.some((t) => FUTURE_AFTER.has(t.norm))) {
        terms.count = v;
        if (unit && !terms.frequency) terms.frequency = unit;
      } else if (tail.some((t) => PAID_AFTER.has(t.norm))) terms.paid = v;
      else if (tail.some((t) => REMAINING_AFTER.has(t.norm))) terms.remaining = v;
      else if (has(urgencyLex, tail[0])) {
        // "do din mein chahiye" is urgency, handled below.
      } else {
        terms.count = v;
        if (unit && !terms.frequency) terms.frequency = unit;
      }
      continue;
    }

    // 3. Score the remaining cues by distance; the nearest wins.
    const cand: { slot: string; d: number; prio: number }[] = [];
    const add = (slot: string, d: number, prio: number) => d < Infinity && cand.push({ slot, d, prio });

    add("inHand", near(tokens, span, (i) => HAND_WORD.has(tokens[i].norm), 3, 0), 0);
    add("inHand", near(tokens, span, (i) => RECEIVED_AFTER.has(tokens[i].norm), 0, 1), 0);
    add("fee", near(tokens, span, (i) => FEE_WORD.has(tokens[i].norm), 2, 2), 1);
    add("earn", near(tokens, span, (i) => EARN_WORD.has(tokens[i].norm), 4, 2), 2);
    add("house", near(tokens, span, (i) => HOUSE_WORD.has(tokens[i].norm), 4, 2), 2);
    const fd = near(tokens, span, (i) => !!freqCueAt(tokens, i), 2, 2);
    const pd = near(tokens, span, (i) => PAY_VERB.has(tokens[i].norm) || KIST.has(tokens[i].norm), 1, 2);
    add("instalment", Math.min(fd, pd), 3);
    // "dukaan ke liye" is "for the shop", not "borrowed" (liye the).
    const borrowed = (i: number) => PRINCIPAL_AFTER.has(tokens[i].norm) && !(i > 0 && FOR_BEFORE.has(tokens[i - 1].norm));
    add("principal", near(tokens, span, borrowed, 0, 3), 4);
    add("principal", near(tokens, span, (i) => LOAN_WORD.has(tokens[i].norm), 2, 2), 5);
    add("offer", near(tokens, span, (i) => OFFER_AFTER.has(tokens[i].norm), 0, 2), 4);
    add("offer", near(tokens, span, (i) => OFFER_BEFORE.has(tokens[i].norm), 2, 0), 5);
    add("need", near(tokens, span, (i) => NEED_AFTER.has(tokens[i].norm), 0, 4), 6);
    add("principal", near(tokens, span, (i) => TOOK_BEFORE.has(tokens[i].norm), 3, 0), 4);
    add("need", near(tokens, span, (i) => NEED_BEFORE.has(tokens[i].norm), 4, 0), 6);

    cand.sort((a, b) => a.d - b.d || a.prio - b.prio);
    const pick = cand[0]?.slot;

    switch (pick) {
      case "inHand":
        terms.inHand = v;
        break;
      case "fee":
        terms.fees = v;
        break;
      case "earn":
        out.profile.dailyEarnings = v;
        break;
      case "house":
        out.profile.dailyHouseholdSpend = v;
        break;
      case "instalment": {
        terms.instalment = v;
        let f: Frequency | undefined;
        for (let i = Math.max(0, span.start - 2); i < Math.min(tokens.length, span.end + 2) && !f; i++) f = freqCueAt(tokens, i);
        if (f) terms.frequency = f;
        break;
      }
      case "principal":
        terms.principal = v;
        break;
      case "offer":
        out.offer.principal = v;
        break;
      case "need":
        out.need.amount = v;
        break;
      default:
        out.unbound.push(v);
    }
  }

  // An amount at the start of a loan description with no cue binds to principal:
  // "group loan das hazaar, har hafte gyarah sau, das hafte".
  if (terms.principal === undefined && out.unbound.length && (terms.instalment !== undefined || terms.count !== undefined)) {
    const first = spans.find((s) => out.unbound.includes(s.value));
    if (first && (!ctx.expects || ctx.expects.endsWith(".principal"))) {
      terms.principal = first.value;
      out.unbound.splice(out.unbound.indexOf(first.value), 1);
    }
  }
  // "10000 ka loan, haath mein 9000 mile": the difference is the upfront fee.
  if (terms.inHand !== undefined && terms.principal !== undefined && terms.fees === undefined && terms.inHand <= terms.principal) {
    terms.fees = terms.principal - terms.inHand;
  }

  // Fees known to be zero: "koi fee nahi", "fee nahi thi", or a plain "nahi" after the fee question.
  const feeIdx = tokens.findIndex((t) => FEE_WORD.has(t.norm));
  if (feeIdx >= 0 && terms.fees === undefined) {
    const around = tokens.slice(Math.max(0, feeIdx - 2), feeIdx + 4);
    if (around.some((t) => NO_WORD.has(t.norm) && t.norm !== normWord("koi"))) terms.fees = 0;
  }
  if (hasPhrase(normText, ["kuch nahi kata", "kuch nahin kata", "कुछ नहीं कटा", "no fee", "bina fee"])) terms.fees = 0;
  if ((ctx.expects === "loan.fees" || ctx.expects === "offer.fees") && terms.fees === undefined && isNo(input)) {
    terms.fees = 0;
  }

  // Phase 5.3 (I-1): nothing paid yet.
  if (
    terms.paid === undefined &&
    hasPhrase(normText, [
      "kuch nahi diya", "kuch nahin diya", "kuch nahi bhara", "abhi shuru hua", "abhi shuru hi hua", "pehli kist", "nothing paid", "not paid anything",
      "कुछ नहीं दिया", "कुछ नहीं भरा", "अभी शुरू हुआ", "अभी शुरू ही हुआ", "पहली किस्त", "एक भी किस्त नहीं",
    ])
  ) {
    terms.paid = 0;
  }

  // Unclaimed numbers go to the slot the last question asked for.
  if (out.unbound.length && ctx.expects) {
    const v = out.unbound.shift()!;
    bindExpected(out, ctx.expects, v, out.unbound);
  }

  const lender = detectLender(tokens);
  if (lender.type) terms.lenderType = lender.type;
  if (lender.name) terms.lenderName = lender.name;

  const purpose = detectPurpose(sens.redacted);
  if (purpose) out.need.purpose = purpose;
  const bt = detectBusinessType(tokens);
  if (bt) out.profile.businessType = bt;
  const urgency = detectUrgency(tokens, spans);
  if (urgency !== undefined) out.urgencyDays = urgency;
  const gold = detectGold(tokens);
  if (gold !== undefined) out.hasGold = gold;

  if (hasPhrase(normText, ["deti hun", "deti hu", "chuki hun", "bharti hun", "leti hun", "kamati hun", "देती हूं", "चुकी हूं", "भरती हूं", "कमाती हूं"])) {
    out.speaksAs = "f";
  } else if (hasPhrase(normText, ["deta hun", "deta hu", "chuka hun", "bharta hun", "kamata hun", "देता हूं", "चुका हूं", "भरता हूं", "कमाता हूं"])) {
    out.speaksAs = "m";
  }

  return out;
}

const urgencyLex = lexicon("mein", "me", "में", "मे");

function bindExpected(out: Extraction, slot: SlotKey, v: number, rest: number[]) {
  switch (slot) {
    case "loan.principal": out.loan.principal = v; break;
    case "loan.instalment": out.loan.instalment = v; break;
    case "loan.count": out.loan.count = v; break;
    case "loan.fees": out.loan.fees = v; break;
    case "offer.principal": out.offer.principal = v; break;
    case "offer.fees": out.offer.fees = v; break;
    case "offer.instalment": out.offer.instalment = v; break;
    case "offer.count": out.offer.count = v; break;
    case "need.amount": out.need.amount = v; break;
    case "profile.dailyEarnings": out.profile.dailyEarnings = v; break;
    case "profile.dailyHouseholdSpend": out.profile.dailyHouseholdSpend = v; break;
    case "profile.earningsAndHousehold":
      // "Roz ki kamaai aur ghar ka kharcha?" answered as "1200, 600": first is earnings.
      out.profile.dailyEarnings ??= v;
      if (rest.length && out.profile.dailyHouseholdSpend === undefined) out.profile.dailyHouseholdSpend = rest.shift();
      break;
    case "urgencyDays": out.urgencyDays = v; break;
    default: rest.unshift(v);
  }
}
