// Reading the answers to the short profile questions and the closing offer (Phase 4). Pure functions.

import { findNumbers, hasPhrase, isNo, normalise, tokenize } from "../nlu";

const has = (text: string, phrases: string[]) => hasPhrase(normalise(text), phrases.map((p) => normalise(p)));

/** "छोड़िए / पता नहीं": every profile question accepts a skip. */
export function isSkip(text: string): boolean {
  return has(text, [
    "chhodiye", "chodiye", "chhodo", "chodo", "chhod", "skip", "pata nahi", "pata nahin", "maloom nahi", "malum nahi",
    "rehne do", "rehne dijiye", "nahi batana", "छोड़िए", "छोड़िये", "छोड़ो", "छोड़ दीजिए", "पता नहीं", "मालूम नहीं", "रहने दो", "रहने दीजिए", "नहीं बताना",
  ]);
}

export interface Assets {
  gold: boolean;
  fd: boolean;
  property: boolean;
}

const GOLD = ["sona", "gold", "gehne", "gahne", "gehna", "jevar", "zevar", "jewellery", "सोना", "गहने", "गहना", "जेवर", "ज़ेवर"];
const FD = ["fd", "f d", "fixed deposit", "fix deposit", "एफडी", "एफ डी", "फिक्स डिपॉजिट", "फिक्स्ड डिपॉजिट", "एफ़डी"];
const PROPERTY = ["zameen", "jameen", "zamin", "jamin", "makan", "makaan", "plot", "property", "ghar", "ज़मीन", "जमीन", "मकान", "प्लॉट", "प्रॉपर्टी", "घर"];
const NOTHING = ["kuch nahi", "kuchh nahi", "kuch bhi nahi", "koi nahi", "कुछ नहीं", "कुछ भी नहीं", "कोई नहीं"];
const NEG = ["nahi", "nahin", "nai", "नहीं", "नही"];

/** One multi-choice answer: any of gold, FD, property, or none. undefined when nothing was understood. */
export function parseAssets(text: string): Assets | undefined {
  if (has(text, NOTHING) || /^\s*(नहीं|nahi|nahin|no)\s*[।.!]?\s*$/i.test(text)) return { gold: false, fd: false, property: false };
  const words = tokenize(text).map((t) => t.norm);
  const said = (list: string[]) => {
    for (const w of list.map((x) => normalise(x))) {
      const parts = w.split(" ");
      for (let i = 0; i + parts.length <= words.length; i++) {
        if (parts.every((p, k) => words[i + k] === p)) {
          const after = words.slice(i + parts.length, i + parts.length + 2);
          return !after.some((a) => NEG.map((n) => normalise(n)).includes(a));
        }
      }
    }
    return false;
  };
  const out = { gold: said(GOLD), fd: said(FD), property: said(PROPERTY) };
  return out.gold || out.fd || out.property || [...GOLD, ...FD, ...PROPERTY].some((w) => has(text, [w])) ? out : undefined;
}

/** The first rupee figure in "लगभग पचास हज़ार". */
export function parseValue(text: string): number | undefined {
  const n = findNumbers(tokenize(text))[0]?.value;
  return n !== undefined && n > 0 ? n : undefined;
}

export type History = "ontime" | "late" | "never";

/** "पहले कभी loan लिया है?" Late is checked first: "हाँ, देर हुई थी" also contains a yes. */
export function parseHistory(text: string): History | undefined {
  if (has(text, ["der", "deri", "late", "देर", "देरी", "लेट", "छूट गई", "chhoot", "bounce", "बाउंस", "nahi bhar paya", "नहीं भर पाया"])) return "late";
  if (has(text, ["kabhi nahi", "kabhi nahin", "never", "कभी नहीं", "पहली बार", "pehli baar", "nahi liya", "नहीं लिया"])) return "never";
  if (has(text, ["samay par", "samay pe", "time par", "time pe", "on time", "समय पर", "समय से", "टाइम पर", "टाइम पे", "chuka diya", "चुका दिया", "पूरा भर"])) return "ontime";
  // Not \b: in JS it sees only ASCII word characters, so "हाँ" never matched (Phase 5.2 B).
  if (/^\s*(हाँ|हां|haan|han|ji|जी|yes)(?![\p{L}\p{M}])/iu.test(text)) return "ontime";
  if (/^\s*(नहीं|nahi|nahin|no)\s*[।.!]?\s*$/i.test(text)) return "never";
  return undefined;
}

/** For a running bank or NBFC loan only "on time?" is asked. */
export function parseOnTime(text: string): History | undefined {
  const h = parseHistory(text);
  if (h === "never") return "late"; // "नहीं" to "समय पर भर रहे हैं?"
  return h;
}

export type ScoreBand = "high" | "mid" | "low";

/** Only the band is kept; a number someone says is turned into a band and dropped. */
export function parseScore(text: string): ScoreBand | undefined {
  const above = has(text, ["upar", "above", "zyada", "jyada", "se upar", "ऊपर", "ज़्यादा", "ज्यादा", "अच्छा"]);
  const below = has(text, ["kam", "below", "neeche", "niche", "कम", "नीचे", "खराब", "kharab", "ख़राब"]);
  const nums = findNumbers(tokenize(text)).map((s) => s.value).filter((n) => n >= 300 && n <= 900);
  if (nums.length >= 2) return "mid";
  if (above) return nums.length && nums[0] < 750 ? "mid" : "high";
  if (below) return nums.length && nums[0] > 650 ? "mid" : "low";
  if (!nums.length) return undefined;
  return nums[0] >= 750 ? "high" : nums[0] >= 650 ? "mid" : "low";
}

/** Earnings given per month are converted to a day; "महीने" with no "रोज़" or "दिन". */
export function saidMonthly(text: string): boolean {
  return has(text, ["mahina", "mahine", "monthly", "per month", "महीना", "महीने", "महीनों", "मासिक"]) && !has(text, ["roz", "rozana", "daily", "din", "रोज़", "रोज", "दिन", "रोज़ाना"]);
}

export function asksSchemes(text: string): boolean {
  return has(text, ["yojana", "yojna", "scheme", "schemes", "sarkari", "योजना", "योजनाएँ", "योजनाएं", "स्कीम", "सरकारी", "mudra", "मुद्रा", "svanidhi", "स्वनिधि", "vishwakarma", "विश्वकर्मा", "pmegp"]);
}

export function asksNewUnit(text: string): boolean {
  return has(text, ["naya kaam", "naya dhandha", "naya business", "nayi dukaan", "new business", "नया काम", "नया धंधा", "नया बिज़नेस", "नई दुकान", "नया कारोबार"]);
}

/** A bare "haan / theek hai / achha" that names nothing. */
export function isBareAck(text: string): boolean {
  const words = tokenize(text).map((t) => t.norm);
  const ok = ["haan", "han", "ha", "hanji", "ji", "achha", "accha", "acha", "theek", "thik", "hai", "ok", "okay", "yes", "sahi", "bilkul", "हाँ", "हां", "हा", "जी", "अच्छा", "ठीक", "है", "ओके", "सही", "बिल्कुल"].map((w) => normalise(w));
  return words.length > 0 && words.every((w) => ok.includes(w));
}

/** "बस, धन्यवाद", "इतना ही", "नहीं": the user is done. */
export function isDone(text: string): boolean {
  if (/^\s*(नहीं|nahi|nahin|no)\s*[।.!]?\s*$/i.test(text)) return true;
  if (findNumbers(tokenize(text)).length) return false;
  return has(text, ["bas", "itna hi", "dhanyavad", "dhanyawad", "shukriya", "bye", "alvida", "kuch nahi", "nahi bas", "बस", "इतना ही", "धन्यवाद", "शुक्रिया", "अलविदा", "कुछ नहीं"]);
}

/** A sentence that only says goodbye ("बस, धन्यवाद"), never "बस सौ दिन" or "बस सोना है". */
export function isGoodbyeOnly(text: string): boolean {
  const words = tokenize(text).map((t) => t.norm);
  const ok = ["bas", "itna", "hi", "dhanyavad", "dhanyawad", "shukriya", "bye", "alvida", "band", "karo", "ji", "theek", "thik", "hai", "ab", "बस", "इतना", "ही", "धन्यवाद", "शुक्रिया", "अलविदा", "बंद", "करो", "जी", "ठीक", "है", "अब"].map((w) => normalise(w));
  const core = ["bas", "dhanyavad", "dhanyawad", "shukriya", "bye", "alvida", "बस", "धन्यवाद", "शुक्रिया", "अलविदा"].map((w) => normalise(w));
  return words.length > 0 && words.every((w) => ok.includes(w)) && words.some((w) => core.includes(w));
}

// ---------- Finale F2: clear goodbyes at any question ----------

const BYE_OK = new Set(["और", "कुछ", "नहीं", "नही", "पूछना", "है", "बस", "इतना", "ही", "धन्यवाद", "शुक्रिया", "जी", "अब", "मुझे",
  "aur", "kuch", "nahi", "nahin", "puchna", "poochna", "hai", "bas", "itna", "hi", "dhanyavad", "dhanyawad", "shukriya", "ji", "ab",
  "thank", "thanks", "you", "that", "thats", "s", "is", "all", "nothing", "else", "ok", "okay", "bye"]);
const BYE_CORE = [
  /(^| )(और|aur) (कुछ|kuch) (नहीं|नही|nahi|nahin)( |$)/, /(^| )(कुछ|kuch) (नहीं|नही|nahi|nahin) (पूछना|puchna|poochna)( |$)/,
  /(^| )(बस|bas) (इतना|itna) (ही|hi)( |$)/, /(^| )(बस|bas) (धन्यवाद|शुक्रिया|dhanyavad|dhanyawad|shukriya)( |$)/,
  /(^| )thats all( |$)/, /(^| )nothing else( |$)/,
];
/** Finale Part C: a bare "धन्यवाद" or "thank you" ends the call only at the closing offer or after a result. */
const BYE_BARE = [/^(जी |ji )?(धन्यवाद|शुक्रिया|dhanyavad|dhanyawad|shukriya)( जी| ji)?$/, /^(ok |okay )?thank(s| you)( ji| so much)?$/];

/** "और कुछ नहीं पूछना, धन्यवाद", "thank you", "that's all": only goodbye words, with a clear goodbye phrase. "हाँ, धन्यवाद" is not one. */
export function isClearGoodbye(text: string, bareEnds = false): boolean {
  const t = text.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{M}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (!t) return false;
  const words = t.split(" ");
  if (bareEnds && BYE_BARE.some((r) => r.test(t))) return true;
  return words.every((w) => BYE_OK.has(w)) && BYE_CORE.some((r) => r.test(t));
}

const RATING: Record<string, number> = {
  "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, पाच: 5,
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, one: 1, two: 2, three: 3, four: 4, five: 5,
};

/** Finale F2: a 1 to 5 rating ("4", "चार", "five", "5 नंबर"), or undefined. */
export function parseRating(text: string): number | undefined {
  const words = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const hits = words.map((w) => RATING[w]).filter((n): n is number => n !== undefined);
  return hits.length === 1 && !/\d{2,}|[06-9]/.test(text) ? hits[0] : undefined;
}

// ---------- Phase 4.1: natural answers ----------

const NO_PHRASES = [
  "nahi", "nahin", "nai", "nhi", "na", "no", "koi nahi", "kisi ne nahi", "abhi tak nahi", "kuch nahi", "nahi liya", "nahi hai", "bilkul nahi",
  "नहीं", "नही", "ना", "कोई नहीं", "किसी ने नहीं", "अभी तक नहीं", "कुछ नहीं", "नहीं लिया", "नहीं है", "बिल्कुल नहीं",
];
const YES_PHRASES = [
  "haan", "han", "haa", "hanji", "ji", "ji haan", "haan ji", "yes", "bilkul", "liya hai", "zaroor", "sahi", "theek", "ok", "okay",
  "हाँ", "हां", "हा", "जी", "जी हाँ", "हाँ जी", "बिल्कुल", "लिया है", "ज़रूर", "जरूर", "पूछिए", "सही", "ठीक",
];

/** The clauses of a reply: split at commas, dandas and full stops. */
function clauses(text: string): string[] {
  return text.split(/[।!?;]+|,(?!\d{2})|\.(?!\d)/).map((c) => c.trim()).filter(Boolean);
}

/** "है" alone is a yes only in a short reply ("है", "हाँ है", "है जी"), never in "दुकान है". */
const SHORT_YES = ["hai", "haan", "han", "ji", "bilkul", "mere", "paas", "है", "हाँ", "हां", "जी", "बिल्कुल", "मेरे", "पास"];

function clauseYesNo(c: string): "yes" | "no" | undefined {
  // "क्यों नहीं" means "of course".
  if (has(c, ["kyun nahi", "kyon nahi", "क्यों नहीं", "क्यूँ नहीं"])) return "yes";
  const no = has(c, NO_PHRASES);
  const words = tokenize(c).map((t) => t.norm);
  const shortHai = words.some((w) => w === normalise("है") || w === normalise("hai")) && words.every((w) => SHORT_YES.map((x) => normalise(x)).includes(w));
  const yes = has(c, YES_PHRASES) || shortHai;
  if (no && !yes) return "no";
  if (yes && !no) return "yes";
  if (no && yes) {
    // "हाँ, नहीं है" is rare inside one clause; "नहीं है" means no.
    return has(c, ["nahi hai", "नहीं है", "nahi liya", "नहीं लिया"]) ? "no" : undefined;
  }
  return undefined;
}

/**
 * A yes or no said as a full sentence: "नहीं, अभी तक तो मैंने कहीं पे नहीं check करा।" is no.
 * The first clause that says yes or no decides. undefined when it stays unclear.
 */
export function parseYesNo(text: string): "yes" | "no" | undefined {
  for (const c of clauses(text)) {
    const v = clauseYesNo(c);
    if (v) return v;
  }
  return undefined;
}

export type AssetKey = "gold" | "fd" | "property";
const ASSET_WORDS: Record<AssetKey, string[]> = {
  gold: [...GOLD, "गोल्ड", "golden", "सोने"],
  fd: [...FD, "डिपॉजिट", "deposit"],
  property: [...PROPERTY, "प्रॉपर्टी", "मकान", "दुकान अपनी", "apni dukaan"],
};

/** Which assets are named in a sentence (no negation handling: callers use parseAssets for that). */
export function namedAssets(text: string): AssetKey[] {
  return (Object.keys(ASSET_WORDS) as AssetKey[]).filter((k) => has(text, ASSET_WORDS[k]));
}

export type AssetAnswer =
  | { kind: "set"; assets: Assets }
  /** "दोनों" or "हाँ है" without saying which: ask which ones. */
  | { kind: "which"; count?: 2 }
  | undefined;

/** The assets question: any of gold, FD, land or house; "दोनों", "सब / तीनों", or none. */
export function parseAssetAnswer(text: string, previous?: string): AssetAnswer {
  const all = has(text, ["sab", "sabhi", "teeno", "tino", "sab kuch", "सब", "सभी", "तीनों", "सब कुछ"]);
  if (all) return { kind: "set", assets: { gold: true, fd: true, property: true } };
  const both = has(text, ["dono", "donon", "दोनों", "दोनो"]);
  if (both) {
    const named = namedAssets(text);
    const prev = previous ? namedAssets(previous) : [];
    const pick = named.length >= 2 ? named : prev.length >= 2 ? prev : undefined;
    if (!pick) return { kind: "which", count: 2 };
    return { kind: "set", assets: { gold: pick.includes("gold"), fd: pick.includes("fd"), property: pick.includes("property") } };
  }
  const p = parseAssets(text);
  if (p && (p.gold || p.fd || p.property)) return { kind: "set", assets: p };
  if (p) return { kind: "set", assets: p };
  const yn = parseYesNo(text);
  if (yn === "no") return { kind: "set", assets: { gold: false, fd: false, property: false } };
  if (yn === "yes") return { kind: "which" };
  return undefined;
}

export type Period = "daily" | "monthly";

/** "रोज़ का" or "महीने का" said with or without an amount. */
export function parsePeriod(text: string): Period | undefined {
  if (saidMonthly(text)) return "monthly";
  if (has(text, ["roz", "rozana", "daily", "din ka", "din ki", "har din", "रोज़", "रोज", "रोज़ाना", "दिन का", "दिन की", "हर दिन"])) return "daily";
  return undefined;
}

const HOUSE = ["ghar", "kharch", "kharcha", "kharche", "household", "घर", "खर्च", "खर्चा", "खर्चे"];
const EARN = ["kamai", "kamaai", "kamata", "kamati", "income", "aamdani", "kamaata", "कमाई", "कमाता", "कमाती", "आमदनी", "इनकम", "बचत"];

/**
 * Earnings and household spend from one answer, clause by clause: "कमाई लगभग ₹30,000 है और 15,000 घर का
 * खर्च है" gives both. `asked` binds a lone unlabelled number. The period applies to every amount.
 */
export function parseEarningsAnswer(text: string, asked: "earnings" | "household"): { earnings?: number; household?: number; period?: Period } {
  const out: { earnings?: number; household?: number; period?: Period } = { period: parsePeriod(text) };
  const parts = text.split(/[।!?;]|,(?!\d{2})|\.(?!\d)|\sऔर\s|\saur\s|\sand\s/i).map((c) => c.trim()).filter(Boolean);
  const loose: number[] = [];
  for (const c of parts) {
    const n = findNumbers(tokenize(c))[0]?.value;
    if (n === undefined || n <= 0) continue;
    if (has(c, HOUSE)) out.household ??= n;
    else if (has(c, EARN)) out.earnings ??= n;
    else loose.push(n);
  }
  for (const n of loose) {
    if (asked === "earnings" && out.earnings === undefined) out.earnings = n;
    else if (asked === "household" && out.household === undefined) out.household = n;
    else if (out.earnings === undefined) out.earnings = n;
    else if (out.household === undefined) out.household = n;
  }
  return out;
}

// ---------- small talk and product questions (A2.3, A2.4) ----------

export type SmallTalk = "how_are_you" | "greeting" | "thanks" | "who_are_you" | "can_you_hear" | "slower" | "wait" | "abuse";

export function smallTalk(text: string): SmallTalk | undefined {
  if (has(text, ["kaise ho", "kaisi ho", "kaise hain", "kaisi hain", "kya haal", "how are you", "कैसे हो", "कैसी हो", "कैसे हैं", "कैसी हैं", "क्या हाल", "हाल चाल"])) return "how_are_you";
  if (has(text, ["dheere", "dhire", "slow", "आराम से बोलिए", "धीरे", "धीमे"])) return "slower";
  if (has(text, ["ek minute", "ek minat", "ruko", "rukiye", "ruk jao", "thoda ruk", "एक मिनट", "रुकिए", "रुको", "रुक जाइए", "थोड़ा रुक"])) return "wait";
  if (has(text, ["awaz aa rahi", "aawaz aa rahi", "sun rahi", "sun rahe", "sunai de", "आवाज़ आ रही", "आवाज आ रही", "सुन रही", "सुनाई दे"])) return "can_you_hear";
  if (has(text, ["kaun ho", "kaun hain", "kya kar sakti", "aap kaun", "who are you", "कौन हो", "कौन हैं", "क्या कर सकती", "क्या करती हो", "क्या करती हैं"])) return "who_are_you";
  if (has(text, ["bewakoof", "pagal", "bakwas", "stupid", "idiot", "बेवकूफ", "बेवकूफ़", "पागल", "बकवास", "गधी"])) return "abuse";
  const words = tokenize(text).map((t) => t.norm);
  const only = (list: string[]) => words.length > 0 && words.length <= 4 && words.every((w) => list.map((x) => normalise(x)).includes(w));
  const filler = ["ji", "जी", "sakshi", "साक्षी", "aapka", "आपका", "bahut", "बहुत", "hai", "है"];
  if (only(["namaste", "namaskar", "hello", "helo", "hi", "नमस्ते", "नमस्कार", "हैलो", "हेलो", ...filler]) && has(text, ["namaste", "namaskar", "hello", "helo", "hi", "नमस्ते", "नमस्कार", "हैलो", "हेलो"])) {
    return "greeting";
  }
  // "जी" alone is not thanks: it answers the question (Phase 4.3).
  const thankWords = ["dhanyavad", "dhanyawad", "shukriya", "thanks", "thank", "धन्यवाद", "शुक्रिया"];
  if (only([...thankWords, "you", ...filler]) && has(text, thankWords)) return "thanks";
  return undefined;
}

export type Topic = "mudra" | "svanidhi" | "vishwakarma" | "pmegp" | "standup" | "gold" | "fd" | "personal" | "cibil" | "apr";

const TOPIC_WORDS: [Topic, string[]][] = [
  ["mudra", ["mudra", "मुद्रा", "shishu", "शिशु", "kishore", "किशोर", "tarun", "तरुण"]],
  ["svanidhi", ["svanidhi", "swanidhi", "स्वनिधि", "स्वानिधि"]],
  ["vishwakarma", ["vishwakarma", "विश्वकर्मा"]],
  ["pmegp", ["pmegp", "पीएमईजीपी"]],
  ["standup", ["stand up", "standup", "स्टैंड अप", "स्टैंड-अप", "स्टैंडअप"]],
  ["fd", ["fd", "एफडी", "एफ़डी", "fixed deposit", "फिक्स डिपॉजिट"]],
  ["gold", ["gold", "गोल्ड", "sona", "सोना", "सोने", "gehne", "गहने"]],
  ["cibil", ["cibil", "सिबिल", "credit score", "क्रेडिट स्कोर", "credit स्कोर"]],
  ["apr", ["apr", "सालाना लागत", "yearly cost", "सालाना ब्याज", "saalana", "ब्याज दर का मतलब"]],
  ["personal", ["personal loan", "पर्सनल लोन", "पर्सनल loan", "nbfc", "एनबीएफसी", "बिना गारंटी लोन", "bank loan", "बैंक लोन", "बैंक loan"]],
];
const ASKING = [
  "ke baare mein", "ke bare me", "ke bare mein", "kya hai", "kya hota", "bataiye", "batao", "bata sakte", "bata sakti", "pata hai", "jaankari", "samjhaiye", "explain",
  "के बारे में", "क्या है", "क्या होता", "बताइए", "बताओ", "बता सकते", "बता सकती", "पता है", "जानकारी", "समझाइए", "बारे में",
  // "मेरे पास एक FD भी है, उससे क्या हो सकता है?" (Phase 4.3)
  "kya ho sakta", "kya fayda", "kya faida", "क्या हो सकता", "क्या फायदा", "क्या फ़ायदा", "क्या लाभ",
];
const OTHER_LOANS = ["home loan", "car loan", "होम लोन", "कार लोन", "education loan", "एजुकेशन लोन", "kisan credit", "किसान क्रेडिट", "credit card", "क्रेडिट कार्ड"];

/** "मुद्रा loan के बारे में बताइए": a question about products, not an answer. "unknown" when not in our data. */
export function productQuestion(text: string): Topic[] | "unknown" | undefined {
  if (!has(text, ASKING)) return undefined;
  if (findNumbers(tokenize(text)).length) return undefined;
  const topics = TOPIC_WORDS.filter(([, words]) => has(text, words)).map(([t]) => t);
  if (topics.length) {
    // Order as said: "gold loan और FD" answers gold first.
    const at = (t: Topic) => Math.min(...TOPIC_WORDS.find(([x]) => x === t)![1].map((w) => normalise(text).indexOf(normalise(w))).filter((i) => i >= 0));
    return topics.sort((a, b) => at(a) - at(b)).slice(0, 2);
  }
  if (has(text, OTHER_LOANS)) return "unknown";
  return undefined;
}

const OFF_TOPIC = [
  "cricket", "match", "mausam", "weather", "barish", "chunav", "election", "neta", "modi", "rahul", "bjp", "congress", "naukri", "job", "film", "movie", "gaana",
  "क्रिकेट", "मैच", "मौसम", "बारिश", "चुनाव", "नेता", "मोदी", "राहुल", "भाजपा", "कांग्रेस", "नौकरी", "फ़िल्म", "फिल्म", "गाना", "सरकार कैसी",
];
export function offTopic(text: string): boolean {
  return has(text, OFF_TOPIC);
}

// ---------- global intents, checked before any slot is filled (Phase 4.2) ----------

const CORRECTION = [
  "kya matlab", "matlab kya", "aisa nahi kaha", "aisa nahi bola", "maine ye nahi bola", "maine ye nahi kaha", "maine yeh nahi bola",
  "ye nahi bola", "ye nahi kaha", "galat hai", "galat suna", "galat samjha", "nahi vo nahi", "vo nahi kaha", "that's wrong", "wrong",
  "क्या मतलब", "मतलब क्या", "ऐसा नहीं कहा", "ऐसा नहीं बोला", "मैंने ये नहीं बोला", "मैंने ये नहीं कहा", "मैंने यह नहीं बोला", "मैंने यह नहीं कहा",
  "ये नहीं बोला", "ये नहीं कहा", "गलत है", "गलत सुना", "गलत समझा", "ग़लत है", "ग़लत सुना", "नहीं वो नहीं", "नहीं वह नहीं", "वो नहीं कहा",
];

/**
 * "मतलब?", "ऐसा नहीं कहा", "गलत है": the user is confused by, or correcting, what Sakshi just said.
 * "मतलब" alone is also a filler ("मतलब, बीस हज़ार"), so it counts only at the end of a short reply.
 */
export function isCorrection(text: string): boolean {
  if (has(text, CORRECTION)) return true;
  const words = tokenize(text).map((t) => t.norm);
  const last = words.at(-1);
  return words.length <= 4 && (last === normalise("matlab") || last === normalise("मतलब"));
}

const PURANA_WORDS = ["purana", "purane", "purani", "पुराना", "पुराने", "पुरानी", "old loan", "running loan", "चल रहा loan", "चल रहे loan"];
const NAYA_WORDS = ["naya", "naye", "nayi", "नया", "नए", "नये", "नई", "new loan", "नया loan", "नया लोन"];
const TALK = ["baat karni", "baat karte", "baare mein", "bare mein", "ke baare", "बात करनी", "बात करते", "बारे में", "हिसाब", "talk about", "want", "chahiye", "चाहिए"];
const NOT_THIS = { naya: ["naya nahi", "नया नहीं", "नए नहीं", "new nahi", "not new"], purana: ["purana nahi", "पुराना नहीं", "पुराने नहीं", "not old"] };
const OTHER_TOPIC = ["dusri baat", "doosri baat", "दूसरी बात", "कुछ और बात", "kuch aur baat"];

/**
 * "नहीं, पुराने के बारे में", "नया नहीं", "पुराना loan", "दूसरी बात करनी है": a switch to the other path.
 * Returns the door to switch to, or undefined. A running loan mentioned while answering "कोई और loan चल
 * रहा है?" is an answer, not a switch, so the caller passes whether that question is pending.
 */
export function switchDoor(text: string, current: "naya" | "purana", answeringExisting = false): "naya" | "purana" | undefined {
  const other = current === "naya" ? "purana" : "naya";
  if (has(text, NOT_THIS[current])) return other;
  if (has(text, OTHER_TOPIC)) return other;
  const names = other === "purana" ? PURANA_WORDS : NAYA_WORDS;
  if (!has(text, names)) return undefined;
  const words = tokenize(text);
  const startsNo = /^\s*(नहीं|nahi|nahin|no|na)\b/i.test(text.trim()) || ["nahi", "nahin", "नहीं", "नही"].map(normalise).includes(words[0]?.norm ?? "");
  if (startsNo) return other;
  if (answeringExisting) return undefined;
  if (has(text, TALK)) return other;
  // "पुराना loan" said on its own.
  return words.length <= 3 ? other : undefined;
}

const WHY = [
  "kyun puch", "kyu puch", "kyon puch", "kyun pooch", "ye kyun", "yeh kyun", "kyun chahiye", "iska kya karogi", "iska kya karoge", "kis liye", "why",
  "क्यों पूछ", "क्यूँ पूछ", "क्यूं पूछ", "ये क्यों", "यह क्यों", "क्यों चाहिए", "इसका क्या करोगी", "इसका क्या करोगे", "इसका क्या करेंगी", "किस लिए", "क्यों जानना",
];

/** "ये क्यों पूछ रही हो?", "इसका क्या करोगी?": the user wants to know why a question is asked (Phase 4.2 C4). */
export function isWhyQuestion(text: string): boolean {
  // "क्यों नहीं" is a yes.
  if (has(text, ["kyun nahi", "kyon nahi", "क्यों नहीं", "क्यूँ नहीं"])) return false;
  if (has(text, WHY)) return true;
  const words = tokenize(text).map((t) => t.norm);
  return words.length <= 3 && words.some((w) => w === normalise("क्यों") || w === normalise("kyun") || w === normalise("kyon"));
}

/** "नया नहीं, पुराना": a door said with a negation, at the door question. */
export function negatedDoor(text: string): "naya" | "purana" | undefined {
  if (has(text, NOT_THIS.naya)) return "purana";
  if (has(text, NOT_THIS.purana)) return "naya";
  return undefined;
}

// ---------- Phase 4.3 ----------

const OFFER_NONE = [
  "koi offer nahi", "offer nahi hai", "offer nahi", "koi offer nahin", "कोई offer नहीं", "offer नहीं है", "offer नहीं", "कोई ऑफ़र नहीं", "कोई ऑफर नहीं",
  "ऑफ़र नहीं है", "ऑफर नहीं है", "ऑफ़र नहीं", "ऑफर नहीं", "किसी ने offer नहीं", "किसी ने नहीं दिया",
];
const LOAN_NONE = ["koi loan nahi", "loan nahi chal", "कोई loan नहीं", "कोई लोन नहीं", "कोई और loan नहीं", "कोई और लोन नहीं", "loan नहीं चल", "लोन नहीं चल", "कोई नहीं चल"];
const WRONG_YES = ["galat bola", "galti se", "aisa kuch nahi", "aisa koi nahi", "गलत बोला", "ग़लत बोला", "गलती से", "ग़लती से", "ऐसा कुछ नहीं", "ऐसा कोई नहीं", "नहीं है मेरे पास", "मेरे पास नहीं है"];

/**
 * "कोई offer नहीं है मेरे पास": the user takes back the yes that led to this question. `kind` is the
 * yes/no question it depends on. `first` is true right after the yes, where a general "ऐसा कुछ नहीं" counts.
 */
export function takesBack(text: string, kind: "offer" | "existing", first: boolean): boolean {
  if (has(text, kind === "offer" ? OFFER_NONE : LOAN_NONE)) return true;
  // Phase 5.3 (X7): a bare "नहीं" to "ऑफ़र कितने का है?" means there is no offer.
  if (first && kind === "offer" && isNo(text)) return true;
  return first && has(text, WRONG_YES);
}

const OPEN_END = ["aur", "to", "ki", "matlab", "a", "phir", "fir", "lekin", "और", "तो", "कि", "मतलब", "अ", "फिर", "लेकिन", "या"];

/** "30,000 रुपये कमाई है और।": the user stopped on a joining word, so they were still talking. */
export function endsOpen(text: string): boolean {
  const words = tokenize(text);
  const last = words.at(-1)?.norm;
  return words.length >= 2 && !!last && OPEN_END.map((w) => normalise(w)).includes(last);
}

/** "मेरे पास एक FD भी है": assets said as owned, in any turn. */
export function ownedAssets(text: string): ("gold" | "fd" | "property")[] {
  if (!has(text, ["mere paas", "mere pas", "मेरे पास", "bhi hai", "भी है", "pada hai", "padi hai", "पड़ा है", "पड़ा हुआ", "पड़ी है", "पड़ी हुई", "रखी है", "रखा है"])) return [];
  if (has(text, ["nahi hai", "नहीं है"])) return [];
  return namedAssets(text);
}

// ---------- Phase 4.4 ----------

const FRAGMENT = ["maine", "main", "mai", "vo", "voh", "to", "a", "hum", "humne", "mera", "meri", "मैंने", "मैने", "मैं", "वो", "वह", "तो", "अ", "हम", "हमने", "मेरा", "मेरी", "ये", "यह"];

/** "मैंने" alone: a turn that is only a pronoun or filler is not finished. */
export function isFragment(text: string): boolean {
  const words = tokenize(text).map((t) => t.norm);
  return words.length > 0 && words.length <= 2 && words.every((w) => FRAGMENT.map((x) => normalise(x)).includes(w));
}

const BEST = [
  "sabse sahi rasta", "sabse accha rasta", "sabse achha rasta", "sabse sasta rasta", "best option", "best way", "kaun sa sahi",
  "सबसे सही रास्ता", "सबसे अच्छा रास्ता", "सबसे सस्ता रास्ता", "सबसे बढ़िया रास्ता", "कौन सा सही रहेगा", "क्या करना चाहिए",
];

/** "तो सबसे सही रास्ता क्या है?": the user wants the recommendation again. */
export function asksBestRoute(text: string): boolean {
  return has(text, BEST);
}
