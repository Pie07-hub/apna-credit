// The conversation machine (brief 2.2, 5.5): a pure reducer, step(session, input) -> { session, replies }.
// It runs in the browser. It asks one question at a time, reads every money number back, and computes
// only after a clear "haan". COMPUTE calls the engine and the recommender, never an LLM.

import { analyseExistingLoan, DEFAULT_SAMPLE_RATE_PCT, balance, quotedRateToAnnual, roundDerivedTotal, tenureMonths, toDaily, type LoanTerms } from "../finance";
import {
  detectFrequency,
  borrowedPast,
  detectIntent,
  detectPurpose,
  extractSlots,
  findNumbers,
  tokenize,
  hasPhrase,
  isNo,
  isYes,
  normalise,
  normWord,
  type Door,
  type Extraction,
  type LoanSlots,
  type SlotKey as NluSlotKey,
} from "../nlu";
import { easiest, ltvFor, getOption, rank, refinance, type RankInput } from "../recommend";
import { getScheme, isBusinessScheme } from "../schemes";
import {
  asksBestRoute,
  isFragment,
  endsOpen,
  ownedAssets,
  takesBack,
  isCorrection,
  isWhyQuestion,
  negatedDoor,
  switchDoor,
  namedAssets,
  offTopic,
  parseAssetAnswer,
  parseEarningsAnswer,
  parsePeriod,
  parseYesNo,
  productQuestion,
  smallTalk,
  type Topic,
  asksNewUnit,
  asksSchemes,
  isBareAck,
  isDone,
  isGoodbyeOnly,
  isClearGoodbye,
  parseRating,
  isSkip,
  parseAssets,
  parseHistory,
  parseOnTime,
  parseScore,
  parseValue,
  saidMonthly,
} from "./answers";
import { allowedNumbers, digitCheck, numbersIn } from "./digit-check";
import { productAnswer, SCHEME_TOPICS } from "./products";
import { asksIfHuman, hasBannedPhrase, implausible, safetyCheck, tooHighTerms } from "./guardrails";
import { isNoiseText } from "./noise";
import { isQuestionTurn, matchGolden, mostlyEnglish, NO_ANSWER, type Golden, type LiveAnswer } from "./offscript";
import {
  T,
  confirmDoor1,
  confirmDoor2,
  door1Offer,
  ADVICE,
  door1Top,
  easeLine,
  door2Coach,
  door2Cost,
  door2Refinance,
  heardParts,
  explainDoor2,
  line,
  nextSteps,
  SHORT_ASK,
  type Line,
  type WhyTopic,
} from "./templates.hi";
import type { Ask, Card, Door1Result, Door2Result, Input, Phase, ProfileKey, Reply, SavedSummary, Session, SlotKey, StepResult } from "./types";

// ---------- session ----------

export function newSession(opts: { subtitles?: boolean; userName?: string; demo?: boolean } = {}): Session {
  return {
    ...(opts.demo ? { demo: true } : {}),
    phase: "HOME",
    slots: { loan: {}, need: {}, offer: {}, profile: {}, existing: [] },
    flags: { consent: false },
    repairs: {},
    history: [],
    subtitles: opts.subtitles ?? false,
    speaksAs: "m",
    userName: opts.userName,
  };
}

/** What "haan" was said to. COMPUTE runs only when the slots still match it. */
export function snapshot(s: Session): string {
  return JSON.stringify({ door: s.door, slots: s.slots });
}

// ---------- asks ----------

const NLU_EXPECTS: Partial<Record<Ask, NluSlotKey>> = {
  "loan.principal": "loan.principal",
  "loan.instalment": "loan.instalment",
  "loan.count": "loan.count",
  "loan.fees": "loan.fees",
  "need.amountPurpose": "need.amount",
  "need.amount": "need.amount",
  "existing.has": "loan.instalment",
  "existing.instalment": "loan.instalment",
  "offer.has": "offer.principal",
  "offer.principal": "offer.principal",
  "offer.instalment": "offer.instalment",
  "offer.count": "offer.count",
  "offer.fees": "offer.fees",
  "profile.earningsAndHousehold": "profile.earningsAndHousehold",
  "profile.dailyEarnings": "profile.dailyEarnings",
  "profile.dailyHouseholdSpend": "profile.dailyHouseholdSpend",
};

/** Numeric asks that can fall back to the keypad. */
const KEYPAD_SLOT: Partial<Record<Ask, SlotKey>> = {
  "loan.principal": "loan.principal",
  "loan.instalment": "loan.instalment",
  "loan.count": "loan.count",
  "need.amountPurpose": "need.amount",
  "need.amount": "need.amount",
  "existing.instalment": "existing.instalment",
  "offer.principal": "offer.principal",
  "offer.instalment": "offer.instalment",
  "offer.count": "offer.count",
  "profile.earningsAndHousehold": "profile.dailyEarnings",
  "profile.dailyEarnings": "profile.dailyEarnings",
  "profile.dailyHouseholdSpend": "profile.dailyHouseholdSpend",
};

const YES_NO = ["हाँ", "नहीं"];
const FREQ_CHIPS = ["रोज़", "हर हफ़्ते", "हर महीने"];
const SKIP_CHIP = "छोड़िए";
const OPEN_CHIPS = ["नया लोन चाहिए", "सरकारी योजनाएँ", "बस, धन्यवाद"];
/** At most this many profile questions in one call (Phase 4 A5). */
export const PROFILE_CAP = 5;
const CHIPS: Partial<Record<Ask, string[]>> = {
  consent: ["हाँ, शुरू करें", "नहीं"],
  door: ["नया लोन चाहिए", "पुराने लोन का हिसाब"],
  "loan.fees": ["कोई फ़ीस नहीं", "पता नहीं"],
  "offer.fees": ["कोई फ़ीस नहीं", "पता नहीं"],
  "loan.frequency": FREQ_CHIPS,
  "existing.frequency": [...FREQ_CHIPS, SKIP_CHIP],
  "offer.frequency": FREQ_CHIPS,
  "loan.quotedPeriod": ["महीने का", "साल का"],
  "need.purpose": ["दुकान या धंधे के लिए", "घर के काम के लिए"],
  "profile.businessType": ["दुकान है", "ठेला-रेहड़ी है", "कुछ और"],
  "existing.has": [...YES_NO, SKIP_CHIP],
  "existing.instalment": [SKIP_CHIP],
  "offer.has": YES_NO,
  "profile.earningsAndHousehold": [SKIP_CHIP],
  "profile.dailyEarnings": [SKIP_CHIP],
  "profile.dailyHouseholdSpend": [SKIP_CHIP],
  "profile.permission": ["हाँ, पूछिए", "अभी नहीं"],
  "profile.period": ["रोज़ का", "महीने का"],
  assets: ["सोना", "FD", "ज़मीन/मकान", "कुछ नहीं", SKIP_CHIP],
  "assets.which": ["सोना", "FD", "ज़मीन/मकान"],
  productOffer: ["हाँ, हिसाब लगाइए", "नहीं"],
  "assets.value": ["पता नहीं", SKIP_CHIP],
  "credit.history": ["हाँ, समय पर चुकाया", "हाँ, देर हुई थी", "कभी नहीं", SKIP_CHIP],
  "credit.ontime": ["हाँ, समय पर", "कभी देर हुई", SKIP_CHIP],
  "credit.score": ["750 से ऊपर", "650 से 750", "650 से कम", "पता नहीं"],
  howTo: ["हाँ, बताइए", "नहीं"],
  confirm: ["हाँ, सही है", "बदलो"],
  openOffer: OPEN_CHIPS,
  resume: ["हाँ, जारी रखें"],
};

function phaseFor(a: Ask): Phase | undefined {
  if (a.startsWith("loan.")) return "CAPTURE_LOAN";
  if (a.startsWith("need.")) return "CAPTURE_NEED";
  if (a.startsWith("existing.")) return "CAPTURE_EXISTING";
  if (a.startsWith("offer.")) return "CAPTURE_OFFER";
  if (a.startsWith("profile.") || a.startsWith("assets") || a.startsWith("credit.")) return "CAPTURE_PROFILE";
  return undefined;
}

function amountNeeded(s: Session): number | undefined {
  return s.slots.need.amount ?? s.slots.offer.principal;
}

function askLine(s: Session, a: Ask): Line {
  const loanF = s.slots.loan.frequency ?? "daily";
  const offerF = s.slots.offer.frequency ?? "monthly";
  switch (a) {
    case "consent": return T.consent();
    case "door": return T.door();
    case "loan.principal": return T.askLoanPrincipal();
    case "loan.instalment": return T.askInstalment("loan");
    case "loan.frequency":
    case "existing.frequency":
    case "offer.frequency": return T.askFrequency();
    case "loan.count": return T.askCount(loanF);
    case "loan.fees": return T.askLoanFees();
    case "loan.quotedPeriod": return T.askQuotedPeriod();
    case "need.amountPurpose": return T.askNeedAmountPurpose();
    case "need.amount": return T.askNeedAmount();
    case "need.purpose": return T.askNeedPurpose();
    case "profile.businessType": return T.askBusinessType();
    case "existing.has": return T.askExistingHas();
    case "existing.instalment": return T.askInstalment("existing");
    case "offer.has": return T.askOfferHas();
    case "offer.principal": return T.askOfferPrincipal();
    case "offer.instalment": return T.askInstalment("offer");
    case "offer.count": return T.askOfferCount(offerF);
    case "offer.fees": return T.askOfferFees();
    case "profile.earningsAndHousehold": return T.askProfile(asksStock(s));
    case "profile.dailyEarnings": return s.slots.profile.salaried ? T.askSalary() : T.askEarnings(asksStock(s));
    case "profile.dailyHouseholdSpend": return T.askHousehold();
    case "profile.permission": return T.askPermission(s.door === "purana");
    case "profile.period": return T.askPeriod(periodWhat(s));
    case "assets.which": return T.whichAssets(false);
    case "productOffer": return T.offerCalc();
    case "assets": return T.askAssets();
    case "assets.value": return T.askAssetValue(s.flags.valueKind ?? (s.slots.assets?.gold ? "gold" : "fd"));
    case "credit.history": return T.askHistory();
    case "credit.ontime": return T.askOnTime();
    case "credit.score": return T.askScore();
    case "confirm": return confirmLine(s);
    case "confirm.what": return T.confirmWhat();
    case "howTo": return T.howTo();
    case "openOffer": return T.whatAbout();
    case "resume": return T.redFlagResume();
    case "save": return T.askSave();
    case "feedback": return T.askFeedback();
    case "which": return s.loose !== undefined ? T.whichNumber(s.loose) : T.notUnderstood();
    case "check": return s.unsure?.prev !== undefined ? T.conflict(s.unsure.prev, s.unsure.heard) : s.unsure ? T.checkHeard(s.unsure.heard, COUNT_SLOTS.has(s.unsure.slot)) : T.notUnderstood();
  }
}

/** "₹30,000" or "₹30,000 और ₹15,000" for the period question. */
function periodWhat(s: Session): string {
  const p = s.pendingAmounts ?? {};
  const xs = [p.earnings, p.household].filter((x): x is number => x !== undefined).map((x) => `₹${x.toLocaleString("en-IN")}`);
  return xs.length === 2 ? `${xs[0]} और ${xs[1]},` : xs.length ? `${xs[0]},` : "ये";
}

/** Phase 5.3 (I-6): the old-loan path asks one question, so its reprompt says one. */
function simpleFor(s: Session, a: Ask): [string, string] | undefined {
  if (a === "profile.permission" && s.door === "purana") return ["एक सवाल पूछूँ? हाँ या नहीं।", "May I ask one question? Yes or no."];
  return SIMPLE[a];
}

/** Second try at a question: plainer words, with the chips (A2.2: never the same question twice running). */
const SIMPLE: Partial<Record<Ask, [string, string]>> = {
  door: ["नया loan चाहिए, या पुराने loan का हिसाब?", "A new loan, or your old loan's maths?"],
  "loan.principal": ["कुल कितने रुपये लिए थे? जैसे, बीस हज़ार।", "How many rupees did you borrow? For example, twenty thousand."],
  "loan.instalment": ["एक किस्त कितने रुपये की है?", "How many rupees is one instalment?"],
  "loan.count": ["कुल कितनी किस्तें हैं?", "How many instalments in all?"],
  "loan.fees": ["कोई fees कटी थी? हाँ या नहीं।", "Was any fee cut? Yes or no."],
  "offer.fees": ["कोई fees लगेगी? हाँ या नहीं।", "Is there a fee? Yes or no."],
  "need.amountPurpose": ["कितने रुपये चाहिए? जैसे, पचास हज़ार।", "How many rupees do you need? For example, fifty thousand."],
  "need.amount": ["कितने रुपये चाहिए? जैसे, पचास हज़ार।", "How many rupees do you need? For example, fifty thousand."],
  "need.purpose": ["दुकान के लिए, या घर के लिए?", "For the shop, or for home?"],
  "existing.has": ["कोई और loan चल रहा है? हाँ या नहीं।", "Any other loan running? Yes or no."],
  "offer.has": ["किसी ने loan देने को कहा है? हाँ या नहीं।", "Has anyone offered you a loan? Yes or no."],
  "profile.dailyEarnings": ["एक दिन में कितना कमाते हैं?", "How much do you earn in a day?"],
  "profile.dailyHouseholdSpend": ["घर पर रोज़ कितना खर्च होता है?", "How much does home cost you a day?"],
  "profile.period": ["रोज़ का, या महीने का?", "Per day, or per month?"],
  "profile.permission": ["चार-पाँच सवाल पूछूँ? हाँ या नहीं।", "May I ask four or five questions? Yes or no."],
  assets: ["सोना, FD, या ज़मीन-मकान में से कुछ है? नीचे से चुन भी सकते हैं।", "Any gold, FD, or land or house? You can pick below."],
  "credit.history": ["पहले कभी bank से loan लिया है? हाँ या नहीं।", "Ever borrowed from a bank? Yes or no."],
  "credit.score": ["CIBIL score पता है? नहीं पता तो 'पता नहीं' बोलिए।", "Do you know your CIBIL score? If not, say 'don't know'."],
  confirm: ["सब सही है तो 'हाँ' बोलिए, नहीं तो 'बदलो'।", "Say 'yes' if it's all right, or 'badlo' to change."],
};

function confirmLine(s: Session): Line {
  const first = !s.flags.readBackHelped;
  return s.door === "purana" ? confirmDoor2(s.slots.loan, s.speaksAs, first) : confirmDoor1(s.slots, amountNeeded(s) ?? 0, first);
}

// ---------- replies ----------

interface Ctx {
  s: Session;
  out: Reply[];
  /** Set when the rules could not read the answer to this question. */
  missed?: Ask;
  /** This turn answered a question, so a short acknowledgement may lead the next one. */
  answered?: boolean;
  /** A path was just picked: the acknowledgement for whatever is asked first. */
  lead?: (a: Ask) => Line;
  /** Phase 5.2 A3: an off-topic question no golden answer covered; the browser may fetch a live answer. */
  offScript?: boolean;
  /** Numbers quoted from our data files in this turn (product answers), allowed past the digit check. */
  allow?: number[];
}

/** Marks the turn as a miss, so the voice layer may try the optional LLM helper once. */
function miss(c: Ctx) {
  c.missed ??= c.s.ask;
}

function say(c: Ctx, l: Line, o: { cards?: Card[]; chips?: string[]; ask?: Ask; keypadFor?: SlotKey; expects?: SlotKey } = {}) {
  if (o.ask) c.s.ask = o.ask;
  const expects =
    o.expects ?? (o.ask === "existing.instalment" ? "existing.instalment" : o.ask ? NLU_EXPECTS[o.ask] : undefined);
  c.out.push({
    ...l,
    cards: o.cards ?? [],
    chips: o.chips ?? (o.ask ? CHIPS[o.ask] ?? [] : []),
    expects,
    keypadFor: o.keypadFor,
    state: c.s.phase,
  });
}

function slotChips(s: Session): Card {
  return { type: "slotChips", door: s.door!, loan: s.slots.loan, offer: s.slots.offer, need: s.slots.need, profile: s.slots.profile };
}

/** Ask a question. Capture asks carry the live slot chips. */
function ask(c: Ctx, a: Ask, prefix?: Line, short = false) {
  const p = phaseFor(a);
  if (p) c.s.phase = p;
  const q = (short && shortAsk(c.s, a)) || askLine(c.s, a);
  const l = prefix ? cat(prefix, q) : q;
  const cards: Card[] = [];
  if (p && c.s.door) cards.push(slotChips(c.s));
  if (a === "confirm") {
    cards.push({ type: "readBack", door: c.s.door!, slots: structuredClone(c.s.slots) });
    c.s.flags.readBackHelped = true;
  }
  if (a === "consent") cards.push({ type: "consent" });
  say(c, l, { ask: a, cards });
}

/** Say the current question again, optionally after a short line ("samajh nahi aaya"). */
function reask(c: Ctx, prefix?: Line, short = false) {
  const a = c.s.ask;
  if (c.s.repair) return askRepair(c, prefix);
  if (!a) {
    if (prefix) say(c, prefix);
    return;
  }
  ask(c, a, prefix, short);
}

/** Two lines as one, keeping each line's own speech (an English answer keeps its digits). */
function cat(a: Line, b: Line): Line {
  return { display: `${a.display} ${b.display}`, speak: `${a.speak} ${b.speak}`, en: `${a.en} ${b.en}` };
}

/** Phase 5.2 A3: the pending question in its short form, said after an off-script answer. */
function shortAsk(_s: Session, a: Ask): Line | undefined {
  const k = SHORT_ASK_OF[a];
  return k ? SHORT_ASK[k]() : undefined;
}

const SHORT_ASK_OF: Partial<Record<Ask, keyof typeof SHORT_ASK>> = {
  door: "door",
  "loan.principal": "principal",
  "loan.instalment": "instalment",
  "existing.instalment": "instalment",
  "offer.instalment": "instalment",
  "loan.frequency": "frequency",
  "existing.frequency": "frequency",
  "offer.frequency": "frequency",
  "loan.count": "count",
  "offer.count": "count",
  "loan.fees": "fees",
  "offer.fees": "fees",
  "need.amountPurpose": "amountPurpose",
  "need.amount": "amount",
  "need.purpose": "purpose",
  "offer.has": "offerHas",
  assets: "assets",
  confirm: "confirm",
};

function askRepair(c: Ctx, prefix?: Line) {
  const r = c.s.repair!;
  c.s.phase = "REPAIR";
  const misses = c.s.repairs[r.slot] ?? 0;
  if (misses >= 2) {
    const l = prefix ? cat(prefix, T.keypad()) : T.keypad();
    say(c, l, { keypadFor: r.slot, expects: r.slot });
    return;
  }
  if (r.kind === "low") {
    const low = T.repairLow();
    return say(c, prefix ? cat(prefix, low) : low, { chips: LOW_CHIPS });
  }
  const l = T.repair(r.value, r.frequency);
  say(c, prefix ? cat(prefix, l) : l, { expects: r.slot });
}

// ---------- slot updates ----------

/** The frequency already heard for the loan or offer, for "एक साल" style tenures. */
function knownFrequency(s: Session) {
  return s.door === "naya" ? (s.slots.offer?.frequency ?? s.slots.loan.frequency) : s.slots.loan.frequency;
}

function mergeTerms(target: LoanSlots, src: LoanSlots) {
  for (const [k, v] of Object.entries(src)) if (v !== undefined) (target as Record<string, unknown>)[k] = v;
  if (target.inHand !== undefined && target.principal !== undefined && target.fees === undefined && target.inHand <= target.principal) {
    target.fees = target.principal - target.inHand;
  }
}

// ---------- plausibility (Phase 4.2 C1) ----------

/** The numeric slots a turn can fill, by path. */
const NUM_KEYS = [
  "loan.principal", "loan.instalment", "loan.count", "offer.principal", "offer.instalment", "offer.count", "need.amount",
  "profile.dailyEarnings", "profile.dailyHouseholdSpend",
] as const;
type NumKey = (typeof NUM_KEYS)[number];
const COUNT_SLOTS = new Set<string>(["loan.count", "offer.count"]);

function getNum(s: Session, k: string): number | undefined {
  const [a, b] = k.split(".");
  return (s.slots as unknown as Record<string, Record<string, number | undefined>>)[a]?.[b];
}
function setNum(s: Session, k: string, v: number | undefined) {
  const [a, b] = k.split(".");
  const o = (s.slots as unknown as Record<string, Record<string, number | undefined>>)[a];
  if (!o) return;
  if (v === undefined) delete o[b];
  else o[b] = v;
}

/**
 * Plausible ranges. Outside them Sakshi checks ("₹1 सुना, सही है?") instead of storing:
 * an amount ₹500 to ₹50 lakh, an instalment below the amount, 1 to 1,500 instalments, earnings and
 * home spend ₹50 a day to ₹10 lakh a month.
 */
export function plausible(s: Session, key: string, v: number): boolean {
  switch (key) {
    case "loan.principal":
    case "offer.principal":
    case "need.amount":
      return v >= 500 && v <= 5_000_000;
    case "loan.instalment":
    case "offer.instalment": {
      const p = getNum(s, key.replace("instalment", "principal"));
      return v > 0 && (p === undefined || v < p);
    }
    case "loan.count":
    case "offer.count":
      return v >= 1 && v <= 1500;
    case "profile.dailyEarnings":
    case "profile.dailyHouseholdSpend":
      return v >= 50 && v <= 1_000_000 / 30 + 1;
    default:
      return true;
  }
}

/** Takes back any value this turn set outside its range, and holds the first one for a check. */
function screen(s: Session, before: Partial<Record<NumKey, number>>): boolean {
  let held = false;
  for (const k of NUM_KEYS) {
    const v = getNum(s, k);
    if (v === undefined || v === before[k] || plausible(s, k, v)) continue;
    setNum(s, k, before[k]);
    if (!s.unsure) {
      s.unsure = { slot: k, value: v, heard: v };
      held = true;
    }
  }
  return held;
}

function numbers(s: Session): Partial<Record<NumKey, number>> {
  const out: Partial<Record<NumKey, number>> = {};
  for (const k of NUM_KEYS) {
    const v = getNum(s, k);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Fold one parsed sentence into the session. Returns true if any slot changed. */
function absorb(s: Session, x: Extraction): boolean {
  const nums = numbers(s);
  const changed = fold(s, x);
  // Phase 4.4: an amount borrowed or needed is never replaced silently, except in answer to its own question.
  for (const k of ["loan.principal", "offer.principal", "need.amount"] as const) {
    const was = nums[k];
    const now = getNum(s, k);
    const own = s.ask === k || (k === "need.amount" && s.ask === "need.amountPurpose");
    if (was === undefined || now === undefined || now === was || own) continue;
    setNum(s, k, was);
    if (!s.unsure) s.unsure = { slot: k, value: now, heard: now, prev: was };
    return true;
  }
  return screen(s, nums) || changed;
}

function fold(s: Session, x: Extraction): boolean {
  const before = JSON.stringify(s.slots);
  const sl = s.slots;
  if (x.speaksAs) s.speaksAs = x.speaksAs;
  if (x.profile.businessType) sl.profile.businessType = x.profile.businessType;
  if (x.need.purpose) sl.need.purpose = x.need.purpose;

  if (s.door === "purana") {
    // Phase 4.5 stage lock: once the read-back is confirmed, nothing said later changes the loan or its lender.
    if (!s.confirmedSnapshot) mergeTerms(sl.loan, x.loan);
  } else {
    const a = s.ask;
    if (a === "existing.has" || a === "existing.instalment" || a === "existing.frequency") {
      const d = (sl.existingDraft ??= {});
      if (x.loan.instalment !== undefined) d.instalment = x.loan.instalment;
      if (x.loan.frequency) d.frequency = x.loan.frequency;
      if (x.loan.lenderName) d.lenderName = x.loan.lenderName;
      if (x.loan.lenderType) d.lenderType = x.loan.lenderType;
    } else if (!s.confirmedSnapshot) {
      mergeTerms(sl.offer, x.offer);
      // Offer terms said without an offer cue ("roz 300, sau din") still describe the offer in Door 1.
      if (x.loan.instalment !== undefined || x.loan.count !== undefined) mergeTerms(sl.offer, x.loan);
    }
    if (x.need.amount !== undefined) sl.need.amount = x.need.amount;
    if (x.profile.dailyEarnings !== undefined) sl.profile.dailyEarnings = x.profile.dailyEarnings;
    if (x.profile.dailyHouseholdSpend !== undefined) sl.profile.dailyHouseholdSpend = x.profile.dailyHouseholdSpend;
    if (x.urgencyDays !== undefined) sl.urgencyDays = x.urgencyDays;
    if (x.hasGold !== undefined) sl.hasGold = x.hasGold;
    if (asksNewUnit(x.text)) sl.newUnit = true;
  }
  // A finished draft becomes an existing loan.
  const d = sl.existingDraft;
  if (d?.instalment !== undefined && d.frequency) {
    sl.existing.push({ instalment: d.instalment, frequency: d.frequency, lenderName: d.lenderName, lenderType: d.lenderType, source: "asked" });
    delete sl.existingDraft;
  }
  return JSON.stringify(sl) !== before;
}

function setSlot(s: Session, slot: SlotKey, v: number) {
  const sl = s.slots;
  switch (slot) {
    case "loan.principal": sl.loan.principal = v; break;
    case "loan.instalment": sl.loan.instalment = v; break;
    case "loan.count": sl.loan.count = v; break;
    case "loan.fees": sl.loan.fees = v; break;
    case "offer.principal": sl.offer.principal = v; break;
    case "offer.instalment": sl.offer.instalment = v; break;
    case "offer.count": sl.offer.count = v; break;
    case "offer.fees": sl.offer.fees = v; break;
    case "need.amount": sl.need.amount = v; break;
    case "profile.dailyEarnings":
    case "profile.earningsAndHousehold": sl.profile.dailyEarnings = v; break;
    case "profile.dailyHouseholdSpend": sl.profile.dailyHouseholdSpend = v; break;
    case "urgencyDays": sl.urgencyDays = v; break;
    case "existing.instalment": {
      const e = [...sl.existing].reverse().find((x) => x.source === "asked");
      if (e) e.instalment = v;
      else (sl.existingDraft ??= {}).instalment = v;
      break;
    }
    case "loan.frequency": break;
  }
}

/** The value a repair answer gives for the slot under repair. */
function valueFor(x: Extraction, slot: SlotKey): number | undefined {
  switch (slot) {
    case "loan.principal": return x.loan.principal;
    case "loan.instalment":
    case "existing.instalment": return x.loan.instalment;
    case "loan.count": return x.loan.count;
    case "offer.principal": return x.offer.principal;
    case "offer.instalment": return x.offer.instalment;
    case "offer.count": return x.offer.count;
    case "need.amount": return x.need.amount;
    case "profile.dailyEarnings":
    case "profile.earningsAndHousehold": return x.profile.dailyEarnings;
    case "profile.dailyHouseholdSpend": return x.profile.dailyHouseholdSpend;
    default: return undefined;
  }
}

function nluSlot(slot: SlotKey): NluSlotKey {
  return slot === "existing.instalment" ? "loan.instalment" : slot;
}

// ---------- the flow ----------

const ACKS = ["जी।", "अच्छा।", "समझ गई।", "ठीक है।"];

/** A short "जी / अच्छा" on every other answer, picked from the turn number; never the same twice running. */
function autoAck(s: Session, force = false): Line | undefined {
  const turns = s.history.filter((t) => t.who === "user").length;
  if (turns % 2 !== 0 && !force) return undefined;
  let i = Math.floor(turns / 2) % ACKS.length;
  if (ACKS[i] === s.lastAck) i = (i + 1) % ACKS.length;
  s.lastAck = ACKS[i];
  return T.ackWord(ACKS[i]);
}

/** Asks the next question with the right lead-in. Profile answers are always acknowledged. */
function next(c: Ctx, a: Ask, ack?: Line) {
  const profile = !!PROFILE_KEY[a] || a === "credit.score";
  const prefix = ack ?? c.lead?.(a) ?? (c.answered && a !== "confirm" ? autoAck(c.s, profile && c.s.flags.profileOk) : undefined);
  if (c.s.misses?.ask !== a) c.s.misses = { ask: a, n: 0 };
  ask(c, a, prefix);
}

// ---------- the profile block (Phase 4 A5) ----------

function mayAsk(s: Session, key: ProfileKey): boolean {
  if (s.flags.skipped?.includes(key)) return false;
  const asked = s.flags.asked ?? [];
  return asked.includes(key) || asked.length < PROFILE_CAP;
}

/** Ask one profile question: counts toward the cap; the first needs the user's permission (A2.1). */
function askProfileQ(c: Ctx, key: ProfileKey, a: Ask, ack?: Line) {
  const f = c.s.flags;
  if (!f.profileOk) return askPermission(c, ack);
  f.asked ??= [];
  if (!f.asked.includes(key)) f.asked.push(key);
  next(c, a, ack);
}

function askPermission(c: Ctx, ack?: Line) {
  c.s.phase = "CAPTURE_PROFILE";
  next(c, "profile.permission", ack);
}

/** Gold or an FD that is known to cover the whole need: no reason to ask about the credit score. */
function securedCovers(s: Session): boolean {
  const amt = amountNeeded(s) ?? 0;
  const a = s.slots.assets;
  if (!a || !amt) return false;
  const fd = a.fdValue !== undefined && a.fdValue * (getOption("fd_loan_bank").ltv ?? 0) >= amt;
  const gold = a.goldValue !== undefined && a.goldValue * (ltvFor(getOption("gold_loan_bank"), amt) ?? 0) >= amt;
  return fd || gold;
}

const FORMAL = new Set(["bank", "nbfc"]);

/** The next profile question, or false when there is nothing (more) to ask. */
function profileBlock(c: Ctx, ack?: Line): boolean {
  const s = c.s;
  const sl = s.slots;
  if (s.flags.profileDeclined) return false;
  if (!sl.existing.length && !s.flags.existingNone && mayAsk(s, "existing")) {
    const d = sl.existingDraft;
    const a: Ask = !d ? "existing.has" : d.instalment === undefined ? "existing.instalment" : "existing.frequency";
    if (!d || d.instalment === undefined || !d.frequency) return askProfileQ(c, "existing", a, ack), true;
  }
  const p = sl.profile;
  if ((p.dailyEarnings === undefined || p.dailyHouseholdSpend === undefined) && mayAsk(s, "earnings")) {
    // One question per turn: earnings, then household spend (A2.1).
    const a: Ask = p.dailyEarnings === undefined ? "profile.dailyEarnings" : "profile.dailyHouseholdSpend";
    return askProfileQ(c, "earnings", a, ack), true;
  }
  // Check a number that looks wrong as soon as earnings are known, not after more questions.
  const odd = implausible(s);
  if (odd) {
    s.repairs[odd.slot] = (s.repairs[odd.slot] ?? 0) + 1;
    s.repair = odd;
    return askRepair(c), true;
  }
  if (!sl.assets && mayAsk(s, "assets")) return askProfileQ(c, "assets", "assets", ack), true;
  // Every asset named gets its value question, one at a time: gold first, then FD (Phase 4.2 C4).
  const as = sl.assets;
  const done = s.flags.valuesAsked ?? [];
  const kind = as?.gold && as.goldValue === undefined && !done.includes("gold") ? "gold" : as?.fd && as.fdValue === undefined && !done.includes("fd") ? "fd" : undefined;
  if (kind && mayAsk(s, "assetValue")) {
    s.flags.valuesAsked = [...done, kind];
    s.flags.valueKind = kind;
    return askProfileQ(c, "assetValue", "assets.value", ack), true;
  }
  const formalRunning = sl.existing.some((e) => e.lenderType && FORMAL.has(e.lenderType));
  if (sl.history === undefined && mayAsk(s, "history")) {
    return askProfileQ(c, "history", formalRunning ? "credit.ontime" : "credit.history", ack), true;
  }
  if ((sl.history === "ontime" || sl.history === "late") && sl.score === undefined && !securedCovers(s) && mayAsk(s, "score")) {
    return askProfileQ(c, "score", "credit.score", ack), true;
  }
  return false;
}

/** "X rupaye saikda" with a period, plus principal and tenure: the flat instalment it implies. */
function instalmentFromRate(l: LoanSlots): number | undefined {
  if (!l.quotedRate || l.principal === undefined || !l.frequency || l.count === undefined) return undefined;
  const r = quotedRateToAnnual(l.quotedRate.per100, l.quotedRate.period);
  if (!r.ok) return undefined;
  const months = tenureMonths(l.frequency, l.count);
  const interest = (l.principal * r.per100PerYear * months) / 1200;
  return Math.round((l.principal + interest) / l.count);
}

/** Ask the next missing thing, or repair, or read back. `ack` is said before the next question. */
function advance(c: Ctx, ack?: Line) {
  const s = c.s;
  const sl = s.slots;
  const flags = s.flags;
  if (s.unsure) return askCheck(c, ack);

  if (s.door === "purana") {
    const l = sl.loan;
    // Phase 5.3 (I-3): credit card dues get a short guard, not the loan maths, then the closing offer.
    if (l.lenderType === "card") {
      s.flags.cardGuarded = true;
      return offerHelp(c, ack ? cat(ack, T.cardGuard()) : T.cardGuard());
    }
    if (l.principal === undefined) return next(c, "loan.principal", ack);
    if (l.instalment === undefined && !l.quotedRate) return next(c, "loan.instalment", ack);
    if (l.quotedRate && !l.quotedRate.period) return next(c, "loan.quotedPeriod", ack);
    if (!l.frequency) return next(c, "loan.frequency", ack);
    if (l.count === undefined) return next(c, "loan.count", ack);
    if (l.instalment === undefined) l.instalment = instalmentFromRate(l);
    if (l.fees === undefined && !l.feesUnknown) {
      if (!flags.loanFeesAsked) {
        flags.loanFeesAsked = true;
        return next(c, "loan.fees", ack);
      }
      l.feesUnknown = true;
    }
  } else {
    const n = sl.need;
    const o = sl.offer;
    const amt = amountNeeded(s);
    if (amt === undefined && !n.purpose) return next(c, "need.amountPurpose", ack);
    if (amt === undefined) return next(c, "need.amount", ack);
    if (!n.purpose) return next(c, "need.purpose", ack);
    if (n.purpose === "business" && !sl.profile.businessType && amt <= 50000 && !flags.businessTypeAsked) {
      flags.businessTypeAsked = true;
      return next(c, "profile.businessType", ack);
    }
    const hasOffer = o.principal !== undefined || o.instalment !== undefined;
    if (!hasOffer && !flags.offerNone) return next(c, "offer.has", ack);
    if (hasOffer) {
      if (o.principal === undefined) return next(c, "offer.principal", ack);
      if (o.instalment === undefined) return next(c, "offer.instalment", ack);
      if (!o.frequency) return next(c, "offer.frequency", ack);
      if (o.count === undefined) return next(c, "offer.count", ack);
      if (o.fees === undefined && !o.feesUnknown) {
        if (!flags.offerFeesAsked) {
          flags.offerFeesAsked = true;
          return next(c, "offer.fees", ack);
        }
        o.feesUnknown = true;
      }
    }
    if (profileBlock(c, ack)) return;
  }

  const r = implausible(s);
  if (r) {
    s.repairs[r.slot] = (s.repairs[r.slot] ?? 0) + 1;
    s.repair = r;
    return askRepair(c);
  }
  delete s.repair;
  s.phase = "CONFIRM";
  // Finale A3: the sanity check runs before the read-back, so one "हाँ" settles it (no second read-back).
  const terms = s.door === "purana" ? s.slots.loan : s.slots.offer;
  if (!s.flags.sanityAsked && tooHighTerms(terms)) {
    s.flags.sanityAsked = true;
    ack = ack ? cat(ack, T.tooHigh()) : T.tooHigh();
  }
  next(c, "confirm", ack);
}

/** Earnings or home spend outside ₹50 a day to ₹10 lakh a month: hold the first for a check. */
function holdEarnings(s: Session, e?: number, h?: number, rawE?: number, rawH?: number): boolean {
  if (e !== undefined && !plausible(s, "profile.dailyEarnings", e)) s.unsure = { slot: "profile.dailyEarnings", value: e, heard: rawE ?? e };
  else if (h !== undefined && !plausible(s, "profile.dailyHouseholdSpend", h)) s.unsure = { slot: "profile.dailyHouseholdSpend", value: h, heard: rawH ?? h };
  else return false;
  // The other figure of the pair is kept.
  if (s.unsure.slot === "profile.dailyHouseholdSpend" && e !== undefined) s.slots.profile.dailyEarnings = e;
  else if (h !== undefined && plausible(s, "profile.dailyHouseholdSpend", h)) s.slots.profile.dailyHouseholdSpend = h;
  return true;
}

/** The result summary for "मेरे हिसाब": numbers and names only. */
export function savedSummary(s: Session): SavedSummary | undefined {
  const d2 = s.door === "purana" ? s.results?.door2 : undefined;
  if (d2) {
    return {
      door: "purana",
      principal: d2.terms.principal,
      instalment: d2.terms.instalment,
      frequency: d2.terms.frequency,
      count: d2.terms.count,
      per100Year: Math.round(d2.cost.nominalAnnualPct),
      recommendation: d2.refinance?.name_hi,
      recRatePct: d2.refinance?.ratePct,
      saving: d2.refinance ? Math.round(d2.refinance.saving) : undefined,
    };
  }
  const d1 = s.results?.door1 ?? (s.results?.door2 ? undefined : undefined);
  if (d1) {
    const o = d1.offerRow;
    return {
      door: "naya",
      amount: d1.input.amount,
      principal: o?.terms.principal,
      instalment: o?.terms.instalment,
      frequency: o?.terms.frequency,
      count: o?.terms.count,
      per100Year: o ? Math.round(o.cost.nominalAnnualPct) : undefined,
      recommendation: d1.top?.record.name_hi,
      recRatePct: d1.top?.ratePct,
      saving: o?.savingVsTop ? Math.round(o.savingVsTop.saving) : undefined,
    };
  }
  const any = s.results?.door2;
  return any ? { door: "purana", principal: any.terms.principal, instalment: any.terms.instalment, frequency: any.terms.frequency, count: any.terms.count, per100Year: Math.round(any.cost.nominalAnnualPct) } : undefined;
}

function onSave(c: Ctx, text: string) {
  const s = c.s;
  delete s.ask;
  const yes = (isYes(text) || parseYesNo(text) === "yes" || /सेव|save/i.test(text)) && !isNo(text);
  const sum = yes ? savedSummary(s) : undefined;
  if (sum) {
    say(c, T.saved());
    c.out[c.out.length - 1].save = sum;
  }
  farewell(c);
}

/** "₹1 सुना, सही है?": the value is not stored until the user says yes. */
function askCheck(c: Ctx, ack?: Line) {
  const s = c.s;
  const prefix = ack ?? c.lead?.("check");
  const q = askLine(s, "check");
  say(c, prefix ? line(`${prefix.display} ${q.display}`, `${prefix.en} ${q.en}`) : q, { ask: "check", chips: ["हाँ, सही है", "नहीं"] });
}

function onCheck(c: Ctx, text: string) {
  const s = c.s;
  const u = s.unsure!;
  delete s.unsure;
  if (u.prev !== undefined) {
    // "पहले ₹1,00,000 बताया था, अब ₹2,000 सुना। कौन सा सही है?"
    const said = valueFor(extractSlots(text, { expects: nluSlot(u.slot as SlotKey), door: s.door }), u.slot as SlotKey);
    const later = hasPhrase(normalise(text), ["dusra", "doosra", "baad wala", "ab wala", "naya", "दूसरा", "बाद वाला", "अब वाला", "नया", "अभी वाला"]);
    const v = said !== undefined && plausible(s, u.slot, said) ? said : later ? u.heard : u.prev;
    setNum(s, u.slot, v);
    c.answered = true;
    return advance(c);
  }
  const x = extractSlots(text, { expects: nluSlot(u.slot as SlotKey), door: s.door });
  const v = valueFor(x, u.slot as SlotKey);
  if (v !== undefined && v !== u.heard) {
    if (!plausible(s, u.slot, v)) {
      s.unsure = { slot: u.slot, value: v, heard: v };
      return askCheck(c);
    }
    setNum(s, u.slot, v);
    c.answered = true;
    return advance(c);
  }
  const yn = parseYesNo(text);
  if (isYes(text) || yn === "yes") {
    setNum(s, u.slot, u.value);
    c.answered = true;
    return advance(c);
  }
  // No, or anything unclear: say sorry and ask for it again. Never the same check twice.
  advance(c, T.misheard());
}

/** "मतलब?", "ऐसा नहीं कहा": drop what the last turn filled and ask for it again. */
function onCorrection(c: Ctx, text: string, prevSet: string[] | undefined) {
  const s = c.s;
  c.answered = false;
  if (s.unsure) {
    delete s.unsure;
    return advance(c, T.misheard());
  }
  // A bare "मतलब?" is about the last value only if Sakshi said it back or the user repeats it.
  const said = new Set([...(s.last ?? []).flatMap((r) => numbersIn(r.display)), ...numbersIn(text)]);
  const bare = /मतलब|matlab/i.test(text) && !/नहीं|nahi|गलत|galat/i.test(text);
  const drop = (prevSet ?? []).filter((k) => {
    const v = getNum(s, k);
    return v !== undefined && (!bare || said.has(v));
  });
  if (drop.length && s.door) {
    for (const k of drop) setNum(s, k, undefined);
    if (s.phase === "CONFIRM") s.phase = phaseFor(s.door === "purana" ? "loan.principal" : "need.amount")!;
    delete s.confirmedSnapshot;
    return advance(c, T.misheard());
  }
  const a = s.ask;
  const simple = a ? simpleFor(s, a) : undefined;
  if (a && simple) {
    const m = T.misheard();
    return say(c, line(`${m.display} ${simple[0]}`, `${m.en} ${simple[1]}`), { ask: a, chips: CHIPS[a] ?? [], keypadFor: KEYPAD_SLOT[a], expects: KEYPAD_SLOT[a] });
  }
  reask(c, T.misheard());
}

/** Which "why" line answers a question. */
function whyTopic(a: Ask): WhyTopic {
  if (a === "profile.permission") return "permission";
  if (a.startsWith("existing.")) return "existing";
  if (a === "profile.dailyHouseholdSpend") return "household";
  if (a === "profile.dailyEarnings" || a === "profile.earningsAndHousehold" || a === "profile.period") return "earnings";
  if (a === "assets" || a === "assets.which") return "assets";
  if (a === "assets.value") return "assetValue";
  if (a === "credit.history" || a === "credit.ontime") return "history";
  if (a === "credit.score") return "score";
  if (a.startsWith("loan.")) return "loan";
  if (a.startsWith("need.")) return "need";
  if (a.startsWith("offer.")) return "offer";
  if (a === "profile.businessType") return "work";
  return "general";
}

/** "सौ", "100", "100 रुपये": all a bare hundred, as speech-to-text writes a heard "सोना". */
function isBareSau(text: string): boolean {
  const toks = tokenize(text);
  return toks.length >= 1 && toks.length <= 2 && findNumbers(toks).length === 1 && findNumbers(toks)[0].value === 100 && findNumbers(toks)[0].end - findNumbers(toks)[0].start === toks.length;
}

/** "ये क्यों पूछ रही हो?": one line on why, then the same question again. Not a miss. */
function onWhy(c: Ctx) {
  c.answered = false;
  const a = c.s.ask!;
  const w = T.why(whyTopic(a));
  // The assets question already starts with its reason: after the why, ask it the short way.
  if (a === "assets") {
    const q = SIMPLE.assets!;
    return say(c, line(`${w.display} ${q[0]}`, `${w.en} ${q[1]}`), { ask: a });
  }
  reask(c, w);
}

/** Phase 4.2 C2: the other path, mid-call. Slots that belonged only to the old path are dropped. */
function onSwitch(c: Ctx, door: Door, text: string) {
  const s = c.s;
  delete s.flags.openStart;
  delete s.unsure;
  restart(s);
  chooseDoor(s, door);
  delete s.ask;
  const x = extractSlots(text, { door });
  delete x.door;
  absorb(s, x);
  c.answered = false;
  advance(c, T.switchTo(door));
}

/**
 * Phase 5.2 F1: the user said "हाँ" again after the sanity gate, so the numbers are what they mean.
 * Still no yearly percentage: only the engine's plain totals, then the closing offer. Before this a
 * second "हाँ" asked "क्या बदलना है?" again and again.
 */
function keptTooHigh(c: Ctx, cost: { cashReceived: number; totalRepay: number; totalInterest: number }) {
  delete c.s.flags.sanityAsked;
  c.allow = [...(c.allow ?? []), ...[cost.cashReceived, cost.totalRepay, cost.totalInterest].map(Math.round)];
  offerHelp(c, T.tooHighKept(cost.cashReceived, cost.totalRepay, cost.totalInterest));
}

/** "और क्या मदद कर सकती हूँ?" Nothing new starts until the user clearly asks for it. */
function offerHelp(c: Ctx, before?: Line) {
  const s = c.s;
  s.phase = "CLOSE";
  delete s.repair;
  const o = T.openOffer();
  say(c, before ? line(`${before.display} ${o.display}`, `${before.en} ${o.en}`) : o, { ask: "openOffer" });
}

function farewell(c: Ctx) {
  const s = c.s;
  // Phase 4.2 C7: after a result, offer once to keep it on this phone.
  if (s.results && !s.flags.saveAsked && !s.demo) {
    s.flags.saveAsked = true;
    s.phase = "CLOSE";
    return say(c, T.askSave(), { ask: "save", chips: ["हाँ, सेव करें", "नहीं"] });
  }
  // Finale F2: one rating question before goodbye, once per call.
  if (!s.flags.feedbackAsked && !s.demo) {
    s.flags.feedbackAsked = true;
    s.phase = "CLOSE";
    c.allow = [...(c.allow ?? []), 1, 5];
    return say(c, T.askFeedback(), { ask: "feedback", chips: FEEDBACK_CHIPS });
  }
  c.s.phase = "CLOSE";
  delete c.s.ask;
  say(c, T.goodbye());
  c.out[c.out.length - 1].endCall = true;
}

const FEEDBACK_CHIPS = ["1", "2", "3", "4", "5", "छोड़िए"];

/** Finale F2: a rating gets a thank-you, then goodbye. Skip, silence or anything else: goodbye. No re-ask. */
function onFeedback(c: Ctx, text: string) {
  delete c.s.ask;
  const n = parseRating(text);
  if (n !== undefined) {
    say(c, T.feedbackThanks());
    c.out[c.out.length - 1].feedback = n;
  }
  farewell(c);
}

// ---------- compute (engine only) ----------

function compute(c: Ctx): boolean {
  const s = c.s;
  if (!s.confirmedSnapshot || s.confirmedSnapshot !== snapshot(s)) return false;
  s.phase = "COMPUTE";
  if (s.door === "purana") computeDoor2(c);
  else computeDoor1(c);
  return true;
}

function computeDoor2(c: Ctx) {
  const s = c.s;
  const l = s.slots.loan;
  const terms: LoanTerms = {
    principal: l.principal!,
    fees: l.fees ?? 0,
    instalment: l.instalment!,
    frequency: l.frequency!,
    count: l.count!,
    paid: l.paid,
  };
  const a = analyseExistingLoan(terms);
  if (!a.ok && (s.repairs["loan.instalment"] ?? 0) >= 2) return lowGiveUp(c);
  if (!a.ok) {
    s.repairs["loan.instalment"] = (s.repairs["loan.instalment"] ?? 0) + 1;
    delete l.instalment;
    delete s.confirmedSnapshot;
    s.phase = "REPAIR";
    return say(c, T.negativeCost(), { ask: "loan.instalment" });
  }
  // Phase 4.4: a sanity gate before any verdict. Never show or say an absurd yearly cost.
  if (a.cost.nominalAnnualPct > 300 || a.cost.totalRepay / terms.principal > 4) {
    delete s.confirmedSnapshot;
    s.phase = "CONFIRM";
    if (!s.flags.sanityAsked) {
      s.flags.sanityAsked = true;
      return ask(c, "confirm", T.tooHigh());
    }
    return keptTooHigh(c, a.cost);
  }
  const b = a.balance;
  // An expensive loan gets the assets question and the cheapest switch: closing it early if days are
  // left, or "next time" if we don't know how much is left (Phase 4.1 A2.5).
  const coaching = !a.benchmark.isFair && (!b || b.remainingCount > 0) ? "refinance" : "finish";
  const result: Door2Result = { terms, cost: a.cost, benchmark: a.benchmark, balance: b, coaching, lenderName: l.lenderName };
  s.results = { ...s.results, door2: result };
  s.phase = "RESULT";
  say(c, door2Cost(result, s.speaksAs, s.userName), { cards: [{ type: "cost", result }] });
  const coach = door2Coach(result, s.speaksAs, s.slots.profile.businessType === "street_vendor");
  if (coaching === "finish") return offerHelp(c, coach);
  if (!s.slots.assets && mayAsk(s, "assets") && !s.flags.profileDeclined) {
    // Old-loan path: with permission, only the assets question, then the cheapest switch.
    say(c, coach);
    if (!s.flags.profileOk) return askPermission(c);
    s.flags.asked = [...new Set([...(s.flags.asked ?? []), "assets" as const])];
    return ask(c, "assets");
  }
  say(c, coach);
  switchAdvice(c);
}

/** Prices the cheapest switch with what the user has, then the closing offer. */
function switchAdvice(c: Ctx) {
  const s = c.s;
  const d2 = s.results!.door2!;
  const as = s.slots.assets;
  // Phase 5.3 (I-5): the Mudra tip only for a business; an unknown purpose gets the personal options or none.
  const business = s.slots.need.purpose === "business" || (s.slots.need.purpose === undefined && !!s.slots.profile.businessType);
  const t = d2.terms;
  // Unknown balance: price the same loan from the start, as advice for next time.
  const whole = !d2.balance;
  const bal = d2.balance ?? { remainingCount: t.count, remainingAmount: t.count * t.instalment, frequency: t.frequency, remainingDays: 0 };
  d2.refinance = refinance(t, bal, { hasFd: as?.fd, fdValue: as?.fdValue, hasGold: as?.gold ?? s.slots.hasGold, goldValue: as?.goldValue }, business);
  s.phase = "RESULT";
  const x = d2.refinance;
  const NAMES: Record<string, [string, string]> = {
    fd_loan_bank: ["FD पर लोन", "a loan against your FD"],
    gold_loan_bank: ["बैंक के गोल्ड लोन", "a bank gold loan"],
    mudra_shishu: ["बैंक के मुद्रा शिशु लोन", "a Mudra Shishu loan"],
    mudra_kishore: ["बैंक के मुद्रा किशोर लोन", "a Mudra Kishore loan"],
  };
  let r = door2Refinance(d2);
  if (whole) {
    const [hi, en] = x ? NAMES[x.optionId] ?? [x.name_hi, x.name_en] : ["", ""];
    r = x && x.saving >= 1 ? T.nextTimeSaving(hi, en, roundDerivedTotal(x.saving)) : T.askedRefinance();
    if (x) c.allow = [...(c.allow ?? []), roundDerivedTotal(x.saving)];
  }
  // Finale Part C: the Part B easiest-to-approve line, right after the cheapest switch. Not in the demo.
  if (x && !s.demo) {
    const input: RankInput = {
      amount: x.payoff,
      purpose: business ? "business" : "personal",
      businessType: s.slots.profile.businessType,
      hasFd: as?.fd,
      fdValue: as?.fdValue,
      hasGold: as?.gold ?? s.slots.hasGold,
      goldValue: as?.goldValue,
    };
    const easy = easiest(rank(input), input);
    if (easy) r = cat(r, easeLine(easy.option, easy.label, x.optionId));
  }
  if (s.flags.profileDeclined) r = line(`${r.display} ${T.laterMoreExact().display}`, `${r.en} ${T.laterMoreExact().en}`);
  const gold = d2.refinance?.optionId === "gold_loan_bank" ? T.goldLoss() : undefined;
  if (gold) r = cat(r, gold);
  // Phase 5.3 (I-6): land or a house gets one honest line, no rate.
  if (as?.property) r = cat(r, T.propertyHonest());
  offerHelp(c, r);
}

function computeDoor1(c: Ctx) {
  const s = c.s;
  const sl = s.slots;
  const o = sl.offer;
  const existingDaily = sl.existing.reduce((sum, e) => sum + toDaily(e.instalment, e.frequency), 0);
  const input: RankInput = {
    amount: amountNeeded(s)!,
    purpose: sl.need.purpose ?? "business",
    businessType: sl.profile.businessType,
    urgencyDays: sl.urgencyDays,
    hasGold: sl.assets ? sl.assets.gold || !!sl.hasGold : sl.hasGold,
    goldValue: sl.assets?.goldValue,
    hasFd: sl.assets?.fd,
    fdValue: sl.assets?.fdValue,
    hasProperty: sl.assets?.property,
    history: sl.history,
    score: sl.score,
    newUnit: sl.newUnit,
    // Without both numbers there is no affordability check, only cost.
    profile:
      sl.profile.dailyEarnings !== undefined && sl.profile.dailyHouseholdSpend !== undefined
        ? { dailyEarnings: sl.profile.dailyEarnings, dailyHousehold: sl.profile.dailyHouseholdSpend }
        : undefined,
    existingDaily,
  };
  if (o.principal !== undefined && o.instalment !== undefined && o.frequency && o.count !== undefined) {
    input.offer = { principal: o.principal, fees: o.fees ?? 0, instalment: o.instalment, frequency: o.frequency, count: o.count, lenderType: o.lenderType };
  }
  const d2 = s.results?.door2;
  if (d2 && (s.slots.loan.lenderType ?? "moneylender") === "moneylender") {
    input.informal = { ...d2.terms, paid: undefined, lenderName: d2.lenderName };
  }
  const r = rank(input);
  const result: Door1Result = {
    input,
    rank: r,
    offerRow: r.comparison.find((x) => x.kind === "offer"),
    top: r.options[0],
    existingDaily,
    existingName: sl.existing.length === 1 ? sl.existing[0].lenderName : undefined,
  };
  // Phase 4.4: the same sanity gate for an offer before it is compared.
  const oc = result.offerRow?.cost;
  if (oc && (oc.nominalAnnualPct > 300 || oc.totalRepay / result.offerRow!.terms.principal > 4)) {
    delete s.confirmedSnapshot;
    s.phase = "CONFIRM";
    if (!s.flags.sanityAsked) {
      s.flags.sanityAsked = true;
      return ask(c, "confirm", T.tooHigh());
    }
    return keptTooHigh(c, oc);
  }
  s.results = { ...s.results, door1: result };
  s.phase = "RESULT";

  if (result.offerRow) {
    const cards: Card[] = [{ type: "offer", row: result.offerRow, appRbiNote: r.notes.includes("app_rbi_list") }];
    if (result.offerRow.afford) {
      cards.push({
        type: "afford",
        afford: result.offerRow.afford,
        existingDaily,
        newDaily: result.offerRow.cost.dailyEquivalent,
        existingName: result.existingName,
      });
    }
    // Phase 5.3 (A7): the bank sample rate is named next to an expensive offer's cost.
    c.allow = [...(c.allow ?? []), DEFAULT_SAMPLE_RATE_PCT];
    say(c, door1Offer(result, !result.top), { cards });
  }

  const top = result.top;
  if (!top) {
    // Phase 5.3 (A6): never an empty options card. After an offer check the verdict already closed it.
    if (!result.offerRow) say(c, T.personalNoFormal(), { cards: [{ type: "note", kind: "personal_no_formal" }] });
    return offerHelp(c);
  }
  s.phase = "OPTIONS";
  const notes: Line[] = [];
  if (top.warnings.includes("gold_loss")) notes.push(T.goldLoss());
  if (top.subsidyPct > 0) notes.push(T.svanidhiSubsidy(top.subsidyPct));
  if (r.notes.includes("record_caveat")) {
    notes.push(T.recordCaveat());
    c.allow = [...(c.allow ?? []), top.record.rate_min, top.record.rate_max];
  }
  const extra: [(typeof r.notes)[number], () => Line][] = [
    ["build_history", T.buildHistory],
    ["secured_first", T.securedFirst],
    ["unsecured_ok", T.unsecuredOk],
    ["property_option", T.propertyOption],
    ["property_not_needed", T.propertyNotNeeded],
    ["pmegp", T.pmegp],
  ];
  for (const [n, t] of extra) if (r.notes.includes(n) && notes.length < 2) notes.push(t());
  if (s.flags.profileDeclined) notes.push(T.laterMoreExact());
  // Phase 5.3 (A7): after an offer check the advice line closes the cheaper option.
  if (result.offerRow) notes.push(ADVICE());
  // Finale F3: the easiest option to get approved, right after the cheapest. Not in the demo.
  const easy = s.demo ? undefined : easiest(r, input);
  if (!notes.length && !easy) return say(c, door1Top(result, true), { cards: [{ type: "options", rank: r, input }], ask: "howTo" });
  say(c, door1Top(result, false), { cards: [{ type: "options", rank: r, input }] });
  if (easy) say(c, easeLine(easy.option, easy.label, result.top!.id));
  const howTo = T.howTo();
  say(c, line([...notes.map((n) => n.display), howTo.display].join(" "), [...notes.map((n) => n.en), howTo.en].join(" ")), { ask: "howTo" });
}

// ---------- phase handlers ----------

const UNKNOWN_FEE = ["pata nahi", "pata nahin", "maloom nahi", "malum nahi", "yaad nahi", "पता नहीं", "मालूम नहीं", "याद नहीं"];
const RESUME = ["jari", "jaari", "aage", "chalo", "जारी", "आगे", "चलो"];

function startConsent(c: Ctx) {
  c.s.phase = "CONSENT";
  ask(c, "consent");
}

function chooseDoor(s: Session, door: Door) {
  s.door = door;
  s.phase = door === "purana" ? "CAPTURE_LOAN" : "CAPTURE_NEED";
}

/** Phase 4 A2: acknowledge the path; if the sentence already had numbers, acknowledge those instead. */
function pickPath(c: Ctx, door: Door) {
  const s = c.s;
  const [hi, en] = heardParts(door, s.slots);
  if (hi.length) {
    const heard = T.ackHeard(door === "purana" ? "जी हाँ, ज़रूर।" : "जी, ज़रूर।", hi, en);
    c.lead = () => heard;
  } else {
    const opening = door === "purana" ? T.ackPurana() : T.ackNaya();
    const first: Ask = door === "purana" ? "loan.principal" : "need.amountPurpose";
    const lead = door === "purana" ? T.leadPurana() : T.leadNaya();
    c.lead = (a) => (a === first ? line(`${opening.display} ${lead.display}`, `${opening.en} ${lead.en}`) : opening);
  }
  advance(c);
}

/** The schemes path: acknowledge, then ask what work they do. */
function schemesPath(c: Ctx) {
  const s = c.s;
  chooseDoor(s, "naya");
  s.slots.need.purpose = "business";
  s.flags.businessTypeAsked = true;
  const a = T.ackSchemes();
  const q = T.askWork();
  say(c, line(`${a.display} ${q.display}`, `${a.en} ${q.en}`), { ask: "profile.businessType", cards: [slotChips(s)] });
}

function onConsent(c: Ctx, text: string) {
  const s = c.s;
  if (isYes(text)) {
    s.flags.consent = true;
    if (s.pendingText) {
      const t = s.pendingText;
      delete s.pendingText;
      s.phase = "DOOR";
      return onDoor(c, t);
    }
    if (s.pendingDoor) {
      chooseDoor(s, s.pendingDoor);
      delete s.pendingDoor;
      return pickPath(c, s.door!);
    }
    s.phase = "DOOR";
    return ask(c, "door");
  }
  if (isNo(text)) {
    s.phase = "HOME";
    delete s.ask;
    return say(c, T.consentDeclined());
  }
  s.pendingText = text;
  reask(c);
}

function onDoor(c: Ctx, text: string) {
  const s = c.s;
  const x = extractSlots(text);
  let door = negatedDoor(text) ?? x.door ?? detectIntent(text).door;
  // A loan described with its terms and no door words is one already running.
  const described = x.loan.instalment !== undefined && x.loan.count !== undefined;
  if (!door && (described || x.loan.paid !== undefined || x.loan.lenderType === "moneylender")) door = "purana";
  // Phase 5.3 (X1): "बैंक से एक लाख लिए": past-tense borrowing with an amount or a lender is a running loan.
  const heard = x.loan.principal !== undefined || x.loan.lenderType !== undefined || x.loan.lenderName !== undefined;
  if (!door && heard && borrowedPast(text)) door = "purana";
  const numbers = x.loan.principal ?? x.loan.instalment ?? x.offer.principal ?? x.need.amount;
  if (numbers === undefined && door !== "purana" && asksSchemes(text)) return schemesPath(c);
  if (!door) return missReask(c);
  // Finale A3: "I want a loan of two lakh": on the new-loan door an amount is the need, not a running loan.
  if (door === "naya" && x.need.amount === undefined && x.loan.principal !== undefined && x.offer.principal === undefined) {
    x.need.amount = x.loan.principal;
    delete x.loan.principal;
  }
  chooseDoor(s, door);
  absorb(s, x);
  pickPath(c, door);
}

/** Demo line 5: acknowledge an instalment heard in this sentence. */
function ackFor(s: Session, x: Extraction): Line | undefined {
  const l = s.slots.loan;
  if (s.door === "purana" && x.loan.instalment !== undefined && l.frequency && l.count === undefined && s.lastAck !== "ठीक है।") {
    s.lastAck = "ठीक है।";
    return T.ackInstalment(l.instalment!, l.frequency);
  }
  return undefined;
}

const PROFILE_KEY: Partial<Record<Ask, ProfileKey>> = {
  "existing.has": "existing",
  "existing.instalment": "existing",
  "existing.frequency": "existing",
  "profile.earningsAndHousehold": "earnings",
  "profile.period": "earnings",
  "profile.dailyEarnings": "earnings",
  "profile.dailyHouseholdSpend": "earnings",
  assets: "assets",
  "assets.value": "assetValue",
  "credit.history": "history",
  "credit.ontime": "history",
  "credit.score": "score",
};

/** After a profile answer: on the old-loan path the one assets question leads straight to the advice. */
function afterProfile(c: Ctx) {
  const s = c.s;
  if (s.door === "purana" && s.results?.door2?.coaching === "refinance") return switchAdvice(c);
  advance(c, c.answered && s.flags.profileOk ? autoAck(s, true) : undefined);
}

/**
 * "मतलब हाँ, या नहीं?" once per question, then the plainer rephrase. Only after real words: an empty or
 * noise turn is a plain miss (Phase 5.1 C, the 30 Nov glitch after the profile permission question).
 */
function unclearYesNo(c: Ctx, text: string) {
  const s = c.s;
  if (isNoiseText(text)) return missReask(c);
  if (s.flags.yesNoAsked !== s.ask) {
    s.flags.yesNoAsked = s.ask;
    c.answered = false;
    miss(c);
    return say(c, T.meanYesNo(), { ask: s.ask, chips: s.ask ? CHIPS[s.ask] ?? ["हाँ", "नहीं"] : ["हाँ", "नहीं"] });
  }
  return missReask(c);
}

const findAmounts = (text: string) => numbersIn(text).length > 0;

/** "₹30,000 महीने की कमाई समझ गई।": say what was understood. */
function understood(e?: number, h?: number, per?: "daily" | "monthly", rawE?: number, rawH?: number): Line {
  const w = per === "monthly" ? "महीने" : "रोज़";
  const we = per === "monthly" ? "a month" : "a day";
  const parts: string[] = [];
  const en: string[] = [];
  const shownE = per === "monthly" ? rawE : e;
  const shownH = per === "monthly" ? rawH : h;
  if (e !== undefined) {
    parts.push(`${rupeesFor(shownE ?? e)} ${w} की कमाई`);
    en.push(`earnings ${rupeesFor(shownE ?? e)} ${we}`);
  }
  if (h !== undefined) {
    parts.push(`${rupeesFor(shownH ?? h)} ${w} का घर खर्च`);
    en.push(`home spend ${rupeesFor(shownH ?? h)} ${we}`);
  }
  return parts.length ? line(`${parts.join(" और ")}, समझ गई।`, `${en.join(" and ")}: got it.`) : T.thanksYes();
}
const rupeesFor = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * A miss: the first time "समझ नहीं पाई" with the question; the second, plainer words and chips; then the
 * offer to skip or type. Never the identical question twice in a row (A2.2).
 */
function missReask(c: Ctx) {
  const s = c.s;
  miss(c);
  c.answered = false;
  const a = s.ask;
  if (!a || s.repair) return reask(c, T.notUnderstood());
  const m = s.misses?.ask === a ? s.misses : { ask: a, n: 0 };
  m.n++;
  s.misses = m;
  const simple = simpleFor(s, a);
  if (m.n === 1 || !simple) return reask(c, T.notUnderstood());
  const l = line(simple[0], simple[1]);
  const skip = PROFILE_KEY[a] ? [SKIP_CHIP] : [];
  const chips = [...new Set([...(CHIPS[a] ?? []), ...skip])];
  const keypadFor = KEYPAD_SLOT[a];
  // From the fourth miss the two plainer forms alternate, so the same line never comes twice running (4.3).
  if (m.n === 2 || (m.n > 3 && m.n % 2 === 0)) return say(c, l, { ask: a, chips, keypadFor, expects: keypadFor });
  const cs = T.canSkip();
  return say(c, line(`${cs.display} ${l.display}`, `${cs.en} ${l.en}`), { ask: a, chips: [...new Set([...chips, SKIP_CHIP])], keypadFor, expects: keypadFor });
}

function onCapture(c: Ctx, text: string) {
  const s = c.s;
  const a = s.ask;
  const norm = normalise(text);
  // Full-sentence yes and no: "नहीं, अभी तक तो मैंने कहीं पे नहीं check करा।" is no (A2.2).
  const yn = parseYesNo(text);
  // A yes that carries numbers ("हाँ, रोज़ 2000 देता हूँ") is read for its numbers below.
  const yes = isYes(text) || (yn === "yes" && !findAmounts(text));
  const no = isNo(text) || yn === "no";
  c.answered = true;

  // A call from a Home card: the first answer is free text. Read it like a door answer.
  if (s.flags.openStart) {
    delete s.flags.openStart;
    const x = extractSlots(text, { door: s.door, frequency: knownFrequency(s), expects: a ? NLU_EXPECTS[a] : undefined });
    const door = x.door ?? s.door!;
    chooseDoor(s, door);
    delete s.ask;
    absorb(s, x);
    return pickPath(c, door);
  }

  // "छोड़िए / पता नहीं" on any profile question.
  const key = a ? PROFILE_KEY[a] : undefined;
  if (key && isSkip(text)) {
    // "पता नहीं" to the gold value still lets the FD value be asked.
    if (key !== "assetValue") s.flags.skipped = [...(s.flags.skipped ?? []), key];
    if (key === "existing") delete s.slots.existingDraft;
    if (key === "assets") s.slots.assets = { gold: !!s.slots.hasGold, fd: false, property: false };
    return afterProfile(c);
  }

  // Phase 5.2 B: "छोड़िए" to "किसी ने loan ऑफ़र किया है?" moves on, as the reprompt promises.
  if (a === "offer.has" && isSkip(text)) {
    s.flags.offerNone = true;
    return advance(c);
  }
  // Phase 5.2 B: "FD और सोना दोनों हैं" to "कोई और loan चल रहा है?" names assets (kept above), not a loan.
  const named = a === "existing.has" && !hasPhrase(norm, LOAN_WORDS) ? parseAssets(text) : undefined;
  if (named && (named.gold || named.fd || named.property)) {
    s.flags.existingNone = true;
    const as = (s.slots.assets ??= { gold: !!s.slots.hasGold, fd: false, property: false });
    if (named.gold) as.gold = true;
    if (named.fd) as.fd = true;
    if (named.property) as.property = true;
    return advance(c);
  }
  // A bare "जी" to a yes/no question is politeness, not an answer (Phase 4.3).
  if ((a === "offer.has" || a === "existing.has") && /^\s*(जी|ji)\s*[।.!]?\s*$/i.test(text)) return unclearYesNo(c, text);

  // Answers that are not numbers.
  switch (a) {
    case "profile.permission":
      // "बताओ कैसे मिलेगा?" means go ahead.
      if (yes || hasPhrase(norm, [normalise("batao"), normalise("bataiye"), normalise("बताओ"), normalise("बताइए"), normalise("कैसे मिलेगा"), normalise("kaise milega")])) {
        s.flags.profileOk = true;
        if (s.door === "purana" && s.results?.door2) {
          // "हाँ, एक FD पड़ी हुई है।": the assets came with the yes.
          if (s.slots.assets) return afterProfile(c);
          s.flags.asked = [...new Set([...(s.flags.asked ?? []), "assets" as const])];
          return ask(c, "assets", T.thanksYes());
        }
        return advance(c, T.thanksYes());
      }
      if (no || hasPhrase(norm, [normalise("abhi nahi"), normalise("अभी नहीं"), normalise("baad mein"), normalise("बाद में")])) {
        s.flags.profileDeclined = true;
        return afterProfile(c);
      }
      return unclearYesNo(c, text);
    case "profile.period": {
      const per = parsePeriod(text);
      const fresh = parseEarningsAnswer(text, "earnings");
      if (per) {
        const pend = s.pendingAmounts ?? {};
        const conv = (n?: number) => (n === undefined ? undefined : per === "monthly" ? Math.round(n / 30) : n);
        const e = conv(fresh.earnings ?? pend.earnings);
        const h = conv(fresh.household ?? pend.household);
        delete s.pendingAmounts;
        if (holdEarnings(s, e, h, fresh.earnings ?? pend.earnings, fresh.household ?? pend.household)) return advance(c);
        if (e !== undefined) s.slots.profile.dailyEarnings = e;
        if (h !== undefined) s.slots.profile.dailyHouseholdSpend = h;
        keepMonthly(s, per, e !== undefined ? fresh.earnings ?? pend.earnings : undefined, h !== undefined ? fresh.household ?? pend.household : undefined);
        c.allow = [...(c.allow ?? []), ...[fresh.earnings ?? pend.earnings, fresh.household ?? pend.household].filter((x): x is number => x !== undefined)];
        delete s.pendingAmounts;
        return advance(c, understood(e, h, per, fresh.earnings ?? pend.earnings, fresh.household ?? pend.household));
      }
      break;
    }
    case "profile.dailyEarnings":
    case "profile.dailyHouseholdSpend":
    case "profile.earningsAndHousehold": {
      // Clause by clause, so "कमाई ₹30,000 है और 15,000 घर का खर्च है" keeps both (A2.2).
      const got = parseEarningsAnswer(text, a === "profile.dailyHouseholdSpend" ? "household" : "earnings");
      // Phase 5.3 (X4): a salary is monthly unless they say otherwise.
      if (!got.period && (s.slots.profile.salaried || SALARY.test(text))) got.period = "monthly";
      if (got.earnings !== undefined || got.household !== undefined) {
        if (!got.period) {
          s.pendingAmounts = { ...s.pendingAmounts, ...(got.earnings !== undefined ? { earnings: got.earnings } : {}), ...(got.household !== undefined ? { household: got.household } : {}) };
          return next(c, "profile.period");
        }
        const conv = (n?: number) => (n === undefined ? undefined : got.period === "monthly" ? Math.round(n / 30) : n);
        const e = conv(got.earnings);
        const h = conv(got.household);
        if (holdEarnings(s, e, h, got.earnings, got.household)) return advance(c);
        if (e !== undefined) s.slots.profile.dailyEarnings = e;
        if (h !== undefined) s.slots.profile.dailyHouseholdSpend = h;
        keepMonthly(s, got.period, e !== undefined ? got.earnings : undefined, h !== undefined ? got.household : undefined);
        // The user's own monthly figures may be said back.
        c.allow = [...(c.allow ?? []), ...[got.earnings, got.household].filter((x): x is number => x !== undefined)];
        return advance(c, understood(e, h, got.period, got.earnings, got.household));
      }
      break;
    }
    case "assets.which": {
      const named = namedAssets(text);
      if (named.length) {
        s.slots.assets = { gold: named.includes("gold"), fd: named.includes("fd"), property: named.includes("property") };
        return afterProfile(c);
      }
      break;
    }
    case "loan.fees":
    case "offer.fees":
      if (hasPhrase(norm, UNKNOWN_FEE)) {
        (a === "loan.fees" ? s.slots.loan : s.slots.offer).feesUnknown = true;
        return advance(c);
      }
      // Phase 5.3 (X3): "हाँ", "हाँ, कटी थी" with no amount asks how much.
      if (!numbersIn(text).length && parseYesNo(text) === "yes") {
        c.answered = false;
        return say(c, T.howMuchFee(a === "offer.fees"), { ask: a, keypadFor: KEYPAD_SLOT[a], expects: KEYPAD_SLOT[a], chips: ["पता नहीं"] });
      }
      break;
    case "loan.quotedPeriod": {
      const q = s.slots.loan.quotedRate!;
      if (hasPhrase(norm, ["mahina", "mahine", "monthly", "महीना", "महीने"])) q.period = "month";
      else if (hasPhrase(norm, ["saal", "sal", "salana", "yearly", "साल", "सालाना"])) q.period = "year";
      else return (miss(c), reask(c, T.notUnderstood()));
      return advance(c);
    }
    case "loan.frequency":
    case "offer.frequency":
    case "existing.frequency": {
      const f = detectFrequency(text);
      if (f) {
        if (a === "loan.frequency") s.slots.loan.frequency = f;
        else if (a === "offer.frequency") s.slots.offer.frequency = f;
        else (s.slots.existingDraft ??= {}).frequency = f;
        absorb(s, extractSlots("", {}));
        return advance(c);
      }
      break;
    }
    case "existing.has":
      if (no) {
        s.flags.existingNone = true;
        return advance(c);
      }
      if (yes) {
        s.slots.existingDraft = {};
        return advance(c);
      }
      break;
    case "offer.has":
      if (no) {
        s.flags.offerNone = true;
        return advance(c);
      }
      if (yes) return next(c, "offer.principal");
      if (!extractSlots(text, { door: s.door }).offer.principal && !findAmounts(text)) return unclearYesNo(c, text);
      break;
    case "assets": {
      if (s.flags.goldCheck) {
        delete s.flags.goldCheck;
        const yn = parseYesNo(text);
        if (yn === "yes") {
          s.slots.assets = { gold: true, fd: false, property: false };
          return afterProfile(c);
        }
        if (yn === "no") return reask(c);
      }
      // Phase 5.2 F3: speech-to-text hears "सोना" as "सौ" or "100". Ask, never miss.
      if (isBareSau(text)) {
        s.flags.goldCheck = true;
        return say(c, T.goldCheck(), { ask: "assets" });
      }
      const prev = s.history.filter((t) => t.who === "user").at(-2)?.display;
      const ans = parseAssetAnswer(text, prev);
      if (ans?.kind === "which") return say(c, T.whichAssets(ans.count === 2), { ask: "assets.which" });
      const found = ans?.kind === "set" ? ans.assets : parseAssets(text);
      if (found) {
        s.slots.assets = found;
        // A value said with one asset belongs to it; with two, the value questions sort it out.
        const v = parseValue(text);
        const one = [found.gold, found.fd, found.property].filter(Boolean).length === 1;
        if (v !== undefined && one && found.fd) s.slots.assets.fdValue = v;
        else if (v !== undefined && one && found.gold) s.slots.assets.goldValue = v;
        return afterProfile(c);
      }
      return missReask(c);
    }
    case "assets.value": {
      const v = parseValue(text);
      const as = s.slots.assets!;
      if (v !== undefined) {
        if ((s.flags.valueKind ?? (as.gold ? "gold" : "fd")) === "fd") as.fdValue = v;
        else as.goldValue = v;
      }
      // Optional: a rough value or nothing, never asked twice.
      return afterProfile(c);
    }
    case "credit.history":
    case "credit.ontime": {
      // Phase 5.3 (X3): a bare "हाँ" to "पहले कभी loan लिया है?" asks whether it was repaid on time.
      if (a === "credit.history" && isYes(text)) {
        c.answered = false;
        return say(c, T.paidOnTime(), { ask: "credit.ontime", chips: CHIPS["credit.ontime"] ?? [] });
      }
      const h = a === "credit.ontime" ? parseOnTime(text) : parseHistory(text);
      if (h) {
        s.slots.history = h;
        return afterProfile(c);
      }
      return missReask(c);
    }
    case "credit.score": {
      const band = parseScore(text);
      if (band) {
        s.slots.score = band;
        return afterProfile(c);
      }
      // Phase 5.2 B: "हाँ" (I know it) asks for the band; "नहीं" (I don't) moves on without a score.
      const yn = parseYesNo(text);
      if (yn === "yes") {
        c.allow = [...(c.allow ?? []), 750, 650];
        return say(c, T.askScoreBand(), { ask: "credit.score" });
      }
      if (yn === "no") return afterProfile(c);
      return missReask(c);
    }
    case "need.purpose": {
      const p = detectPurpose(text) ?? (hasPhrase(norm, ["ghar", "घर"]) ? "personal" : undefined);
      if (p) {
        s.slots.need.purpose = p;
        return advance(c);
      }
      break;
    }
    case "profile.businessType": {
      const x = extractSlots(text);
      s.slots.profile.businessType = x.profile.businessType ?? "other";
      return advance(c);
    }
  }

  const x = extractSlots(text, { expects: a ? NLU_EXPECTS[a] : undefined, door: s.door, frequency: knownFrequency(s) });
  // Phase 4.4: the pending question decides. An amount said to the fees question is the fee, even with "लिए थे".
  if (a === "loan.fees" || a === "offer.fees") {
    const t = a === "loan.fees" ? x.loan : x.offer.principal !== undefined || x.offer.fees !== undefined ? x.offer : x.loan;
    if (t.fees === undefined && t.principal !== undefined) {
      t.fees = t.principal;
      delete t.principal;
    }
    if (a === "offer.fees" && t === x.loan && t.fees !== undefined) {
      x.offer.fees = t.fees;
      delete t.fees;
    }
  }
  // Earnings said per month are turned into a day.
  if (a?.startsWith("profile.") && saidMonthly(text)) {
    if (x.profile.dailyEarnings !== undefined) x.profile.dailyEarnings = Math.round(x.profile.dailyEarnings / 30);
    if (x.profile.dailyHouseholdSpend !== undefined) x.profile.dailyHouseholdSpend = Math.round(x.profile.dailyHouseholdSpend / 30);
  }
  if (absorb(s, x)) return advance(c, ackFor(s, x));

  // Nothing usable heard: plainer each time; numeric questions show the keypad from the second miss.
  const slot = a ? KEYPAD_SLOT[a] : undefined;
  if (slot) s.repairs[slot] = (s.repairs[slot] ?? 0) + 1;
  missReask(c);
}

const LOW_CHIPS = ["कुल रकम", "किस्त", "कितनी किस्तें"];

/** Phase 5.3 (X6): which of amount, instalment or count is wrong; that one is asked again. */
function onRepairLow(c: Ctx, text: string) {
  const s = c.s;
  const r = s.repair!;
  const pre = r.slot.split(".")[0] as "loan" | "offer";
  const n = normalise(text);
  const pick = hasPhrase(n, ["kitni kiste", "kitni kist", "kiste", "count", "कितनी किस्तें", "किस्तें", "कितने दिन", "कितने महीने", "महीने", "दिन"])
    ? "count"
    : hasPhrase(n, ["kist", "kisht", "emi", "installment", "किस्त", "क़िस्त"])
      ? "instalment"
      : hasPhrase(n, ["rakam", "kul", "amount", "liye", "paise", "रकम", "कुल", "लिए", "पैसे", "लोन"])
        ? "principal"
        : undefined;
  if (pick && !numbersIn(text).length && !findNumbers(tokenize(text)).length) {
    const terms = pre === "loan" ? s.slots.loan : s.slots.offer;
    delete terms[pick];
    s.repairs[r.slot] = (s.repairs[r.slot] ?? 0) + 1;
    delete s.repair;
    c.answered = false;
    return advance(c, T.ackWord("ठीक है।"));
  }
  // A corrected number in the same breath: "रोज़ 330", "बीस नहीं तीस हज़ार".
  const sw = notXButY(text);
  const key = sw && slotHolding(s, sw.a, sw.b);
  if (sw && key) setNum(s, key, sw.b);
  if ((sw && key) || applyCorrection(s, extractSlots(text, { door: s.door, frequency: knownFrequency(s) }))) {
    delete s.repair;
    return advance(c);
  }
  // A bare number is the slot under repair (the instalment), as before 5.3.
  const bare = bareNumber(text);
  if (bare !== undefined) {
    setSlot(s, r.slot, bare);
    delete s.repair;
    return advance(c);
  }
  s.repairs[r.slot] = (s.repairs[r.slot] ?? 0) + 1;
  miss(c);
  return askRepair(c, T.notUnderstood());
}

/** Finale A3: numbers that repay less than was received, held after two tries: stop honestly, no maths. */
function lowGiveUp(c: Ctx) {
  delete c.s.repair;
  delete c.s.confirmedSnapshot;
  offerHelp(c, T.lowGiveUp());
}

function onRepair(c: Ctx, text: string) {
  const s = c.s;
  const r = s.repair!;
  if (r.kind === "low" && !isYes(text)) return onRepairLow(c, text);
  if (isYes(text) && r.kind === "low") {
    // Finale A3: "हाँ" to "क्या गलत है?" is no answer, and those numbers cannot be computed. Never ask the
    // same thing again: first the instalment on the keypad, then an honest stop.
    if ((s.repairs[r.slot] ?? 0) >= 2) return lowGiveUp(c);
    s.repairs[r.slot] = 2;
    return askRepair(c);
  }
  if (isYes(text)) {
    // "Haan, do hazaar hi" keeps the number; it will not be raised again.
    s.repairs[r.slot] = 2;
    delete s.repair;
    return advance(c);
  }
  const x = extractSlots(text, { expects: nluSlot(r.slot), door: s.door, frequency: knownFrequency(s) });
  const v = valueFor(x, r.slot);
  if (v === undefined) {
    s.repairs[r.slot] = (s.repairs[r.slot] ?? 0) + 1;
    miss(c);
    return askRepair(c, T.notUnderstood());
  }
  setSlot(s, r.slot, v);
  delete s.repair;
  advance(c);
}

// ---------- Phase 5.3: secrets, "X नहीं, Y", taking back a result, salaried users ----------

const SALARY = /(नौकरी|\bnaukri\b|\bnaukari\b|\bsalary\b|सैलरी|तनख्वाह|तनख़्वाह|तनखा|\btankhwah\b|\btankha\b|वेतन|\bjob\b)/i;
const EARNINGS_ASKS = new Set<string>(["profile.earningsAndHousehold", "profile.dailyEarnings", "profile.period"]);

/** "माल का खर्च निकालकर" only for a business, never for a salary or a household need. */
function asksStock(s: Session): boolean {
  if (s.slots.profile.salaried) return false;
  return s.slots.need.purpose !== "personal";
}

/** Keep what was said per month so the read-back says it per month; a daily answer clears it. */
function keepMonthly(s: Session, per: "daily" | "monthly" | undefined, e?: number, h?: number) {
  const p = s.slots.profile;
  if (e !== undefined) {
    if (per === "monthly") p.monthlyEarnings = e;
    else delete p.monthlyEarnings;
  }
  if (h !== undefined) {
    if (per === "monthly") p.monthlyHouseholdSpend = h;
    else delete p.monthlyHouseholdSpend;
  }
}

const SECRET = /(\botp\b|ओटीपी|\bm?pin\b(?!\s*code)|(?<!\S)पिन(?!\s*कोड)|\bpass ?word\b|पासवर्ड|\bpasscode\b|\bcvv\b|सीवीवी)/i;
/** "OTP आया है, बता दूँ?", "PIN बता दूँ?", "पासवर्ड चाहिए क्या?", "CVV बताना है?". Not "पिन कोड". */
export function asksSecret(text: string): boolean {
  return SECRET.test(text);
}

const NOT_WORD = new Set(["nahi", "nahin", "nai", "nhi", "not", "no", "नहीं", "नही", "ना"].map((w) => normWord(w)));
const SWAP_FILLER = new Set(
  ["rupaye", "rupay", "rs", "balki", "but", "actually", "रुपये", "रुपए", "बल्कि", "din", "mahine", "hafte", "saal", "kist", "दिन", "महीने", "हफ्ते", "साल", "किस्त", "किस्तें"].map(
    (w) => normWord(w),
  ),
);

/** "बीस नहीं, तीस हज़ार" → a 20, b 30000, and the words after "नहीं" for when no slot holds a. */
export function notXButY(text: string): { a: number; b: number; rest: string } | undefined {
  const toks = tokenize(text);
  const sp = findNumbers(toks);
  for (let i = 0; i + 1 < sp.length; i++) {
    const gap = toks.slice(sp[i].end, sp[i + 1].start);
    if (!gap.length || gap.length > 3 || !gap.some((t) => NOT_WORD.has(t.norm))) continue;
    if (!gap.every((t) => NOT_WORD.has(t.norm) || SWAP_FILLER.has(t.norm))) continue;
    const parts = text.split(/नहीं|नही|\bnahi\b|\bnahin\b|\bnhi\b|\bnot\b/i);
    return { a: sp[i].value, b: sp[i + 1].value, rest: parts[parts.length - 1].replace(/^[\s,।.]+/, "") };
  }
  return undefined;
}

/** The slot that holds a: exactly, or "बीस नहीं तीस हज़ार" where a is said without its हज़ार. */
function slotHolding(s: Session, a: number, b: number): NumKey | undefined {
  const keys = NUM_KEYS.filter((k) => (s.door === "purana" ? !k.startsWith("offer.") && k !== "need.amount" : !k.startsWith("loan.")));
  const pending = s.ask && (NUM_KEYS as readonly string[]).includes(s.ask) ? (s.ask as NumKey) : undefined;
  const order = pending ? [pending, ...keys.filter((k) => k !== pending)] : keys;
  const exact = order.find((k) => getNum(s, k) === a);
  if (exact) return exact;
  if (a >= 1000 || b < 1000) return undefined;
  for (const m of [100, 1000, 100000, 10000000]) {
    const k = order.find((key) => !COUNT_SLOTS.has(key) && getNum(s, key) === a * m);
    if (k) return k;
  }
  return undefined;
}

/** Results of the current door. */
function doorResult(s: Session) {
  return s.door === "purana" ? s.results?.door2 : s.results?.door1;
}

/** Drop the current door's result and go back to the read-back (it recomputes on the next "हाँ"). */
function dropResult(s: Session) {
  if (s.results) s.results = s.door === "purana" ? { ...s.results, door2: undefined } : { ...s.results, door1: undefined };
  delete s.confirmedSnapshot;
  delete s.flags.sanityAsked;
}

function applySwap(c: Ctx, key: NumKey, b: number) {
  const s = c.s;
  setNum(s, key, b);
  delete s.confirmedSnapshot;
  const affectsResult = !key.startsWith("profile.") && !!doorResult(s);
  if (affectsResult) dropResult(s);
  if (s.phase === "CONFIRM" || affectsResult) {
    s.phase = "CONFIRM";
    return advance(c, T.ackWord("ठीक है।"));
  }
  advance(c, T.ackWord("ठीक है।"));
}

/** The last turn showed a result card. */
function justShowedResult(s: Session): boolean {
  return !!doorResult(s) && !!s.last?.some((r) => r.cards.some((cd) => cd.type === "cost" || cd.type === "offer" || cd.type === "afford" || cd.type === "options"));
}

const WRONG = /(गलत|ग़लत|\bgalat\b|\bghalat\b|\bwrong\b)/i;
const STOP_ONLY = new Set(
  ["ruko", "rukiye", "rukie", "ruk", "jao", "nahi", "nahin", "ek", "minute", "ji", "wait", "stop", "रुको", "रुकिए", "रुक", "जाओ", "नहीं", "नही", "एक", "मिनट", "जी"].map((w) => normWord(w)),
);
/**
 * "गलत है", "ये गलत है", "नंबर गलत है", "रुको, गलत", and "नहीं रुको" on its own. A "रुकिए" that leads into
 * something else ("रुकिए, gold loan के बारे में बताइए") is not a take-back.
 */
function takesBackResult(text: string): boolean {
  if (WRONG.test(text)) return true;
  const toks = tokenize(text);
  return toks.length > 0 && toks.some((t) => /^(ruk|रुक)/.test(t.norm)) && toks.every((t) => STOP_ONLY.has(t.norm));
}

function reopenReadback(c: Ctx, text: string) {
  const s = c.s;
  dropResult(s);
  s.phase = "CONFIRM";
  c.answered = false;
  // "गलत है, बीस नहीं तीस हज़ार": the fix in the same breath.
  const sw = notXButY(text);
  const key = sw && slotHolding(s, sw.a, sw.b);
  if (sw && key) {
    setNum(s, key, sw.b);
    return advance(c);
  }
  if (numbersIn(text).length && applyCorrection(s, extractSlots(text, { door: s.door }))) return advance(c);
  say(c, T.reopenWhat(), { ask: "confirm.what" });
}

function applyCorrection(s: Session, x: Extraction): boolean {
  const before = JSON.stringify(s.slots);
  if (s.door === "purana") {
    mergeTerms(s.slots.loan, x.loan);
  } else {
    const sl = s.slots;
    const e = sl.existing.find((y) => x.loan.lenderName && y.lenderName === x.loan.lenderName);
    if (e && x.loan.instalment !== undefined) e.instalment = x.loan.instalment;
    else mergeTerms(sl.offer, x.loan);
    mergeTerms(sl.offer, x.offer);
    if (x.need.amount !== undefined) sl.need.amount = x.need.amount;
    if (x.profile.dailyEarnings !== undefined) sl.profile.dailyEarnings = x.profile.dailyEarnings;
    if (x.profile.dailyHouseholdSpend !== undefined) sl.profile.dailyHouseholdSpend = x.profile.dailyHouseholdSpend;
  }
  return JSON.stringify(s.slots) !== before;
}

const CHANGE_WORD = /(बदलो|बदलिए|बदलना|\bbadlo\b|\bbadliye\b|\bbadalna\b|\bchange\b|गलत|ग़लत|\bgalat\b)/i;
type Field = "principal" | "instalment" | "count" | "paid" | "fees";
const FIELD_WORDS: [Field, string[]][] = [
  ["paid", ["de chuka", "de chuke", "bhar chuka", "दे चुका", "दे चुके", "दे चुकी", "भर चुका", "चुकाए", "paid"]],
  ["fees", ["fee", "fees", "phees", "फ़ीस", "फीस", "charge", "चार्ज"]],
  ["count", ["mahine", "mahina", "din", "hafte", "kitni kiste", "kiste", "saal", "महीने", "महीना", "दिन", "हफ्ते", "कितनी किस्तें", "किस्तें", "साल", "months", "days"]],
  ["instalment", ["kist", "kisht", "emi", "installment", "किस्त", "क़िस्त"]],
  ["principal", ["rakam", "liye", "paise", "amount", "loan amount", "रकम", "लिए", "पैसे"]],
];

/** "बदलो, महीने": a change word and one field name, no number. */
function fieldToChange(text: string): Field | undefined {
  if (!CHANGE_WORD.test(text) || numbersIn(text).length || findNumbers(tokenize(text)).length) return undefined;
  const n = normalise(text);
  return FIELD_WORDS.find(([, w]) => hasPhrase(n, w))?.[0];
}

function clearField(c: Ctx, f: Field) {
  const s = c.s;
  const terms = s.door === "purana" ? s.slots.loan : s.slots.offer;
  delete terms[f];
  if (f === "fees") {
    delete terms.feesUnknown;
    if (s.door === "purana") delete s.flags.loanFeesAsked;
    else delete s.flags.offerFeesAsked;
  }
  if (doorResult(s)) dropResult(s);
  delete s.confirmedSnapshot;
  if (s.phase === "CONFIRM" || s.phase === "RESULT" || s.phase === "OPTIONS" || s.phase === "CLOSE") s.phase = s.door === "purana" ? "CAPTURE_LOAN" : "CAPTURE_OFFER";
  c.answered = false;
  advance(c, T.ackWord("ठीक है।"));
}

function onConfirm(c: Ctx, text: string) {
  const s = c.s;
  const bare = bareNumber(text);
  if (bare !== undefined) return onBareNumber(c, bare);
  const intent = detectIntent(text).intent;
  if (intent === "yes" || (parseYesNo(text) === "yes" && !numbersIn(text).length && !extractSlots(text, { door: s.door }).unbound.length)) {
    s.confirmedSnapshot = snapshot(s);
    compute(c);
    return;
  }
  if (intent === "no") {
    return say(c, T.confirmWhat(), { ask: "confirm.what" });
  }
  // "nahi, 250 roz": change only that slot, then read everything back again.
  const x = extractSlots(text, { door: s.door });
  if (applyCorrection(s, x)) {
    delete s.confirmedSnapshot;
    return advance(c);
  }
  miss(c);
  reask(c, T.notUnderstood());
}

/** "₹7000." alone: one number and nothing else (currency words aside). */
function bareNumber(text: string): number | undefined {
  const tokens = tokenize(text);
  const spans = findNumbers(tokens);
  if (spans.length !== 1 || spans[0].start !== 0 || spans[0].end !== tokens.length) return undefined;
  return spans[0].value;
}

/** Phase 4.4: a number at the read-back confirms the slot it matches, or Sakshi asks what it is for. */
function onBareNumber(c: Ctx, v: number) {
  const s = c.s;
  const l = s.door === "purana" ? s.slots.loan : s.slots.offer;
  const r = rupeesFor(v);
  const match: [string, string] | undefined =
    l.instalment === v ? [`${r} की किस्त`, `${r} instalment`]
    : l.principal === v || (s.door !== "purana" && s.slots.need.amount === v) ? [`${r} लिए हुए पैसे`, `${r} borrowed`]
    : l.fees === v ? [`${r} फ़ीस`, `${r} fee`]
    : l.count === v ? [`${v} किस्तें`, `${v} instalments`]
    : undefined;
  if (match) {
    if (s.flags.matchedNumber === v) return ask(c, "confirm");
    s.flags.matchedNumber = v;
    return say(c, T.numberOk(match[0], match[1]), { ask: "confirm", chips: CHIPS.confirm });
  }
  s.loose = v;
  say(c, T.whichNumber(v), { ask: "which", chips: ["किस्त", "लिए हुए पैसे"] });
}

/** "किस्त" or "लिए हुए पैसे" after "₹7,000 किस चीज़ का?" Then the read-back again. */
function onWhich(c: Ctx, text: string) {
  const s = c.s;
  const v = s.loose!;
  delete s.loose;
  const n = normalise(text);
  const l = s.door === "purana" ? s.slots.loan : s.slots.offer;
  if (hasPhrase(n, ["kist", "kisht", "installment", "किस्त", "क़िस्त"])) l.instalment = v;
  else if (hasPhrase(n, ["liye", "paise", "loan", "लिए", "पैसे", "लोन"])) {
    if (s.door === "purana" || s.slots.offer.principal !== undefined) l.principal = v;
    else s.slots.need.amount = v;
  } else if (hasPhrase(n, ["fee", "fees", "फ़ीस", "फीस"])) l.fees = v;
  delete s.confirmedSnapshot;
  advance(c);
}

/** The old loan just checked counts as a running loan for the new one. */
function carryOldLoan(s: Session) {
  const d2 = s.results?.door2;
  if (d2 && (!d2.balance || d2.balance.remainingCount > 0) && !s.slots.existing.some((e) => e.source === "door2")) {
    s.slots.existing.push({
      instalment: d2.terms.instalment,
      frequency: d2.terms.frequency,
      lenderName: d2.lenderName,
      lenderType: s.slots.loan.lenderType,
      source: "door2",
    });
  }
}

function onHowTo(c: Ctx, text: string) {
  const s = c.s;
  const top = s.results?.door1?.top;
  if (isYes(text) && top) {
    s.phase = "NEXT_STEPS";
    say(c, nextSteps(top), { cards: [{ type: "nextSteps", option: top, schemeId: s.schemeId }] });
    return offerHelp(c);
  }
  if (isNo(text)) return offerHelp(c);
  miss(c);
  reask(c, T.notUnderstood());
}

/**
 * A new topic after a result: keep consent, earnings, loans, assets and history already known; clear the
 * rest. The profile-question count carries over, so the cap holds for the whole call.
 */
function restart(s: Session) {
  carryOldLoan(s);
  const old = s.slots;
  s.slots = { loan: {}, need: {}, offer: {}, profile: old.profile, existing: old.existing, assets: old.assets, history: old.history, score: old.score };
  const f = s.flags;
  s.flags = {
    consent: true,
    existingNone: f.existingNone,
    asked: f.asked,
    skipped: f.skipped,
    readBackHelped: f.readBackHelped,
    // Permission for the profile questions is asked once per call.
    profileOk: f.profileOk,
    profileDeclined: f.profileDeclined,
  };
  delete s.door;
  delete s.schemeId;
  delete s.confirmedSnapshot;
  delete s.repair;
  s.repairs = {};
  s.phase = "DOOR";
}

/** The closing offer. A new loan starts only when clearly asked for; "ठीक है" is not asking. */
function onOpenOffer(c: Ctx, text: string) {
  const s = c.s;
  if (isDone(text)) return farewell(c);
  if (isBareAck(text)) return say(c, T.whatAbout(), { ask: "openOffer" });
  const x = extractSlots(text);
  const intent = detectIntent(text).intent;
  const door = x.door ?? detectIntent(text).door;
  const numbers = x.loan.principal ?? x.loan.instalment ?? x.offer.principal ?? x.need.amount;
  if (numbers === undefined && door !== "purana" && asksSchemes(text)) {
    restart(s);
    return schemesPath(c);
  }
  const bankLoan = hasPhrase(normalise(text), [normalise("bank loan"), normalise("बैंक लोन"), normalise("bank लोन"), normalise("बैंक loan")]);
  const target: Door | undefined = door ?? (bankLoan || intent === "check_offer" || x.offer.principal !== undefined || x.need.amount !== undefined ? "naya" : undefined);
  if (!target) {
    miss(c);
    return say(c, line(`${T.notUnderstood().display} ${T.whatAbout().display}`, `${T.notUnderstood().en} ${T.whatAbout().en}`), { ask: "openOffer" });
  }
  restart(s);
  onDoorPicked(c, target, x);
}

function onDoorPicked(c: Ctx, door: Door, x: Extraction) {
  chooseDoor(c.s, door);
  delete c.s.ask;
  absorb(c.s, x);
  pickPath(c, door);
}

const CALL_START_CHIPS = ["नया लोन", "पुराना लोन", "सरकारी योजना"];
/** Phases where a slot question may be pending, so the global intents apply. */
const CALL_PHASES = new Set<Phase>(["CAPTURE_LOAN", "CAPTURE_NEED", "CAPTURE_PROFILE", "CAPTURE_EXISTING", "CAPTURE_OFFER", "CONFIRM", "REPAIR"]);

/**
 * Call start (design v4.1 A): Sakshi introduces herself, then asks the door's first question in the
 * same turn. From the Home call button there is no door yet, so she asks how she can help.
 */
function callStart(c: Ctx) {
  const first = c.out[0];
  if (!first) return;
  const intro = T.intro();
  // A Home card call: one opening that replaces the intro and the first question (no double "नमस्ते").
  const card = !c.s.schemeId && (c.s.ask === "need.amountPurpose" || c.s.ask === "loan.principal");
  if (card) {
    c.s.flags.openStart = true;
    const o = c.s.door === "purana" ? T.openPurana() : T.openNaya();
    c.out[0] = { ...first, ...o, chips: [] };
    return;
  }
  const q = c.s.ask === "door" ? T.howCanIHelp() : line(first.display, first.en);
  const l = line(`${intro.display} ${q.display}`, `${intro.en} ${q.en}`);
  c.out[0] = { ...first, ...l, chips: c.s.ask === "door" ? CALL_START_CHIPS : first.chips };
}

function onText(c: Ctx, raw: string, shown?: string, answer?: LiveAnswer | "fallback") {
  const s = c.s;
  const safety = safetyCheck(raw);
  let text = safety.redacted;
  s.history.push({ who: "user", display: shown === undefined ? text : safetyCheck(shown).redacted });

  if (safety.kind === "sensitive") return reask(c, T.sensitive());
  // Phase 5.3 (E2): an OTP, PIN, password or CVV question, at the door and at every ask.
  if (asksSecret(text) && s.phase !== "HOME") return reask(c, T.secretGuard());
  // Phase 5.3 (X4): "नौकरी करता हूँ" at the earnings question: a salary, asked per month.
  if (EARNINGS_ASKS.has(s.ask ?? "") && SALARY.test(text)) {
    s.slots.profile.salaried = true;
    if (!numbersIn(text).length && !findNumbers(tokenize(text)).length) {
      c.answered = false;
      return say(c, T.askSalary(), { ask: "profile.dailyEarnings", keypadFor: KEYPAD_SLOT["profile.dailyEarnings"], expects: KEYPAD_SLOT["profile.dailyEarnings"] });
    }
  }
  // Phase 5.2 A4: an English speaker gets English subtitles for the rest of the call.
  if (mostlyEnglish(raw)) {
    s.english = true;
    s.subtitles = true;
  }
  // Finale F2: the rating answer, and a clear goodbye at any question.
  if (s.ask === "feedback") return onFeedback(c, text);
  if (s.ask !== "save" && isClearGoodbye(text, s.ask === "openOffer" || !!s.results)) return farewell(c);
  // Phase 5.2 A3: the browser's second step for an off-script turn, with the checked live answer or the template.
  if (answer !== undefined && s.phase !== "HOME") return offScriptAnswer(c, answer === "fallback" ? undefined : answer);
  const d1 = s.results?.door1;
  const bestRoute = !!d1?.top && (s.ask === "howTo" || s.ask === "openOffer" || s.ask === "productOffer") && asksBestRoute(text);
  // Phase 5.2 A2: reviewed answers to the questions judges ask, before any rule or model.
  const golden = s.phase !== "HOME" && !bestRoute ? matchGolden(text) : undefined;
  if (safety.kind === "distress" || safety.kind === "harassment") {
    if (s.phase !== "DISTRESS" && s.phase !== "RED_FLAG") s.resume = { phase: s.phase, ask: s.ask };
    if (safety.kind === "distress") {
      s.phase = "DISTRESS";
      return say(c, T.distress(), { cards: [{ type: "safety", kind: "distress" }], ask: "resume" });
    }
    s.phase = "RED_FLAG";
    // Threats alone get the reviewed RBI answer (Q21). Violence or a visit home gets the 112 line.
    const pack = golden?.id === "harassment" && !VIOLENT.test(normalise(text));
    const g = pack ? offLine(s, golden.hi, golden.en) : T.redFlag();
    c.allow = [...(c.allow ?? []), ...numbersIn(`${g.display} ${g.en}`)];
    say(c, g, { cards: [{ type: "safety", kind: "red_flag" }] });
    if (pack) Object.assign(c.out[c.out.length - 1], { answerKind: "golden", answerId: golden.id });
    return say(c, T.redFlagResume(), { ask: "resume" });
  }
  if (golden) return onGolden(c, golden);
  if (asksIfHuman(text)) {
    if (s.ask) return reask(c, T.notHuman());
    return say(c, T.notHuman());
  }
  // "एक मिनट रुकिए": silence while waiting is not a miss.
  if (s.flags.waiting) {
    if (!text.trim()) return;
    delete s.flags.waiting;
  }
  if (s.ask === "save") return onSave(c, text);
  // Phase 4.4: "मैंने" alone is a start, not a miss.
  if (s.ask && s.ask !== "consent" && isFragment(text)) return say(c, T.goAhead(), { ask: s.ask, chips: CHIPS[s.ask] ?? [] });
  // "तो सबसे सही रास्ता क्या है?" after a new-loan result: the recommendation again, in two lines.
  if (bestRoute) return reask(c, door1Top(d1!, false));
  // Phase 4.3: after three reprompts, silence gets no new line. The question and chips stay on screen
  // and the mic keeps listening, instead of the same reprompt over and over.
  if (!text.trim() && s.ask && s.misses?.ask === s.ask && s.misses.n >= 3) return;
  // Phase 4.3: "30,000 रुपये कमाई है और।" stopped mid-sentence. Hold it and let them finish.
  if (s.partial !== undefined) {
    text = `${s.partial} ${text}`.trim();
    delete s.partial;
  } else if (s.ask && CALL_PHASES.has(s.phase) && endsOpen(text) && !isCorrection(text)) {
    s.partial = text;
    return say(c, T.goOn(), { ask: s.ask, chips: CHIPS[s.ask] ?? [] });
  }
  // Phase 4.2: global intents come before any slot is filled (also on a barge-in, which is a fresh turn).
  const prevSet = s.lastSet;
  delete s.lastSet;
  if (s.door && CALL_PHASES.has(s.phase)) {
    const existingQ = s.ask === "existing.has" || s.ask === "existing.instalment" || s.ask === "existing.frequency";
    const to = switchDoor(text, s.door, existingQ);
    if (to) return onSwitch(c, to, text);
  }
  // Phase 5.3 (I-1): "बदलो, महीने" clears that field and asks it again.
  if (s.door && (CALL_PHASES.has(s.phase) || s.results)) {
    const f = fieldToChange(text);
    if (f) return clearField(c, f);
  }
  // Phase 5.3 (C2): "गलत है", "नहीं रुको" right after a result reopen the read-back.
  if (s.door && justShowedResult(s) && takesBackResult(text)) return reopenReadback(c, text);
  // Phase 5.3 (C1): "बीस नहीं, तीस हज़ार" replaces the slot that holds the first number, at any question.
  if (s.door && (CALL_PHASES.has(s.phase) || s.results)) {
    const sw = notXButY(text);
    if (sw) {
      const key = slotHolding(s, sw.a, sw.b);
      if (key) return applySwap(c, key, sw.b);
      // No slot holds it yet: the number after "नहीं" is the answer.
      text = sw.rest;
    }
  }
  if (CALL_PHASES.has(s.phase) && s.ask !== "confirm.what" && isCorrection(text)) return onCorrection(c, text, prevSet);
  if ((CALL_PHASES.has(s.phase) || s.ask === "productOffer") && s.ask && isWhyQuestion(text)) return onWhy(c);
  // Phase 4.3: "कोई offer नहीं है मेरे पास" takes back the yes that led here.
  const a0 = s.ask;
  if (a0?.startsWith("offer.") && a0 !== "offer.has" && takesBack(text, "offer", a0 === "offer.principal")) {
    s.slots.offer = {};
    s.flags.offerNone = true;
    delete s.flags.offerFeesAsked;
    c.answered = false;
    return advance(c, T.noOffer());
  }
  if ((a0 === "existing.instalment" || a0 === "existing.frequency") && takesBack(text, "existing", true)) {
    delete s.slots.existingDraft;
    s.flags.existingNone = true;
    c.answered = false;
    return advance(c, T.ackWord("समझ गई।"));
  }
  // "मेरे पास एक FD भी है": add it to the assets already known (gold stays), in any turn.
  const owned = s.door && a0 !== "assets" && a0 !== "assets.which" ? ownedAssets(text) : [];
  if (owned.length) {
    const as = (s.slots.assets ??= { gold: !!s.slots.hasGold, fd: false, property: false });
    for (const k of owned) as[k] = true;
  }
  // Phase 5.2 B: "पचास-साठ हज़ार चाहिए" asks which; the pick replays the held turn with one amount.
  if (s.range) {
    const r = s.range;
    delete s.range;
    const pick = pickFromRange(text, r);
    if (pick !== undefined) text = r.text.replace(r.span, String(pick));
  } else if (s.ask && AMOUNT_ASKS.has(s.ask)) {
    const r = findRange(text);
    if (r) {
      s.range = r;
      c.allow = [...(c.allow ?? []), r.low, r.high];
      return say(c, T.whichOfTwo(r.low, r.high, s.ask === "loan.principal"), { ask: s.ask, chips: [rupeesText(r.low), rupeesText(r.high)] });
    }
  }
  // Phase 5.2 B: "बासठ दिन दे चुका हूँ, कितना बचा?" after an old-loan result.
  if (s.results?.door2 && s.door === "purana" && !s.repair && (asksLeft(text) || extractSlots(text).loan.paid !== undefined)) return onLeft(c, text);
  if (s.phase !== "CONSENT" && s.phase !== "HOME") {
    // Courtesy, product questions and anything off-topic, then back to the pending question (A2.3, A2.4).
    const st = smallTalk(text);
    if (st && !(st === "thanks" && (s.ask === "openOffer" || s.phase === "CLOSE"))) return onSmallTalk(c, st);
    const pq = productQuestion(text);
    if (pq) return onProduct(c, pq);
    if (safety.kind === "out_of_scope" || (offTopic(text) && !numbersIn(text).length)) {
      c.offScript = true;
      return backTo(c, T.offTopic());
    }
  } else if (safety.kind === "out_of_scope") {
    c.offScript = true;
    return say(c, T.outOfScope());
  }

  if (s.phase === "DISTRESS" || s.phase === "RED_FLAG") {
    const back = s.resume ?? { phase: "DOOR" as Phase, ask: "door" as Ask };
    delete s.resume;
    s.phase = back.phase;
    s.ask = back.ask;
    if (isYes(text) || hasPhrase(normalise(text), RESUME)) {
      if (s.phase === "HOME" || s.phase === "CONSENT") return startConsent(c);
      return reask(c);
    }
  }

  const intent = detectIntent(text).intent;
  if (isGoodbyeOnly(text) && s.ask !== "openOffer") return farewell(c);
  if (intent === "repeat" && s.last?.length) {
    c.out.push(...s.last);
    return;
  }
  if (intent === "share") return reask(c, T.share());
  if (intent === "explain_calc" && s.results) {
    const d2 = s.results.door2;
    return reask(c, d2 && s.door === "purana" ? explainDoor2(d2, s.speaksAs) : T.explainGeneric());
  }

  if (s.unsure) return onCheck(c, text);
  if (s.ask === "which") return onWhich(c, text);
  if (s.repair) return onRepair(c, text);
  if (s.ask === "productOffer") return onProductOffer(c, text);
  switch (s.phase) {
    case "HOME":
      s.pendingText = text;
      return startConsent(c);
    case "CONSENT": return onConsent(c, text);
    case "DOOR": return onDoor(c, text);
    case "CAPTURE_LOAN":
    case "CAPTURE_NEED":
    case "CAPTURE_PROFILE":
    case "CAPTURE_EXISTING":
    case "CAPTURE_OFFER": return onCapture(c, text);
    case "CONFIRM": return onConfirm(c, text);
    case "OPTIONS": return onHowTo(c, text);
    default: return onOpenOffer(c, text);
  }
}

// ---------- small talk and product questions (Phase 4.1) ----------

/** Questions after which the user is choosing what to talk about, not answering a slot. */
const OPEN_ASKS = new Set<Ask | undefined>([undefined, "door", "openOffer", "productOffer", "howTo"]);

/** Say a line, then the question that was pending; with nothing pending, invite a loan question. */
function backTo(c: Ctx, l: Line) {
  const s = c.s;
  if (!OPEN_ASKS.has(s.ask)) return reask(c, l);
  const t = s.ask === "door" ? T.door() : T.talkLoan();
  say(c, line(`${l.display} ${t.display}`, `${l.en} ${t.en}`), { ask: s.ask ?? "door", chips: s.ask === "door" || !s.ask ? CALL_START_CHIPS : CHIPS[s.ask] });
}

const LOAN_WORDS = ["loan", "लोन", "kist", "किस्त", "emi", "karj", "कर्ज", "कर्ज़", "udhar", "उधार"].map((w) => normalise(w));

// ---------- an amount said as a range (Phase 5.2 B) ----------

const AMOUNT_ASKS = new Set<Ask>(["need.amountPurpose", "need.amount", "loan.principal", "offer.principal"]);
const RANGE_UNITS: [RegExp, number][] = [
  [/^(हज़ार|हजार|hazar|hazaar|hajar|hajaar|thousand)$/i, 1000],
  [/^(लाख|lakh|lac|lakhs)$/i, 100000],
];
const rupeesText = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** "पचास-साठ हज़ार", "50-60 हज़ार", "एक-दो लाख": two small numbers joined, then one multiplier. */
function findRange(text: string): { low: number; high: number; text: string; span: string } | undefined {
  const m = text.match(/(\S+)\s*[-–—/]\s*(\S+)\s+(\S+)/u);
  if (!m) return undefined;
  const unit = RANGE_UNITS.find(([re]) => re.test(m[3].replace(/[।,.!?]+$/, "")))?.[1];
  if (!unit) return undefined;
  const a = findNumbers(tokenize(m[1]))[0]?.value;
  const b = findNumbers(tokenize(m[2]))[0]?.value;
  if (a === undefined || b === undefined || a >= b || b >= 100) return undefined;
  return { low: a * unit, high: b * unit, text, span: m[0] };
}

/** "साठ", "साठ हज़ार", "₹60,000", "पहला / दूसरा": the amount picked from the range. */
function pickFromRange(text: string, r: { low: number; high: number }): number | undefined {
  const n = findNumbers(tokenize(text))[0]?.value;
  if (n !== undefined) {
    if (n === r.low || n === r.high) return n;
    const unit = r.high >= 100000 && r.high % 100000 === 0 ? 100000 : 1000;
    if (n * unit === r.low || n * unit === r.high) return n * unit;
    return undefined;
  }
  if (hasPhrase(normalise(text), ["pehla", "पहला", "kam", "कम", "low"])) return r.low;
  if (hasPhrase(normalise(text), ["dusra", "दूसरा", "jyada", "ज़्यादा", "ज्यादा", "high"])) return r.high;
  return undefined;
}

// ---------- what is left on the old loan (Phase 5.2 B) ----------

const LEFT_WORDS = ["kitna bacha", "kitne bache", "kitna baki", "kitna bakki", "kitni baki", "how much left", "remaining", "कितना बचा", "कितने बचे", "कितना बाकी", "कितनी बाकी", "कितने बाकी"];
const asksLeft = (text: string) => hasPhrase(normalise(text), LEFT_WORDS.map((w) => normalise(w)));

/** The balance from the confirmed loan and the instalments paid, from the engine; else a clean "can't yet". */
function onLeft(c: Ctx, text: string) {
  const s = c.s;
  const d2 = s.results!.door2!;
  const paid = extractSlots(text).loan.paid ?? d2.terms.paid;
  if (paid === undefined || !Number.isInteger(paid) || paid < 0 || paid > d2.terms.count) return reask(c, T.cantLeft(d2.terms.frequency));
  const terms = { ...d2.terms, paid };
  const b = balance(terms)!;
  s.slots.loan.paid = paid;
  s.results = { ...s.results, door2: { ...d2, terms, balance: b } };
  reask(c, T.left(paid, b.remainingAmount, b.remainingCount, d2.terms.frequency));
}

// ---------- off-script answers (Phase 5.2 A) ----------

/** Harassment that is physical or at the door: 112 comes first. */
const VIOLENT = /(^| )(ghar a|ghar aa|घर आ|घर पर आ|mar ?pit|mar ?pit|marpit|मार ?पीट|पिटाई|pitai|mar d|मार द|hath utha|हाथ उठा)/;

/** An off-script answer: Hindi, or English for an English speaker (A4). English keeps its digits in speech. */
function offLine(s: Session, hi: string, en: string): Line {
  return s.english ? { display: en, speak: en, en } : line(hi, en);
}

function onGolden(c: Ctx, g: Golden) {
  if (g.id === "speak_english") c.s.subtitles = true;
  steerBack(c, offLine(c.s, g.hi, g.en), "golden", g.id);
}

function offScriptAnswer(c: Ctx, a?: LiveAnswer) {
  steerBack(c, a ? offLine(c.s, a.hi, a.en) : offLine(c.s, NO_ANSWER.hi, NO_ANSWER.en), a ? "live" : "fallback");
}

/** Say the answer, then the pending question in its short form (A3 steer back). */
function steerBack(c: Ctx, l: Line, kind: NonNullable<Reply["answerKind"]>, id?: string) {
  const s = c.s;
  const n = c.out.length;
  // The answer's numbers come from the knowledge pack (golden answers are reviewed; live ones checked).
  c.allow = [...(c.allow ?? []), ...numbersIn(`${l.display} ${l.en}`)];
  if (s.phase === "DISTRESS" || s.phase === "RED_FLAG") {
    say(c, l);
    say(c, T.redFlagResume(), { ask: "resume" });
  } else if (s.phase === "CONSENT") reask(c, l);
  else if (OPEN_ASKS.has(s.ask)) {
    const door = s.ask === "door" || !s.ask;
    say(c, cat(l, door ? T.shortDoor() : T.talkLoan()), { ask: s.ask ?? "door", chips: door ? CALL_START_CHIPS : CHIPS[s.ask!] });
  } else reask(c, l, true);
  for (const r of c.out.slice(n)) {
    r.answerKind = kind;
    if (id) r.answerId = id;
  }
}

function onSmallTalk(c: Ctx, st: NonNullable<ReturnType<typeof smallTalk>>) {
  const s = c.s;
  const open = OPEN_ASKS.has(s.ask);
  const keep = { ask: s.ask, chips: s.ask === "door" || !s.ask ? CALL_START_CHIPS : CHIPS[s.ask!] };
  switch (st) {
    case "how_are_you":
      return open ? say(c, T.fineThanksHelp(), keep) : reask(c, T.fineThanks());
    case "greeting": {
      const g = T.greetBack();
      return open ? say(c, line(`${g.display} ${T.howCanIHelp().display}`, `${g.en} ${T.howCanIHelp().en}`), keep) : reask(c, g);
    }
    case "thanks":
      return open ? say(c, T.welcome(), keep) : reask(c, T.welcome());
    case "who_are_you":
      return backTo(c, T.aboutMe());
    case "can_you_hear":
      return open ? say(c, T.listening(), keep) : reask(c, T.listening());
    case "slower": {
      const n = c.out.length;
      if (open) say(c, T.slower(), keep);
      else reask(c, T.slower());
      c.out[n].slower = true;
      return;
    }
    case "wait":
      s.flags.waiting = true;
      return say(c, T.waiting(), keep);
    case "abuse":
      return backTo(c, T.calm());
  }
}

function onProduct(c: Ctx, topics: Topic[] | "unknown") {
  const s = c.s;
  if (topics === "unknown") {
    c.offScript = true;
    return backTo(c, T.notInData());
  }
  // The same product asked again right after its answer: do not say it all again word for word.
  if (s.ask === "productOffer" && topics.length === 1 && s.productTopic === topics[0]) {
    const offer = topics[0] === "cibil" || topics[0] === "apr" ? T.offerCheck() : T.offerCalc();
    const j = T.ackWord("जी।");
    return say(c, line(`${j.display} ${offer.display}`, `${j.en} ${offer.en}`), { ask: "productOffer" });
  }
  const parts = topics.map(productAnswer);
  const ans = line(parts.map((p) => p.display).join(" "), parts.map((p) => p.en).join(" "));
  // Numbers quoted from our data files may pass the digit check.
  c.allow = [...(c.allow ?? []), ...numbersIn(`${ans.display} ${ans.en}`)];
  if (!OPEN_ASKS.has(s.ask)) {
    const b = T.backToIt();
    return reask(c, line(`${ans.display} ${b.display}`, `${ans.en} ${b.en}`));
  }
  s.productTopic = topics[0];
  const offer = topics[0] === "cibil" || topics[0] === "apr" ? T.offerCheck() : T.offerCalc();
  say(c, line(`${ans.display} ${offer.display}`, `${ans.en} ${offer.en}`), { ask: "productOffer" });
}

/** "आपके लिए इसका हिसाब लगाऊँ?" Yes starts the right path; anything else is read like the closing offer. */
function onProductOffer(c: Ctx, text: string) {
  const s = c.s;
  const yn = parseYesNo(text);
  const topic = s.productTopic as Topic | undefined;
  delete s.productTopic;
  if (yn === "yes" || isBareAck(text)) {
    restart(s);
    if (topic && SCHEME_TOPICS.includes(topic)) return schemesPath(c);
    chooseDoor(s, "naya");
    return pickPath(c, "naya");
  }
  if (yn === "no" || isDone(text)) return offerHelp(c);
  onOpenOffer(c, text);
}

// ---------- digit check and history ----------

function isDev(): boolean {
  return typeof process !== "undefined" && process.env?.NODE_ENV === "development";
}

/** Every reply goes through the digit check and the banned-phrase check before it is shown or spoken. */
function finalize(s: Session, replies: Reply[], extra: number[] = []): Reply[] {
  const allowed = allowedNumbers(s);
  for (const n of extra) allowed.add(n);
  return replies.map((r) => {
    const bad = [r.display, r.speak, r.en].flatMap((t) => digitCheck(t, allowed).bad);
    if (!bad.length && !hasBannedPhrase(`${r.display} ${r.en}`)) return r;
    if (isDev()) console.warn("[apna-credit] reply rejected by guardrails", { display: r.display, bad });
    return { ...r, ...T.safeGeneric() };
  });
}

// ---------- the reducer ----------

export function step(prev: Session, input: Input): StepResult {
  if (input.type === "reset") return { session: newSession({ subtitles: prev.subtitles }), replies: [] };
  const s = structuredClone(prev);
  const c: Ctx = { s, out: [] };
  let rejected: StepResult["rejected"];

  switch (input.type) {
    case "start": {
      const fresh = newSession({ subtitles: s.subtitles, userName: input.userName ?? s.userName, demo: s.demo });
      Object.assign(s, fresh);
      const scheme = getScheme(input.schemeId);
      if (scheme) {
        s.schemeId = scheme.id;
        if (isBusinessScheme(scheme.id)) s.slots.need.purpose = "business";
      }
      const door = scheme ? "naya" : input.door;
      if (input.consented) {
        s.flags.consent = true;
        if (door) {
          chooseDoor(s, door);
          advance(c);
        } else {
          s.phase = "DOOR";
          ask(c, "door");
        }
        callStart(c);
        break;
      }
      if (door) s.pendingDoor = door;
      startConsent(c);
      break;
    }
    case "door":
      if (!s.flags.consent) {
        s.pendingDoor = input.door;
        startConsent(c);
      } else {
        chooseDoor(s, input.door);
        advance(c);
      }
      break;
    case "text": {
      const before = numbers(s);
      onText(c, input.text, input.shown, input.answer);
      // A3: a question the rules could not place, with no number in it, may get a live answer.
      if (!input.answer && c.missed && !c.out.some((r) => r.answerKind) && isQuestionTurn(input.text) && !numbersIn(input.text).length && !findNumbers(tokenize(input.text)).length)
        c.offScript = true;
      const after = numbers(s);
      const set = NUM_KEYS.filter((k) => after[k] !== undefined && after[k] !== before[k]);
      if (set.length) s.lastSet = set;
      break;
    }
    case "yes":
      onText(c, "हाँ");
      break;
    case "no":
      onText(c, "नहीं");
      break;
    case "keypad":
      s.history.push({ who: "user", display: String(input.value) });
      setSlot(s, input.slot, input.value);
      // Never lower the count: the low-repayment check allows one more ask, and a keypad answer must not reopen it.
      s.repairs[input.slot] = Math.max(2, s.repairs[input.slot] ?? 0);
      delete s.repair;
      if (s.slots.existingDraft?.instalment !== undefined) absorb(s, extractSlots(""));
      advance(c);
      break;
    case "compute":
      if (!compute(c)) {
        rejected = "not_confirmed";
        if (s.phase === "CONFIRM") reask(c);
      }
      break;
  }

  const replies = finalize(s, c.out, c.allow);
  for (const r of replies) s.history.push({ who: "app", display: r.display, en: r.en });
  if (replies.length) s.last = replies;
  const offScript = c.offScript && input.type === "text" && !input.answer ? (true as const) : undefined;
  return { session: s, replies, rejected, missed: c.missed, ...(offScript ? { offScript } : {}) };
}

/** Run several inputs in order. Handy for demo mode and tests. */
export function run(session: Session, inputs: Input[]): { session: Session; replies: Reply[][] } {
  const all: Reply[][] = [];
  let s = session;
  for (const i of inputs) {
    const r = step(s, i);
    s = r.session;
    all.push(r.replies);
  }
  return { session: s, replies: all };
}
