// Intent detection (brief 5.4). Safety intents are checked first, then yes/no, then the doors.

import { findNumbers } from "./numbers";
import { hasPhrase, lexicon, tokenize } from "./normalise";
import { detectSensitive } from "./sensitive";

export type Intent =
  | "door_purana"
  | "door_naya"
  | "check_offer"
  | "give_loan"
  | "give_need"
  | "give_profile"
  | "yes"
  | "no"
  | "correction"
  | "repeat"
  | "explain_calc"
  | "share"
  | "goodbye"
  | "harassment"
  | "distress"
  | "sensitive_number"
  | "out_of_scope"
  | "unknown";

const YES = lexicon("haan", "han", "haa", "ha", "hanji", "ji", "sahi", "thik", "theek", "bilkul", "ok", "okay", "yes", "haanji", "हाँ", "हां", "हा", "जी", "सही", "ठीक", "बिल्कुल", "बिलकुल", "ओके");
const NO = lexicon("nahi", "nahin", "nai", "nhi", "na", "no", "nope", "galat", "ruko", "badlo", "नहीं", "नही", "ना", "गलत", "ग़लत", "रुको", "बदलो");
/** Words that may sit next to a yes or no without changing it. */
const FILLER = lexicon("hai", "karein", "kare", "karte", "he", "hain", "ji", "bataiye", "bataie", "batao", "bataen", "please", "shuru", "karen", "kariye", "karo", "bhai", "ye", "yah", "koi", "है", "हैं", "जी", "बताइए", "बताइये", "बताओ", "शुरू", "करें", "करिए", "कीजिए", "ये", "यह", "कोई");

const HARASSMENT = [
  "dhamki", "dhamka", "dhamkata", "dhamkate", "dhamka raha", "gali de", "gali deta", "gali dete", "galiyan", "galiya", "mar pit", "marpit", "mar peet", "pitai",
  "ghar aa gaye", "ghar a gaye", "ghar aaye", "contacts ko call", "contact ko call", "rishtedaro ko call", "photo viral", "viral kar", "badnam",
  "धमकी", "धमका", "धमकाता", "गाली", "गालियां", "मार पीट", "मारपीट", "पिटाई", "घर आ गए", "घर आ गये", "कॉन्टैक्ट्स को कॉल", "फोटो वायरल", "वायरल कर", "बदनाम",
];
const DISTRESS = [
  "mar jana", "mar jaun", "mar jaunga", "mar jaungi", "mar jaana", "jaan de dunga", "jaan de dungi", "jan de dunga", "jaan de du", "khudkushi", "suicide", "atmahatya",
  "jeena nahi", "jina nahi", "jeene ka mann nahi", "zindagi khatam",
  "मर जाना", "मर जाऊं", "मर जाऊंगा", "मर जाऊंगी", "जान दे दूंगा", "जान दे दूंगी", "खुदकुशी", "आत्महत्या", "जीना नहीं", "ज़िंदगी खत्म", "जिंदगी खत्म",
];
const OUT_OF_SCOPE = [
  "crypto", "bitcoin", "share market", "stock market", "sensex", "nifty", "mutual fund", "income tax", "tax", "gst", "itr", "trading",
  "dawai", "davai", "doctor", "bimari", "dard",
  "क्रिप्टो", "बिटकॉइन", "शेयर मार्केट", "शेयर बाजार", "स्टॉक मार्केट", "सेंसेक्स", "म्यूचुअल फंड", "इनकम टैक्स", "टैक्स", "जीएसटी", "दवाई", "डॉक्टर", "बीमारी",
];
const LOAN_TALK = [
  "loan", "karj", "karja", "byaj", "sud", "kist", "udhar", "paisa", "paise", "chahiye", "emi", "offer",
  "लोन", "कर्ज", "ब्याज", "सूद", "किस्त", "उधार", "पैसा", "पैसे", "चाहिए",
];
const REPEAT = ["phir se", "fir se", "dobara", "repeat", "kya bola", "kya kaha", "फिर से", "दोबारा", "क्या बोला", "क्या कहा"];
const EXPLAIN = ["kaise nikala", "kaise aaya", "hisab dikhao", "hisab samjhao", "samjhao", "explain", "कैसे निकाला", "कैसे आया", "हिसाब दिखाओ", "समझाओ", "समझाइए"];
const SHARE = ["share", "bhejo", "bhej do", "whatsapp", "शेयर", "भेजो", "भेज दो", "व्हाट्सएप"];
const GOODBYE = ["bas", "bas itna", "dhanyavad", "dhanyawad", "shukriya", "bye", "alvida", "band karo", "बस", "धन्यवाद", "शुक्रिया", "अलविदा", "बंद करो"];

function onlyFrom(tokens: { norm: string }[], main: Set<string>): boolean {
  if (!tokens.length) return false;
  let hit = false;
  for (const t of tokens) {
    if (main.has(t.norm)) hit = true;
    else if (!FILLER.has(t.norm)) return false;
  }
  return hit;
}

/** A plain yes: "haan", "haan ji", "sahi hai", "हाँ, बताइए". */
export function isYes(text: string): boolean {
  const tokens = tokenize(text);
  return onlyFrom(tokens, YES) && !tokens.some((t) => NO.has(t.norm));
}

/** A plain no: "nahi", "galat", "नहीं". */
export function isNo(text: string): boolean {
  return onlyFrom(tokenize(text), NO);
}

export interface IntentResult {
  intent: Intent;
  door?: "naya" | "purana";
}

/** The main intent of one user turn. Safety intents always win. */
export function detectIntent(text: string): IntentResult {
  const sens = detectSensitive(text);
  if (sens.found) return { intent: "sensitive_number" };
  const tokens = tokenize(text);
  const norm = tokens.map((t) => t.norm).join(" ");

  if (hasPhrase(norm, DISTRESS)) return { intent: "distress" };
  if (hasPhrase(norm, HARASSMENT)) return { intent: "harassment" };

  const loanTalk = hasPhrase(norm, LOAN_TALK);
  // Investments are out of scope even when "paisa" is in the sentence ("bitcoin mein paisa lagaun?").
  const shareMarket = hasPhrase(norm, [
    "share market", "shares", "stock market", "crypto", "bitcoin", "mutual fund", "sensex", "nifty", "trading",
    "शेयर मार्केट", "शेयर बाजार", "स्टॉक मार्केट", "क्रिप्टो", "बिटकॉइन", "म्यूचुअल फंड", "सेंसेक्स",
  ]);
  if (hasPhrase(norm, OUT_OF_SCOPE) && (!loanTalk || shareMarket)) return { intent: "out_of_scope" };

  const nums = findNumbers(tokens);
  if (tokens.length && NO.has(tokens[0].norm) && nums.length) return { intent: "correction" };
  if (hasPhrase(norm, ["galat", "badlo", "गलत", "बदलो"]) && nums.length) return { intent: "correction" };
  if (isYes(text)) return { intent: "yes" };
  if (isNo(text)) return { intent: "no" };

  if (hasPhrase(norm, REPEAT)) return { intent: "repeat" };
  if (hasPhrase(norm, EXPLAIN)) return { intent: "explain_calc" };
  if (!shareMarket && hasPhrase(norm, SHARE)) return { intent: "share" };

  const door = doorIntent(norm, nums.length > 0);
  if (door) return door;
  if (hasPhrase(norm, GOODBYE)) return { intent: "goodbye" };
  return { intent: nums.length ? "give_loan" : "unknown" };
}

const PURANA = ["liye the", "liya tha", "li thi", "le rakha", "chal raha", "chal rahi", "de chuka", "de chuki", "deta hun", "deti hun", "purana", "purane", "purani", "pehle se", "loan ka hisab", "loan hai", "loan chal", "लिए थे", "लिया था", "ले रखा", "चल रहा", "चल रही", "दे चुका", "दे चुकी", "देता हूं", "देती हूं", "पुराना", "पुराने", "पुरानी", "पहले से", "लोन का हिसाब", "लोन है", "लोन चल"];
const NAYA = ["chahiye", "chahie", "le lun", "le lu", "lena hai", "naya", "चाहिए", "चाहिये", "ले लूं", "ले लू", "लेना है", "नया",
  // Phase 5.3 (X1): a need is a new loan ("मुझे पैसों की ज़रूरत है").
  "zarurat", "jarurat", "zaroorat", "jaroorat", "ज़रूरत", "जरूरत", "need", "want", "i need", "looking for"];
/**
 * Phase 5.3 (X1): past-tense borrowing. "लिए" alone is also "for" ("दुकान के लिए"), so the door only
 * reads it as borrowing after an amount or a lender (see borrowedPast).
 */
const BORROWED = ["liya hai", "le liya", "loan liya", "udhar liya", "karz liya", "karza liya", "liye hain", "lia hai",
  "लिया है", "ले लिया", "लोन लिया", "उधार लिया", "कर्ज लिया", "कर्जा लिया", "लिए हैं",
  "took", "borrowed", "have taken", "i have a loan", "running loan", "taken a loan", "took a loan", "my loan", "my emi", "emi is", "emi of",
  "per month", "every month", "monthly", "daily", "every day", "per day"];

/** "बैंक से एक लाख लिए", "मैंने बीस हज़ार का लोन लिया है": a loan already taken (not "के लिए", "for"). */
export function borrowedPast(text: string): boolean {
  const tokens = tokenize(text);
  const norm = tokens.map((t) => t.norm).join(" ");
  if (hasPhrase(norm, BORROWED) || hasPhrase(norm, PURANA)) return true;
  return tokens.some((t, i) => LIYE.has(t.norm) && !FOR_BEFORE.has(tokens[i - 1]?.norm ?? ""));
}
const LIYE = lexicon("liye", "liya", "lie", "lia", "लिए", "लिया", "लिये", "ली");
const FOR_BEFORE = lexicon("ke", "ki", "keliye", "के", "की", "इसके", "उसके", "किसके", "जिसके");
const OFFER = ["de raha", "de rahi", "de rahe", "offer", "mil raha", "le lun", "le lu", "दे रहा", "दे रही", "दे रहे", "ऑफर", "मिल रहा", "ले लूं", "ले लू"];
const OFFER_LENDER = ["app", "finance", "bank", "nbfc", "ऐप", "एप", "फाइनेंस", "बैंक"];
const PROFILE = ["kamai", "kamata", "kamati", "kharcha", "kharch", "कमाई", "कमाता", "खर्च", "खर्चा"];

function doorIntent(norm: string, hasNumbers: boolean): IntentResult | undefined {
  const offer = hasPhrase(norm, OFFER) && hasPhrase(norm, OFFER_LENDER);
  const naya = hasPhrase(norm, NAYA) || offer;
  const purana = hasPhrase(norm, PURANA) || hasPhrase(norm, BORROWED);
  if (offer || (naya && hasPhrase(norm, ["le lun", "le lu", "ले लूं", "ले लू"]))) return { intent: "check_offer", door: "naya" };
  if (naya) return { intent: hasNumbers ? "give_need" : "door_naya", door: "naya" };
  if (purana) return { intent: hasNumbers ? "give_loan" : "door_purana", door: "purana" };
  if (hasNumbers && hasPhrase(norm, PROFILE)) return { intent: "give_profile" };
  return undefined;
}
