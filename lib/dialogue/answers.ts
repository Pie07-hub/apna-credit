// Reading the answers to the short profile questions and the closing offer (Phase 4). Pure functions.

import { findNumbers, hasPhrase, normalise, tokenize } from "../nlu";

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
  if (/^\s*(हाँ|हां|haan|han|ji|जी|yes)\b/i.test(text)) return "ontime";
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
