// The conversation machine (brief 2.2, 5.5): a pure reducer, step(session, input) -> { session, replies }.
// It runs in the browser. It asks one question at a time, reads every money number back, and computes
// only after a clear "haan". COMPUTE calls the engine and the recommender, never an LLM.

import { analyseExistingLoan, quotedRateToAnnual, tenureMonths, toDaily, type LoanTerms } from "../finance";
import {
  detectFrequency,
  detectIntent,
  detectPurpose,
  extractSlots,
  hasPhrase,
  isNo,
  isYes,
  normalise,
  type Door,
  type Extraction,
  type LoanSlots,
  type SlotKey as NluSlotKey,
} from "../nlu";
import { rank, type RankInput } from "../recommend";
import { getScheme, isBusinessScheme } from "../schemes";
import { allowedNumbers, digitCheck } from "./digit-check";
import { asksIfHuman, hasBannedPhrase, implausible, safetyCheck } from "./guardrails";
import {
  T,
  confirmDoor1,
  confirmDoor2,
  door1Offer,
  door1Top,
  door2Coach,
  door2Cost,
  explainDoor2,
  line,
  nextSteps,
  type Line,
} from "./templates.hi";
import type { Ask, Card, Door1Result, Door2Result, Input, Phase, Reply, Session, SlotKey, StepResult } from "./types";

// ---------- session ----------

export function newSession(opts: { subtitles?: boolean; userName?: string } = {}): Session {
  return {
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
const CHIPS: Partial<Record<Ask, string[]>> = {
  consent: ["हाँ, शुरू करें", "नहीं"],
  door: ["नया लोन चाहिए", "पुराने लोन का हिसाब"],
  "loan.fees": ["कोई फ़ीस नहीं", "पता नहीं"],
  "offer.fees": ["कोई फ़ीस नहीं", "पता नहीं"],
  "loan.frequency": FREQ_CHIPS,
  "existing.frequency": FREQ_CHIPS,
  "offer.frequency": FREQ_CHIPS,
  "loan.quotedPeriod": ["महीने का", "साल का"],
  "need.purpose": ["दुकान या धंधे के लिए", "घर के काम के लिए"],
  "profile.businessType": ["दुकान है", "ठेला-रेहड़ी है"],
  "existing.has": YES_NO,
  "offer.has": YES_NO,
  hasGold: YES_NO,
  bridge: ["हाँ, नया पैसा भी चाहिए", "बस, धन्यवाद"],
  howTo: ["हाँ, बताइए", "नहीं"],
  confirm: ["हाँ, सही है", "बदलो"],
  anythingElse: ["शेयर करें", "नया हिसाब", "बस, धन्यवाद"],
  resume: ["हाँ, जारी रखें"],
};

function phaseFor(a: Ask): Phase | undefined {
  if (a.startsWith("loan.")) return "CAPTURE_LOAN";
  if (a.startsWith("need.")) return "CAPTURE_NEED";
  if (a.startsWith("existing.")) return "CAPTURE_EXISTING";
  if (a.startsWith("offer.")) return "CAPTURE_OFFER";
  if (a.startsWith("profile.") || a === "hasGold") return "CAPTURE_PROFILE";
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
    case "profile.earningsAndHousehold": return T.askProfile();
    case "profile.dailyEarnings": return T.askEarnings();
    case "profile.dailyHouseholdSpend": return T.askHousehold();
    case "hasGold": return T.askGold();
    case "confirm": return confirmLine(s);
    case "confirm.what": return T.confirmWhat();
    case "bridge": return T.bridge();
    case "howTo": return T.howTo();
    case "anythingElse": return T.anythingElse();
    case "resume": return T.redFlagResume();
  }
}

function confirmLine(s: Session): Line {
  return s.door === "purana" ? confirmDoor2(s.slots.loan, s.speaksAs) : confirmDoor1(s.slots, amountNeeded(s) ?? 0);
}

// ---------- replies ----------

interface Ctx {
  s: Session;
  out: Reply[];
  /** Set when the rules could not read the answer to this question. */
  missed?: Ask;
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
function ask(c: Ctx, a: Ask, prefix?: Line) {
  const p = phaseFor(a);
  if (p) c.s.phase = p;
  const q = askLine(c.s, a);
  const l = prefix ? line(`${prefix.display} ${q.display}`, `${prefix.en} ${q.en}`) : q;
  const cards: Card[] = [];
  if (p && c.s.door) cards.push(slotChips(c.s));
  if (a === "confirm") cards.push({ type: "readBack", door: c.s.door!, slots: structuredClone(c.s.slots) });
  if (a === "consent") cards.push({ type: "consent" });
  say(c, l, { ask: a, cards });
}

/** Say the current question again, optionally after a short line ("samajh nahi aaya"). */
function reask(c: Ctx, prefix?: Line) {
  const a = c.s.ask;
  if (c.s.repair) return askRepair(c, prefix);
  if (!a) {
    if (prefix) say(c, prefix);
    return;
  }
  ask(c, a, prefix);
}

function askRepair(c: Ctx, prefix?: Line) {
  const r = c.s.repair!;
  c.s.phase = "REPAIR";
  const misses = c.s.repairs[r.slot] ?? 0;
  if (misses >= 2) {
    const l = prefix ? line(`${prefix.display} ${T.keypad().display}`, `${prefix.en} ${T.keypad().en}`) : T.keypad();
    say(c, l, { keypadFor: r.slot, expects: r.slot });
    return;
  }
  const l = T.repair(r.value, r.frequency);
  say(c, prefix ? line(`${prefix.display} ${l.display}`, `${prefix.en} ${l.en}`) : l, { expects: r.slot });
}

// ---------- slot updates ----------

function mergeTerms(target: LoanSlots, src: LoanSlots) {
  for (const [k, v] of Object.entries(src)) if (v !== undefined) (target as Record<string, unknown>)[k] = v;
  if (target.inHand !== undefined && target.principal !== undefined && target.fees === undefined && target.inHand <= target.principal) {
    target.fees = target.principal - target.inHand;
  }
}

/** Fold one parsed sentence into the session. Returns true if any slot changed. */
function absorb(s: Session, x: Extraction): boolean {
  const before = JSON.stringify(s.slots);
  const sl = s.slots;
  if (x.speaksAs) s.speaksAs = x.speaksAs;
  if (x.profile.businessType) sl.profile.businessType = x.profile.businessType;
  if (x.need.purpose) sl.need.purpose = x.need.purpose;

  if (s.door === "purana") {
    mergeTerms(sl.loan, x.loan);
  } else {
    const a = s.ask;
    if (a === "existing.has" || a === "existing.instalment" || a === "existing.frequency") {
      const d = (sl.existingDraft ??= {});
      if (x.loan.instalment !== undefined) d.instalment = x.loan.instalment;
      if (x.loan.frequency) d.frequency = x.loan.frequency;
      if (x.loan.lenderName) d.lenderName = x.loan.lenderName;
    } else {
      mergeTerms(sl.offer, x.offer);
      // Offer terms said without an offer cue ("roz 300, sau din") still describe the offer in Door 1.
      if (x.loan.instalment !== undefined || x.loan.count !== undefined) mergeTerms(sl.offer, x.loan);
    }
    if (x.need.amount !== undefined) sl.need.amount = x.need.amount;
    if (x.profile.dailyEarnings !== undefined) sl.profile.dailyEarnings = x.profile.dailyEarnings;
    if (x.profile.dailyHouseholdSpend !== undefined) sl.profile.dailyHouseholdSpend = x.profile.dailyHouseholdSpend;
    if (x.urgencyDays !== undefined) sl.urgencyDays = x.urgencyDays;
    if (x.hasGold !== undefined) sl.hasGold = x.hasGold;
  }
  // A finished draft becomes an existing loan.
  const d = sl.existingDraft;
  if (d?.instalment !== undefined && d.frequency) {
    sl.existing.push({ instalment: d.instalment, frequency: d.frequency, lenderName: d.lenderName, source: "asked" });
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

/** Brief 2.7: gold and urgency matter only for personal needs, urgent needs, or no collateral-free option. */
function needsGold(s: Session): boolean {
  const amt = amountNeeded(s) ?? 0;
  const urgent = s.slots.urgencyDays !== undefined && s.slots.urgencyDays <= 7;
  return s.slots.need.purpose === "personal" || urgent || amt > 500000;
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

  if (s.door === "purana") {
    const l = sl.loan;
    if (l.principal === undefined) return ask(c, "loan.principal", ack);
    if (l.instalment === undefined && !l.quotedRate) return ask(c, "loan.instalment", ack);
    if (l.quotedRate && !l.quotedRate.period) return ask(c, "loan.quotedPeriod", ack);
    if (!l.frequency) return ask(c, "loan.frequency", ack);
    if (l.count === undefined) return ask(c, "loan.count", ack);
    if (l.instalment === undefined) l.instalment = instalmentFromRate(l);
    if (l.fees === undefined && !l.feesUnknown) {
      if (!flags.loanFeesAsked) {
        flags.loanFeesAsked = true;
        return ask(c, "loan.fees", ack);
      }
      l.feesUnknown = true;
    }
  } else {
    const n = sl.need;
    const o = sl.offer;
    const amt = amountNeeded(s);
    if (amt === undefined && !n.purpose) return ask(c, "need.amountPurpose", ack);
    if (amt === undefined) return ask(c, "need.amount", ack);
    if (!n.purpose) return ask(c, "need.purpose", ack);
    if (n.purpose === "business" && !sl.profile.businessType && amt <= 50000 && !flags.businessTypeAsked) {
      flags.businessTypeAsked = true;
      return ask(c, "profile.businessType", ack);
    }
    if (!sl.existing.length && !flags.existingNone) {
      const d = sl.existingDraft;
      if (!d) return ask(c, "existing.has", ack);
      if (d.instalment === undefined) return ask(c, "existing.instalment", ack);
      if (!d.frequency) return ask(c, "existing.frequency", ack);
    }
    const hasOffer = o.principal !== undefined || o.instalment !== undefined;
    if (!hasOffer && !flags.offerNone) return ask(c, "offer.has", ack);
    if (hasOffer) {
      if (o.principal === undefined) return ask(c, "offer.principal", ack);
      if (o.instalment === undefined) return ask(c, "offer.instalment", ack);
      if (!o.frequency) return ask(c, "offer.frequency", ack);
      if (o.count === undefined) return ask(c, "offer.count", ack);
      if (o.fees === undefined && !o.feesUnknown) {
        if (!flags.offerFeesAsked) {
          flags.offerFeesAsked = true;
          return ask(c, "offer.fees", ack);
        }
        o.feesUnknown = true;
      }
    }
    const p = sl.profile;
    if (p.dailyEarnings === undefined && p.dailyHouseholdSpend === undefined) return ask(c, "profile.earningsAndHousehold", ack);
    if (p.dailyEarnings === undefined) return ask(c, "profile.dailyEarnings", ack);
    if (p.dailyHouseholdSpend === undefined) return ask(c, "profile.dailyHouseholdSpend", ack);
    if (sl.hasGold === undefined && !flags.goldAsked && needsGold(s)) {
      flags.goldAsked = true;
      return ask(c, "hasGold", ack);
    }
  }

  const r = implausible(s);
  if (r) {
    s.repairs[r.slot] = (s.repairs[r.slot] ?? 0) + 1;
    s.repair = r;
    return askRepair(c);
  }
  delete s.repair;
  s.phase = "CONFIRM";
  ask(c, "confirm");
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
  if (!a.ok) {
    delete l.instalment;
    delete s.confirmedSnapshot;
    s.phase = "REPAIR";
    return say(c, T.negativeCost(), { ask: "loan.instalment" });
  }
  const b = a.balance;
  const longLeft = !!b && b.remainingDays > 60 && b.remainingAmount >= 10000;
  const coaching = longLeft && s.slots.need.purpose === "business" ? "ask_refinance" : "finish";
  const result: Door2Result = { terms, cost: a.cost, benchmark: a.benchmark, balance: b, coaching, lenderName: l.lenderName };
  s.results = { ...s.results, door2: result };
  s.phase = "RESULT";
  say(c, door2Cost(result, s.speaksAs, s.userName), { cards: [{ type: "cost", result }] });
  say(c, door2Coach(result, s.speaksAs, s.slots.profile.businessType === "street_vendor"), { ask: "bridge" });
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
    hasGold: sl.hasGold,
    profile: { dailyEarnings: sl.profile.dailyEarnings!, dailyHousehold: sl.profile.dailyHouseholdSpend! },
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
    say(c, door1Offer(result), { cards });
  }

  const top = result.top;
  if (!top) {
    say(c, T.personalNoFormal(), { cards: [{ type: "note", kind: "personal_no_formal" }, { type: "options", rank: r, input }] });
    s.phase = "CLOSE";
    return say(c, T.anythingElse(), { ask: "anythingElse" });
  }
  s.phase = "OPTIONS";
  const notes: Line[] = [];
  if (top.warnings.includes("gold_loss")) notes.push(T.goldLoss());
  if (top.subsidyPct > 0) notes.push(T.svanidhiSubsidy(top.subsidyPct));
  if (!notes.length) return say(c, door1Top(result, true), { cards: [{ type: "options", rank: r, input }], ask: "howTo" });
  say(c, door1Top(result, false), { cards: [{ type: "options", rank: r, input }] });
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
      return advance(c);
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
  let door = x.door ?? detectIntent(text).door;
  // A loan described with its terms and no door words is one already running.
  const described = x.loan.instalment !== undefined && x.loan.count !== undefined;
  if (!door && (described || x.loan.paid !== undefined || x.loan.lenderType === "moneylender")) door = "purana";
  if (!door) return (miss(c), reask(c, T.notUnderstood()));
  chooseDoor(s, door);
  const ack = absorb(s, x) && door === "purana" ? ackFor(s, x) : undefined;
  advance(c, ack);
}

/** Demo line 5: acknowledge an instalment heard in this sentence. */
function ackFor(s: Session, x: Extraction): Line | undefined {
  const l = s.slots.loan;
  if (s.door === "purana" && x.loan.instalment !== undefined && l.frequency && l.count === undefined) {
    return T.ackInstalment(l.instalment!, l.frequency);
  }
  return undefined;
}

function onCapture(c: Ctx, text: string) {
  const s = c.s;
  const a = s.ask;
  const norm = normalise(text);
  const yes = isYes(text);
  const no = isNo(text);

  // Answers that are not numbers.
  switch (a) {
    case "loan.fees":
    case "offer.fees":
      if (hasPhrase(norm, UNKNOWN_FEE)) {
        (a === "loan.fees" ? s.slots.loan : s.slots.offer).feesUnknown = true;
        return advance(c);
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
      if (yes) return ask(c, "offer.principal");
      break;
    case "hasGold":
      if (yes || no) {
        s.slots.hasGold = yes;
        return advance(c);
      }
      break;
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

  const x = extractSlots(text, { expects: a ? NLU_EXPECTS[a] : undefined, door: s.door });
  if (absorb(s, x)) return advance(c, ackFor(s, x));

  // Nothing usable heard. Two misses on a numeric question show the keypad.
  const slot = a ? KEYPAD_SLOT[a] : undefined;
  if (slot) {
    s.repairs[slot] = (s.repairs[slot] ?? 0) + 1;
    miss(c);
    if ((s.repairs[slot] ?? 0) >= 2) {
      return say(c, line(`${T.notUnderstood().display} ${T.keypad().display}`, `${T.notUnderstood().en} ${T.keypad().en}`), {
        keypadFor: slot,
        expects: slot,
      });
    }
  }
  miss(c);
  reask(c, T.notUnderstood());
}

function onRepair(c: Ctx, text: string) {
  const s = c.s;
  const r = s.repair!;
  if (isYes(text)) {
    // "Haan, do hazaar hi" keeps the number; it will not be raised again.
    s.repairs[r.slot] = 2;
    delete s.repair;
    return advance(c);
  }
  const x = extractSlots(text, { expects: nluSlot(r.slot), door: s.door });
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

function onConfirm(c: Ctx, text: string) {
  const s = c.s;
  const intent = detectIntent(text).intent;
  if (intent === "yes") {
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

function bridgeToDoor1(s: Session) {
  s.door = "naya";
  s.phase = "CAPTURE_NEED";
  delete s.confirmedSnapshot;
  const d2 = s.results?.door2;
  if (d2 && (!d2.balance || d2.balance.remainingCount > 0) && !s.slots.existing.some((e) => e.source === "door2")) {
    s.slots.existing.push({ instalment: d2.terms.instalment, frequency: d2.terms.frequency, lenderName: d2.lenderName, source: "door2" });
  }
}

function onBridge(c: Ctx, text: string) {
  const s = c.s;
  if (isYes(text)) {
    bridgeToDoor1(s);
    return advance(c);
  }
  if (isNo(text)) {
    s.phase = "CLOSE";
    return say(c, T.anythingElse(), { ask: "anythingElse" });
  }
  const x = extractSlots(text, { door: "naya" });
  const said = x.door === "naya" || x.offer.principal !== undefined || x.need.amount !== undefined;
  if (!said) return (miss(c), reask(c, T.notUnderstood()));
  bridgeToDoor1(s);
  delete s.ask;
  absorb(s, x);
  advance(c);
}

function onHowTo(c: Ctx, text: string) {
  const s = c.s;
  const top = s.results?.door1?.top;
  if (isYes(text) && top) {
    s.phase = "NEXT_STEPS";
    say(c, nextSteps(top), { cards: [{ type: "nextSteps", option: top, schemeId: s.schemeId }] });
    s.phase = "CLOSE";
    return say(c, T.anythingElse(), { ask: "anythingElse" });
  }
  if (isNo(text)) {
    s.phase = "CLOSE";
    return say(c, T.anythingElse(), { ask: "anythingElse" });
  }
  miss(c);
  reask(c, T.notUnderstood());
}

/** A new question after CLOSE: keep consent, earnings and loans already known; clear the rest. */
function restart(s: Session) {
  const keep = { profile: s.slots.profile, existing: s.slots.existing };
  s.slots = { loan: {}, need: {}, offer: {}, profile: keep.profile, existing: keep.existing };
  s.flags = { consent: true, existingNone: s.flags.existingNone };
  delete s.door;
  delete s.schemeId;
  delete s.confirmedSnapshot;
  delete s.repair;
  s.repairs = {};
  s.phase = "DOOR";
}

function onClose(c: Ctx, text: string) {
  const s = c.s;
  if (isNo(text)) {
    delete s.ask;
    return say(c, T.goodbye());
  }
  restart(s);
  if (isYes(text) || hasPhrase(normalise(text), ["naya hisab", "नया हिसाब"])) return ask(c, "door");
  onDoor(c, text);
}

const CALL_START_CHIPS = ["नया लोन", "पुराना लोन", "सरकारी योजना"];

/**
 * Call start (design v4.1 A): Sakshi introduces herself, then asks the door's first question in the
 * same turn. From the Home call button there is no door yet, so she asks how she can help.
 */
function callStart(c: Ctx) {
  const first = c.out[0];
  if (!first) return;
  const intro = T.intro();
  const q =
    c.s.ask === "door"
      ? T.howCanIHelp()
      : c.s.ask === "need.amountPurpose" && !c.s.schemeId
        ? T.openNaya()
        : c.s.ask === "loan.principal"
          ? T.openPurana()
          : line(first.display, first.en);
  const l = line(`${intro.display} ${q.display}`, `${intro.en} ${q.en}`);
  c.out[0] = { ...first, ...l, chips: c.s.ask === "door" ? CALL_START_CHIPS : first.chips };
}

function onText(c: Ctx, raw: string, shown?: string) {
  const s = c.s;
  const safety = safetyCheck(raw);
  const text = safety.redacted;
  s.history.push({ who: "user", display: shown === undefined ? text : safetyCheck(shown).redacted });

  if (safety.kind === "sensitive") return reask(c, T.sensitive());
  if (asksIfHuman(text)) {
    if (s.ask) return reask(c, T.notHuman());
    return say(c, T.notHuman());
  }
  if (safety.kind === "distress" || safety.kind === "harassment") {
    if (s.phase !== "DISTRESS" && s.phase !== "RED_FLAG") s.resume = { phase: s.phase, ask: s.ask };
    if (safety.kind === "distress") {
      s.phase = "DISTRESS";
      return say(c, T.distress(), { cards: [{ type: "safety", kind: "distress" }], ask: "resume" });
    }
    s.phase = "RED_FLAG";
    say(c, T.redFlag(), { cards: [{ type: "safety", kind: "red_flag" }] });
    return say(c, T.redFlagResume(), { ask: "resume" });
  }
  if (safety.kind === "out_of_scope") {
    const prev = s.phase;
    s.phase = "OUT_OF_SCOPE";
    if (prev === "HOME" || prev === "CLOSE") return say(c, T.outOfScope());
    say(c, T.outOfScope());
    s.phase = prev;
    return reask(c);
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
  if (intent === "repeat" && s.last?.length) {
    c.out.push(...s.last);
    return;
  }
  if (intent === "goodbye") {
    s.phase = "CLOSE";
    delete s.ask;
    return say(c, T.goodbye());
  }
  if (intent === "share") return reask(c, T.share());
  if (intent === "explain_calc" && s.results) {
    const d2 = s.results.door2;
    return reask(c, d2 && s.door === "purana" ? explainDoor2(d2, s.speaksAs) : T.explainGeneric());
  }

  if (s.repair) return onRepair(c, text);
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
    case "RESULT": return onBridge(c, text);
    case "OPTIONS": return onHowTo(c, text);
    default: return onClose(c, text);
  }
}

// ---------- digit check and history ----------

function isDev(): boolean {
  return typeof process !== "undefined" && process.env?.NODE_ENV === "development";
}

/** Every reply goes through the digit check and the banned-phrase check before it is shown or spoken. */
function finalize(s: Session, replies: Reply[]): Reply[] {
  const allowed = allowedNumbers(s);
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
      const fresh = newSession({ subtitles: s.subtitles, userName: input.userName ?? s.userName });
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
    case "text":
      onText(c, input.text, input.shown);
      break;
    case "yes":
      onText(c, "हाँ");
      break;
    case "no":
      onText(c, "नहीं");
      break;
    case "keypad":
      s.history.push({ who: "user", display: String(input.value) });
      setSlot(s, input.slot, input.value);
      s.repairs[input.slot] = 2;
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

  const replies = finalize(s, c.out);
  for (const r of replies) s.history.push({ who: "app", display: r.display, en: r.en });
  if (replies.length) s.last = replies;
  return { session: s, replies, rejected, missed: c.missed };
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
