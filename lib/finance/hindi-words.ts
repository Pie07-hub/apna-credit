// Hindi numbers 1 to 99 (brief Appendix A): Devanagari plus common Roman spellings.
// Used for TTS text (toHindiWords) and, after normalising, by the parser in lib/nlu.

export interface HindiNumber {
  n: number;
  /** Canonical Devanagari form first, then accepted variants. */
  deva: string[];
  roman: string[];
}

export const HINDI_NUMBERS: HindiNumber[] = [
  { n: 1, deva: ["एक"], roman: ["ek"] },
  { n: 2, deva: ["दो"], roman: ["do"] },
  { n: 3, deva: ["तीन"], roman: ["teen", "tin"] },
  { n: 4, deva: ["चार"], roman: ["char", "chaar"] },
  { n: 5, deva: ["पाँच", "पांच"], roman: ["panch", "paanch", "paach"] },
  { n: 6, deva: ["छह", "छः", "छै"], roman: ["chhah", "chhe", "che", "chah", "chha", "chhai"] },
  { n: 7, deva: ["सात"], roman: ["saat", "sat"] },
  { n: 8, deva: ["आठ"], roman: ["aath", "ath"] },
  { n: 9, deva: ["नौ"], roman: ["nau"] },
  { n: 10, deva: ["दस"], roman: ["das", "dus"] },
  { n: 11, deva: ["ग्यारह"], roman: ["gyarah", "gyara", "gyaarah"] },
  { n: 12, deva: ["बारह"], roman: ["barah", "baarah", "bara", "baara"] },
  { n: 13, deva: ["तेरह"], roman: ["terah", "tera"] },
  { n: 14, deva: ["चौदह"], roman: ["chaudah", "chauda"] },
  { n: 15, deva: ["पंद्रह", "पन्द्रह"], roman: ["pandrah", "pandra"] },
  { n: 16, deva: ["सोलह"], roman: ["solah", "sola"] },
  { n: 17, deva: ["सत्रह"], roman: ["satrah", "satra"] },
  { n: 18, deva: ["अठारह"], roman: ["atharah", "athara", "attharah"] },
  { n: 19, deva: ["उन्नीस"], roman: ["unnis", "unees", "unnees"] },
  { n: 20, deva: ["बीस"], roman: ["bees", "bis"] },
  { n: 21, deva: ["इक्कीस"], roman: ["ikkis", "ikkees"] },
  { n: 22, deva: ["बाईस"], roman: ["bais", "baees", "baais"] },
  { n: 23, deva: ["तेईस"], roman: ["teis", "teyis", "teees"] },
  { n: 24, deva: ["चौबीस"], roman: ["chaubis", "chaubees"] },
  { n: 25, deva: ["पच्चीस"], roman: ["pachchis", "pachis", "pachchees", "pachees"] },
  { n: 26, deva: ["छब्बीस"], roman: ["chhabbis", "chhabbees"] },
  { n: 27, deva: ["सत्ताईस"], roman: ["sattais", "sattaees"] },
  { n: 28, deva: ["अट्ठाईस"], roman: ["atthais", "athais"] },
  { n: 29, deva: ["उनतीस"], roman: ["untis", "untees"] },
  { n: 30, deva: ["तीस"], roman: ["tees", "tis"] },
  { n: 31, deva: ["इकतीस"], roman: ["iktis", "iktees"] },
  { n: 32, deva: ["बत्तीस"], roman: ["battis", "battees"] },
  { n: 33, deva: ["तैंतीस"], roman: ["taintis", "tentis"] },
  { n: 34, deva: ["चौंतीस"], roman: ["chauntis", "chautis"] },
  { n: 35, deva: ["पैंतीस"], roman: ["paintis", "pentis"] },
  { n: 36, deva: ["छत्तीस"], roman: ["chhattis", "chattis"] },
  { n: 37, deva: ["सैंतीस"], roman: ["saintis", "sentis"] },
  { n: 38, deva: ["अड़तीस"], roman: ["adtis", "artis", "adtees"] },
  { n: 39, deva: ["उनतालीस"], roman: ["untalis", "untalees"] },
  { n: 40, deva: ["चालीस"], roman: ["chalis", "chaalis", "chalees"] },
  { n: 41, deva: ["इकतालीस"], roman: ["iktalis"] },
  { n: 42, deva: ["बयालीस"], roman: ["bayalis"] },
  { n: 43, deva: ["तैंतालीस"], roman: ["taintalis"] },
  { n: 44, deva: ["चवालीस"], roman: ["chavalis", "chawalis"] },
  { n: 45, deva: ["पैंतालीस"], roman: ["paintalis"] },
  { n: 46, deva: ["छियालीस"], roman: ["chhiyalis"] },
  { n: 47, deva: ["सैंतालीस"], roman: ["saintalis"] },
  { n: 48, deva: ["अड़तालीस"], roman: ["adtalis"] },
  { n: 49, deva: ["उनचास"], roman: ["unchas"] },
  { n: 50, deva: ["पचास"], roman: ["pachas", "pachaas"] },
  { n: 51, deva: ["इक्यावन"], roman: ["ikyavan", "ikyaavan"] },
  { n: 52, deva: ["बावन"], roman: ["bavan", "baavan"] },
  { n: 53, deva: ["तिरपन"], roman: ["tirpan"] },
  { n: 54, deva: ["चौवन"], roman: ["chauvan"] },
  { n: 55, deva: ["पचपन"], roman: ["pachpan"] },
  { n: 56, deva: ["छप्पन"], roman: ["chhappan"] },
  { n: 57, deva: ["सत्तावन"], roman: ["sattavan"] },
  { n: 58, deva: ["अट्ठावन"], roman: ["atthavan"] },
  { n: 59, deva: ["उनसठ"], roman: ["unsath"] },
  { n: 60, deva: ["साठ"], roman: ["saath", "sath"] },
  { n: 61, deva: ["इकसठ"], roman: ["iksath"] },
  { n: 62, deva: ["बासठ"], roman: ["basath", "baasath"] },
  { n: 63, deva: ["तिरसठ"], roman: ["tirsath"] },
  { n: 64, deva: ["चौंसठ"], roman: ["chaunsath"] },
  { n: 65, deva: ["पैंसठ"], roman: ["painsath"] },
  { n: 66, deva: ["छियासठ"], roman: ["chhiyasath"] },
  { n: 67, deva: ["सड़सठ"], roman: ["sadsath"] },
  { n: 68, deva: ["अड़सठ"], roman: ["adsath"] },
  { n: 69, deva: ["उनहत्तर"], roman: ["unhattar"] },
  { n: 70, deva: ["सत्तर"], roman: ["sattar"] },
  { n: 71, deva: ["इकहत्तर"], roman: ["ikhattar", "ikahattar"] },
  { n: 72, deva: ["बहत्तर"], roman: ["bahattar"] },
  { n: 73, deva: ["तिहत्तर"], roman: ["tihattar"] },
  { n: 74, deva: ["चौहत्तर"], roman: ["chauhattar"] },
  { n: 75, deva: ["पचहत्तर"], roman: ["pachhattar", "pachattar"] },
  { n: 76, deva: ["छिहत्तर"], roman: ["chhihattar"] },
  { n: 77, deva: ["सतहत्तर"], roman: ["satattar", "sathattar"] },
  { n: 78, deva: ["अठहत्तर"], roman: ["athattar"] },
  { n: 79, deva: ["उन्यासी", "उनासी"], roman: ["unasi", "unyasi"] },
  { n: 80, deva: ["अस्सी"], roman: ["assi"] },
  { n: 81, deva: ["इक्यासी"], roman: ["ikyasi"] },
  { n: 82, deva: ["बयासी"], roman: ["bayasi"] },
  { n: 83, deva: ["तिरासी"], roman: ["tirasi"] },
  { n: 84, deva: ["चौरासी"], roman: ["chaurasi"] },
  { n: 85, deva: ["पचासी"], roman: ["pachasi"] },
  { n: 86, deva: ["छियासी"], roman: ["chhiyasi"] },
  { n: 87, deva: ["सत्तासी"], roman: ["sattasi"] },
  { n: 88, deva: ["अट्ठासी"], roman: ["atthasi"] },
  { n: 89, deva: ["नवासी"], roman: ["navasi"] },
  { n: 90, deva: ["नब्बे"], roman: ["nabbe"] },
  { n: 91, deva: ["इक्यानवे"], roman: ["ikyanve"] },
  { n: 92, deva: ["बानवे"], roman: ["banve"] },
  { n: 93, deva: ["तिरानवे"], roman: ["tiranve"] },
  { n: 94, deva: ["चौरानवे"], roman: ["chauranve"] },
  { n: 95, deva: ["पचानवे"], roman: ["pachanve"] },
  { n: 96, deva: ["छियानवे"], roman: ["chhiyanve"] },
  { n: 97, deva: ["सत्तानवे"], roman: ["sattanve"] },
  { n: 98, deva: ["अट्ठानवे"], roman: ["atthanve"] },
  { n: 99, deva: ["निन्यानवे"], roman: ["ninyanve"] },
];

export const MULTIPLIERS = {
  sau: { value: 100, deva: ["सौ"], roman: ["sau"] },
  hazaar: { value: 1_000, deva: ["हज़ार", "हजार"], roman: ["hazaar", "hajaar", "hazar", "hajar", "hazzar"] },
  lakh: { value: 1_00_000, deva: ["लाख"], roman: ["lakh", "lac", "lakhs"] },
  crore: { value: 1_00_00_000, deva: ["करोड़", "करोड"], roman: ["crore", "karod", "karor", "crores"] },
} as const;

const DEVA_BY_N: string[] = [];
for (const h of HINDI_NUMBERS) DEVA_BY_N[h.n] = h.deva[0];

/** Whole number to Hindi words for TTS: 8360 -> "आठ हज़ार तीन सौ साठ". */
export function toHindiWords(value: number): string {
  let n = Math.round(Math.abs(value));
  if (n === 0) return "शून्य";
  const parts: string[] = [];
  const crore = Math.floor(n / 1_00_00_000);
  n %= 1_00_00_000;
  const lakh = Math.floor(n / 1_00_000);
  n %= 1_00_000;
  const thousand = Math.floor(n / 1_000);
  n %= 1_000;
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  if (crore) parts.push(`${toHindiWords(crore)} करोड़`);
  if (lakh) parts.push(`${DEVA_BY_N[lakh]} लाख`);
  if (thousand) parts.push(`${DEVA_BY_N[thousand]} हज़ार`);
  if (hundred) parts.push(`${DEVA_BY_N[hundred]} सौ`);
  if (rest) parts.push(DEVA_BY_N[rest]);
  return (value < 0 ? "माइनस " : "") + parts.join(" ");
}
