// Conversation types (brief 5.5). Pure data: the session is plain JSON, so it can be cloned,
// logged in development and kept in browser memory only.

import type { AffordResult, BalanceResult, BenchmarkResult, CostResult, Frequency, LoanTerms } from "../finance";
import type { Door, LoanSlots, NeedSlots, ProfileSlots, SlotKey as NluSlotKey } from "../nlu";
import type { ComparisonRow, RankedOption, RankInput, RankResult, RefinanceResult } from "../recommend";
import type { History, ScoreBand } from "./answers";

export type MainPhase =
  | "HOME"
  | "CONSENT"
  | "DOOR"
  | "CAPTURE_LOAN"
  | "CAPTURE_NEED"
  | "CAPTURE_PROFILE"
  | "CAPTURE_EXISTING"
  | "CAPTURE_OFFER"
  | "CONFIRM"
  | "COMPUTE"
  | "RESULT"
  | "OPTIONS"
  | "NEXT_STEPS"
  | "CLOSE";

/** Side states reachable from almost anywhere. RED_FLAG and DISTRESS pause the money flow. */
export type SidePhase = "CLARIFY" | "REPAIR" | "RED_FLAG" | "DISTRESS" | "OUT_OF_SCOPE";

export type Phase = MainPhase | SidePhase;

/** Slots the keypad and the UI can point at: the parser's slots plus an existing loan's instalment. */
export type SlotKey = NluSlotKey | "existing.instalment";

/** What the last question asked for. Drives how the next answer is read. */
export type Ask =
  | "consent"
  | "door"
  | "loan.principal"
  | "loan.instalment"
  | "loan.frequency"
  | "loan.count"
  | "loan.fees"
  | "loan.quotedPeriod"
  | "need.amountPurpose"
  | "need.amount"
  | "need.purpose"
  | "profile.businessType"
  | "existing.has"
  | "existing.instalment"
  | "existing.frequency"
  | "offer.has"
  | "offer.principal"
  | "offer.instalment"
  | "offer.frequency"
  | "offer.count"
  | "offer.fees"
  | "profile.earningsAndHousehold"
  | "profile.dailyEarnings"
  | "profile.dailyHouseholdSpend"
  /** "क्या मैं चार-पाँच छोटे सवाल पूछ सकती हूँ?" before the profile questions (Phase 4.1). */
  | "profile.permission"
  /** "रोज़ का है, या महीने का?" for an amount heard without its period. */
  | "profile.period"
  /** One multi-choice question: gold, FD, land or house. Replaces the gold-only one. */
  | "assets"
  /** "कौन से दो?" after "दोनों". */
  | "assets.which"
  /** "आपके लिए इसका हिसाब लगाऊँ?" after a product answer. */
  | "productOffer"
  | "assets.value"
  | "credit.history"
  | "credit.ontime"
  | "credit.score"
  | "confirm"
  | "confirm.what"
  | "howTo"
  /** "और क्या मदद कर सकती हूँ?": the closing offer. */
  | "openOffer"
  | "resume"
  /** "₹1 सुना, सही है?": a value outside the plausible range, not stored until confirmed (Phase 4.2 C1). */
  | "check"
  /** "ये हिसाब इसी phone पर सेव कर दूँ?" before goodbye, after a call with a result (Phase 4.2 C7). */
  | "save"
  /** Finale F2: "1 से 5 में कितने नंबर?" before goodbye. */
  | "feedback"
  /** "₹7,000 किस चीज़ का, किस्त या लिए हुए पैसे?" (Phase 4.4). */
  | "which";

export interface ExistingLoan {
  instalment: number;
  frequency: Frequency;
  lenderName?: string;
  lenderType?: LoanSlots["lenderType"];
  /** "door2" when it is the loan just checked in Door 2. */
  source: "door2" | "asked";
}

export interface Slots {
  /** Door 2: the loan already running. */
  loan: LoanSlots & { feesUnknown?: boolean };
  need: NeedSlots;
  /** Door 1: the offer someone made. */
  offer: LoanSlots & { feesUnknown?: boolean };
  profile: ProfileSlots;
  existing: ExistingLoan[];
  /** An existing loan being described in Door 1, before it has both instalment and frequency. */
  existingDraft?: { instalment?: number; frequency?: Frequency; lenderName?: string; lenderType?: LoanSlots["lenderType"] };
  urgencyDays?: number;
  hasGold?: boolean;
  /** Answers to the short profile questions. Session memory only; never logged. */
  assets?: { gold: boolean; fd: boolean; property: boolean; goldValue?: number; fdValue?: number };
  history?: History;
  score?: ScoreBand;
  newUnit?: boolean;
}

export interface Flags {
  consent: boolean;
  /** Phase 5.3 (I-3): the credit card guard was said. */
  cardGuarded?: boolean;
  /** "Abhi koi aur loan chal raha hai?" answered no. */
  existingNone?: boolean;
  /** "Kya kisi ne loan offer kiya hai?" answered no. */
  offerNone?: boolean;
  /** Fee question already asked once (per door). */
  loanFeesAsked?: boolean;
  offerFeesAsked?: boolean;
  businessTypeAsked?: boolean;
  /** Profile questions asked this call (at most 5), and the ones the user skipped. */
  asked?: ProfileKey[];
  skipped?: ProfileKey[];
  preambleSaid?: boolean;
  /** The user agreed to the profile questions, or said "अभी नहीं". */
  profileOk?: boolean;
  profileDeclined?: boolean;
  /** The call started from a Home card: the first answer is free text. */
  openStart?: boolean;
  /** "एक मिनट रुकिए": silence is not a miss until the user speaks. */
  waiting?: boolean;
  /** "मतलब हाँ, या नहीं?" already asked for this question. */
  yesNoAsked?: Ask;
  /** The first read-back explains the screen; later ones do not. */
  readBackHelped?: boolean;
  /** Asset values asked so far, gold first, then FD (Phase 4.2 C4). */
  valuesAsked?: ("gold" | "fd")[];
  /** The asset whose value is being asked. */
  valueKind?: "gold" | "fd";
  /** "सेव कर दूँ?" asked once per call. */
  saveAsked?: boolean;
  /** Finale F2: the 1 to 5 rating was asked once. */
  feedbackAsked?: boolean;
  /** The sanity gate already asked to check the numbers once (Phase 4.4). */
  sanityAsked?: boolean;
    /** Phase 5.2 F3: a bare "100"/"सौ" at the assets question; asked "आपने सोना कहा?". */
    goldCheck?: boolean;
  /** The last bare number confirmed at the read-back. */
  matchedNumber?: number;
}

export type ProfileKey = "existing" | "earnings" | "assets" | "assetValue" | "history" | "score";

export interface Turn {
  who: "user" | "app";
  /** Captions only. User text is stored after sensitive numbers are removed. */
  display: string;
  en?: string;
}

export interface Door2Result {
  terms: LoanTerms;
  cost: CostResult;
  benchmark: BenchmarkResult;
  balance: BalanceResult | null;
  coaching: "finish" | "refinance";
  /** The cheapest switch, priced after the assets question. */
  refinance?: RefinanceResult | null;
  lenderName?: string;
}

export interface Door1Result {
  input: RankInput;
  rank: RankResult;
  offerRow?: ComparisonRow;
  top?: RankedOption;
  /** Sum of existing daily instalments used for affordability. */
  existingDaily: number;
  existingName?: string;
}

export interface Results {
  door2?: Door2Result;
  door1?: Door1Result;
}

export interface Repair {
  slot: SlotKey;
  value: number;
  frequency?: Frequency;
  /** Phase 5.3 (X6): "low" when the repayments add up to less than the cash received. */
  kind?: "low";
}

export interface Session {
  phase: Phase;
  door?: Door;
  slots: Slots;
  flags: Flags;
  /** The slots as read back when the user said "haan". COMPUTE refuses to run without it. */
  confirmedSnapshot?: string;
  /** Misses per slot. Two misses on one slot show the keypad. */
  repairs: Partial<Record<SlotKey, number>>;
  repair?: Repair;
  results?: Results;
  history: Turn[];
  subtitles: boolean;
  speaksAs: "m" | "f";
  /** Set by demo mode ("रमेश"). The machine never asks for a name. */
  userName?: string;
  ask?: Ask;
  /** Where RED_FLAG or DISTRESS returns to. */
  resume?: { phase: Phase; ask?: Ask };
  /** Text typed before consent, processed once the user says "haan". */
  pendingText?: string;
  pendingDoor?: Door;
  /** The last app reply, for "phir se boliye". */
  last?: Reply[];
  /** Misses on the current question, for simpler rephrasing (never the same question twice in a row). */
  misses?: { ask?: Ask; n: number };
  /** Amounts heard without their period, waiting for "रोज़ का" or "महीने का". */
  pendingAmounts?: { earnings?: number; household?: number };
  /** The product just explained, for "हाँ, हिसाब लगाइए". */
  productTopic?: string;
  /** The last short acknowledgement, so the same one never comes twice in a row. */
  lastAck?: string;
  /** Set when the call started from a scheme's "पूछें" button (data/schemes.json id). */
  schemeId?: string;
  /** A value heard outside the plausible range: held here, not in the slots, until the user confirms it. */
  unsure?: { slot: SlotKey; value: number; heard: number; prev?: number };
  /** A bare number at the read-back that matched no slot (Phase 4.4). */
  loose?: number;
  /** Slots the previous turn filled, so "ऐसा नहीं कहा" can drop them (Phase 4.2 C1). */
  lastSet?: string[];
  /** A turn that stopped on "और": joined to the next one (Phase 4.3). */
  partial?: string;
  /** The scripted demo replay: it never offers to save. */
  demo?: boolean;
  /** Phase 5.2 A4: the user speaks English. Off-script answers come back in English; the core flow stays Hindi. */
  english?: boolean;
  /** Phase 5.2 B: "पचास-साठ हज़ार" held until the user picks one; text is the turn to replay with the pick. */
  range?: { low: number; high: number; text: string; span: string };
}

/**
 * A result summary for "मेरे हिसाब", saved on the phone only when the user says yes. Numbers and names
 * only: never audio, never the transcript.
 */
export interface SavedSummary {
  door: Door;
  /** The loan checked (old-loan path) or the offer compared (new-loan path). */
  principal?: number;
  instalment?: number;
  frequency?: Frequency;
  count?: number;
  /** New-loan path: the amount needed. */
  amount?: number;
  /** Yearly cost per ₹100 of that loan or offer. */
  per100Year?: number;
  /** The cheapest formal option to ask a bank about, and its sample rate. */
  recommendation?: string;
  recRatePct?: number;
  /** Rupees saved by that option, when the engine priced it. */
  saving?: number;
}

export type Card =
  | { type: "consent" }
  | { type: "slotChips"; door: Door; loan: Slots["loan"]; offer: Slots["offer"]; need: NeedSlots; profile: ProfileSlots }
  | { type: "readBack"; door: Door; slots: Slots }
  | { type: "cost"; result: Door2Result }
  | { type: "offer"; row: ComparisonRow; appRbiNote: boolean }
  | { type: "afford"; afford: AffordResult; existingDaily: number; newDaily: number; existingName?: string }
  | { type: "options"; rank: RankResult; input: RankInput }
  | { type: "nextSteps"; option: RankedOption; schemeId?: string }
  | { type: "safety"; kind: "red_flag" | "distress" }
  | { type: "note"; kind: "personal_no_formal" | "gold_loss" | "svanidhi_subsidy" | "app_rbi_list" };

export interface Reply {
  /** Devanagari caption with digit amounts (₹8,360). */
  display: string;
  /** Devanagari for TTS, numbers as Hindi words. */
  speak: string;
  en: string;
  cards: Card[];
  chips: string[];
  expects?: SlotKey;
  keypadFor?: SlotKey;
  /** The state this reply was produced in, for the call bar and tests. */
  state: Phase;
  /** Goodbye: the call ends after this is said, and the mic does not reopen. */
  endCall?: boolean;
  /** Finale F2: the caller's 1 to 5 rating, logged by the browser as a number only. */
  feedback?: number;
  /** "धीरे बोलिए": speak a little slower from now on. */
  slower?: boolean;
  /** The user said yes to saving: the app stores this summary in localStorage. */
  save?: SavedSummary;
  /** Phase 5.2 A: an off-script answer. golden: a reviewed answer (answerId); live: the checked model answer; fallback: the template. */
  answerKind?: "golden" | "live" | "fallback";
  answerId?: string;
}

export type Input =
  /**
   * consented: the user already agreed on the Welcome screen, so the call skips the consent question.
   * schemeId: the call came from a scheme's "पूछें" button; it opens Door 1.
   */
  | { type: "start"; userName?: string; door?: Door; consented?: boolean; schemeId?: string }
  | { type: "door"; door: Door }
  /** shown: what the transcript shows when text is a rewritten form of the user's words (LLM helper). */
  /**
   * answer: Phase 5.2 A3. The checked /api/answer reply for a turn the reducer flagged offScript, or
   * "fallback" for the no-answer template. Only the browser sets it, after the first step.
   */
  | { type: "text"; text: string; shown?: string; answer?: { hi: string; en: string } | "fallback" }
  | { type: "yes" }
  | { type: "no" }
  | { type: "keypad"; slot: SlotKey; value: number }
  /** A direct compute request. Rejected unless the current slots were confirmed with "haan". */
  | { type: "compute" }
  | { type: "reset" };

export interface StepResult {
  session: Session;
  /** Usually one reply. Results come as two (cost, then coaching), like demo lines 11 and 12. */
  replies: Reply[];
  /** Set when the input was refused, for example a compute before "haan". */
  rejected?: "not_confirmed";
  /** The question whose answer the rules could not read this turn. */
  missed?: Ask;
  /** Phase 5.2 A3: an off-topic question no golden answer covers. The browser may ask /api/answer and step again. */
  offScript?: true;
}
