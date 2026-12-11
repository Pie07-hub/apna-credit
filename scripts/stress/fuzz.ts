// Phase 5.2 F1: dialogue fuzz. At least 5,000 simulated old-loan calls through the real reducer.
//
//   npm run stress                 5,000 calls, seed 52
//   npm run stress -- --n 20000 --seed 7 --examples 3
//
// Each call has a hidden truth (lender, principal, instalment, frequency, count, fee), said in varied ways:
// digits, Indian commas, Hindi words, लाख/हज़ार mixes, डेढ़/ढाई/सवा/साढ़े/पौने, English words, "₹"; several
// frequency and tenure forms; lenders with जी/भाई/सेठ, apps, platforms, banks, groups, relatives or none;
// fillers; and, for half the calls, speech-to-text noise. A simulated user answers each question from the
// truth and, at the read-back, says "हाँ" if the card matches, else corrects once with "नहीं, …".
// Kept out of the default test run (vitest only picks up lib/**/__tests__).

import { newSession, step, type Session, type StepResult } from "../../lib/dialogue";
import { toHindiWords } from "../../lib/finance/hindi-words";
import { normWord } from "../../lib/nlu";

// ---------- args and randomness ----------

const argv = process.argv.slice(2);
const arg = (k: string, d: number) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? Number(argv[i + 1]) : d;
};
const N = arg("n", 5000);
const SEED = arg("seed", 52);
const EXAMPLES = arg("examples", 2);
const JSON_OUT = argv.includes("--json");

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rnd = mulberry32(SEED);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const chance = (p: number) => rnd() < p;
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

// ---------- the hidden truth ----------

type Freq = "daily" | "weekly" | "monthly";
interface Lender {
  kind: "honorific" | "app" | "platform" | "bank" | "group" | "relative" | "none";
  /** What is said: "पप्पू भाई से". */
  phrase: string;
  /** Words a correct lender name may come from. */
  nameWords: string[];
}
interface Truth {
  principal: number;
  instalment: number;
  frequency: Freq;
  count: number;
  fee: number;
  lender: Lender;
}

const HONORIFIC_NAMES = ["पप्पू", "रमेश", "गुप्ता", "शर्मा", "राजू", "मुन्ना", "Pappu", "Ramesh", "Sharma", "Verma", "सलीम", "कमला"];
const HONORIFICS = ["भाई", "जी", "सेठ"];
const APPS = ["KreditBee", "MoneyView", "Navi", "Kissht", "CashE", "Slice"];
const PLATFORMS = ["Cred", "Navi", "Jupiter", "Fibe"];
const BANKS = ["SBI", "बैंक", "bank", "PNB", "ग्रामीण बैंक"];
const RELATIVES = ["चाचा", "मामा", "जीजा", "मौसी", "भाभी", "चाचा जी", "मामा जी"];

function lender(): Lender {
  const k = pick(["honorific", "honorific", "app", "platform", "bank", "group", "relative", "none", "none"] as const);
  switch (k) {
    case "honorific": {
      const n = pick(HONORIFIC_NAMES);
      const h = pick(HONORIFICS);
      return { kind: k, phrase: `${n} ${h} से`, nameWords: [n, h] };
    }
    case "app": {
      const n = pick(APPS);
      return { kind: k, phrase: `${n} ${pick(["app", "ऐप"])} से`, nameWords: [n] };
    }
    case "platform": {
      const n = pick(PLATFORMS);
      return { kind: k, phrase: `${n} platform से`, nameWords: [n] };
    }
    case "bank": {
      const n = pick(BANKS);
      return { kind: k, phrase: `${n} से`, nameWords: n.split(" ") };
    }
    case "group":
      return { kind: k, phrase: pick(["समूह से", "group से", "महिला समूह से"]), nameWords: ["समूह", "group", "महिला"] };
    case "relative": {
      const n = pick(RELATIVES);
      return { kind: k, phrase: `${n} से`, nameWords: n.split(" ") };
    }
    default:
      return { kind: "none", phrase: "", nameWords: [] };
  }
}

const COUNTS: Record<Freq, number[]> = {
  daily: [30, 40, 50, 60, 90, 100, 100, 100, 120, 150, 200],
  weekly: [10, 12, 15, 20, 24, 25, 26, 30, 52],
  monthly: [3, 6, 6, 9, 10, 12, 12, 18, 24, 36],
};
const PERIOD_DAYS: Record<Freq, number> = { daily: 1, weekly: 7, monthly: 30 };

function truth(): Truth {
  // Rounding a tiny daily instalment to ₹10 can make a loan cost 20% a month; such a loan is not
  // reasonable, so draw again.
  for (;;) {
    const t = draw();
    // Reasonable: at most 6% a month flat, fee included.
    const months = (t.count * PERIOD_DAYS[t.frequency]) / 30;
    const flatPerMonth = (t.instalment * t.count + t.fee - t.principal) / t.principal / Math.max(months, 1);
    if (flatPerMonth <= 0.06) return t;
  }
}

function draw(): Truth {
  const frequency = pick(["daily", "daily", "weekly", "monthly", "monthly"] as const);
  const count = pick(COUNTS[frequency]);
  const principal = pick([
    5000, 8000, 10000, 12000, 15000, 20000, 20000, 25000, 30000, 40000, 50000, 60000, 75000, 100000, 125000, 150000, 175000, 200000, 250000,
    1500, 2500, 3500, 4500,
  ]).valueOf();
  // Flat interest over the loan: roughly 2% to 4% a month of the loan's time, so every loan is plausible.
  const months = (count * PERIOD_DAYS[frequency]) / 30;
  const flat = Math.min(0.6, months * (0.02 + rnd() * 0.02));
  const step = frequency === "monthly" ? 100 : 10;
  // Rounded up, so repayment is always above the loan (the engine rightly refuses less).
  const instalment = Math.max(step, Math.ceil((principal * (1 + Math.max(flat, 0.03))) / count / step) * step);
  // A reasonable fee: at most 3% of the loan, as banks, NBFCs and most groups charge.
  const fee = chance(0.65) ? 0 : pick([100, 200, 300, 500, 1000, 1500, 2000, 3000, 5000].filter((f) => f <= principal * 0.03)) ?? 0;
  return { principal, instalment, frequency, count, fee, lender: lender() };
}

// ---------- speaking numbers ----------

const indian = (n: number) => n.toLocaleString("en-IN");
const EN_ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function en99(n: number): string {
  return n < 20 ? EN_ONES[n] : `${EN_TENS[Math.floor(n / 10)]}${n % 10 ? ` ${EN_ONES[n % 10]}` : ""}`;
}
function english(n: number): string {
  const parts: string[] = [];
  const lakh = Math.floor(n / 100000);
  const th = Math.floor((n % 100000) / 1000);
  const h = Math.floor((n % 1000) / 100);
  const r = n % 100;
  if (lakh) parts.push(`${en99(lakh)} lakh`);
  if (th) parts.push(`${en99(th)} thousand`);
  if (h) parts.push(`${EN_ONES[h]} hundred`);
  if (r) parts.push(en99(r));
  return parts.join(" ");
}

/** डेढ़ / ढाई / सवा / साढ़े / पौने with हज़ार or लाख, when the value fits. */
function fraction(n: number): string | undefined {
  for (const [unit, word] of [[100000, "लाख"], [1000, "हज़ार"]] as const) {
    const q = n / unit;
    if (q === 1.5) return `डेढ़ ${word}`;
    if (q === 2.5) return `ढाई ${word}`;
    if (q === 1.25) return `सवा ${word}`;
    if (q > 2 && q < 100 && q % 1 === 0.5) return `साढ़े ${toHindiWords(Math.floor(q))} ${word}`;
    if (q > 1 && q < 100 && q % 1 === 0.25) return `सवा ${toHindiWords(Math.floor(q))} ${word}`;
    if (q > 1 && q < 100 && q % 1 === 0.75) return `पौने ${toHindiWords(Math.ceil(q))} ${word}`;
  }
  return undefined;
}

type Form = "digits" | "commas" | "rupee" | "hindi" | "mix" | "fraction" | "english";
function amount(n: number): { text: string; form: Form } {
  const forms: Form[] = ["digits", "commas", "rupee", "hindi", "hindi", "english"];
  if ((n % 1000 === 0 && n < 100000) || n % 100000 === 0 || (n >= 100000 && n % 1000 === 0)) forms.push("mix", "mix");
  if (fraction(n)) forms.push("fraction", "fraction");
  const form = pick(forms);
  switch (form) {
    case "digits":
      return { text: String(n), form };
    case "commas":
      return { text: indian(n), form };
    case "rupee":
      return { text: `₹${indian(n)}`, form };
    case "hindi":
      return { text: toHindiWords(n), form };
    case "english":
      return { text: english(n), form };
    case "fraction":
      return { text: fraction(n)!, form };
    case "mix": {
      if (n >= 100000) {
        const l = Math.floor(n / 100000);
        const th = (n % 100000) / 1000;
        const ls = pick([String(l), toHindiWords(l)]);
        return { text: th ? `${ls} लाख ${pick([String(th), toHindiWords(th)])} हज़ार` : `${ls} लाख`, form };
      }
      return { text: `${pick([String(n / 1000), toHindiWords(n / 1000)])} हज़ार`, form };
    }
  }
}

const FREQ_WORDS: Record<Freq, string[]> = {
  daily: ["रोज़", "रोज", "daily", "प्रतिदिन", "हर दिन"],
  weekly: ["हर हफ़्ते", "weekly", "साप्ताहिक", "हर हफ्ते"],
  monthly: ["हर महीने", "महीने", "monthly", "महीना", "EMI"],
};
const UNIT_WORDS: Record<Freq, string[]> = { daily: ["दिन", "din"], weekly: ["हफ़्ते", "weeks"], monthly: ["महीने", "months"] };

function tenure(t: Truth): { text: string; form: string } {
  const { count, frequency: f } = t;
  if (f === "monthly" && chance(0.35)) {
    const years: Record<number, string[]> = { 12: ["एक साल", "1 साल"], 18: ["डेढ़ साल"], 24: ["दो साल", "2 साल"], 36: ["तीन साल", "3 साल"] };
    if (years[count]) return { text: pick(years[count]), form: "years" };
  }
  const unit = pick(UNIT_WORDS[f]);
  if (unit === "months" || unit === "weeks" || unit === "din") return { text: `${count} ${unit}`, form: "english-unit" };
  if (count === 100 && chance(0.5)) return { text: `सौ ${unit}`, form: "sau" };
  return chance(0.5) ? { text: `${count} ${unit}`, form: "digits" } : { text: `${toHindiWords(count)} ${unit}`, form: "hindi" };
}

// ---------- speech-to-text noise ----------

function noisy(text: string): { text: string; kinds: string[] } {
  const kinds: string[] = [];
  let s = text;
  const ops = [
    () => {
      if (!/़/.test(s)) return;
      s = s.replace(/़/g, "");
      kinds.push("nukta");
    },
    () => {
      if (!/रुपये|₹/.test(s) && !/\d/.test(s)) return;
      if (!/\d[\d,]{2,}/.test(s)) return;
      s = s.replace(/(\d[\d,]{2,})(?![\d,])(?! (?:दिन|din|महीने|months|हफ़्ते|weeks|साल))/, (m) => `${m} ${pick(["रुपए", "रुपया", "रुपये"])}`);
      kinds.push("rupaye");
    },
    () => {
      const m = s.match(/\b\d{5,7}\b/);
      if (!m) return;
      const d = m[0];
      const spaced = d.length >= 6 ? `${d.slice(0, d.length - 5)} ${d.slice(-5, -3)} ${d.slice(-3)}` : `${d.slice(0, -3)} ${d.slice(-3)}`;
      s = s.replace(d, spaced);
      kinds.push("spaced-digits");
    },
    () => {
      const sp = [...s.matchAll(/ /g)].map((m) => m.index!);
      if (!sp.length) return;
      const i = pick(sp);
      s = `${s.slice(0, i)}। ${s.slice(i + 1)}`;
      kinds.push("stray-danda");
    },
    () => {
      const words = s.split(" ");
      const idx = words.map((w, i) => i).filter((i) => i < words.length - 1 && /[ऀ-ॿ]$/.test(words[i]) && /^[ऀ-ॿ]/.test(words[i + 1]));
      if (!idx.length) return;
      const i = pick(idx);
      words.splice(i, 2, words[i] + words[i + 1]);
      s = words.join(" ");
      kinds.push("merged");
    },
  ];
  const n = int(1, 3);
  for (let k = 0; k < n; k++) pick(ops)();
  return { text: s, kinds };
}

const FILLERS = ["हम्म", "तो", "मतलब", "अच्छा"];
const withFiller = (s: string) => (chance(0.25) ? `${pick(FILLERS)}, ${s}` : s);

// ---------- the simulated call ----------

interface Said {
  principal: { text: string; form: Form };
  instalment: { text: string; form: Form };
  tenure: { text: string; form: string };
  freq: string;
}

interface Outcome {
  kind: "correct" | "corrected" | "wrongAfterCorrection" | "crash" | "loop" | "stuck";
  noisy: boolean;
  plannedCorrection: boolean;
  corrections: number;
  sanity: boolean;
  nonNameLender?: string;
  /** First mismatch at the read-back: what was wrong. */
  failure?: { key: string; field: string; expected: number | string; got: unknown; turns: string[] };
  turns: string[];
}

const SANITY = "ये हिसाब बहुत ज़्यादा आ रहा है";

function slotOf(s: Session) {
  return s.slots.loan;
}

function mismatch(s: Session, t: Truth): { field: string; got: unknown; expected: number | string } | undefined {
  const l = slotOf(s);
  if (l.principal !== t.principal) return { field: "principal", got: l.principal, expected: t.principal };
  if (l.instalment !== t.instalment) return { field: "instalment", got: l.instalment, expected: t.instalment };
  if (l.frequency !== t.frequency) return { field: "frequency", got: l.frequency, expected: t.frequency };
  if (l.count !== t.count) return { field: "count", got: l.count, expected: t.count };
  if ((l.fees ?? 0) !== t.fee) return { field: "fees", got: l.fees, expected: t.fee };
  return undefined;
}

function correctionFor(field: string, t: Truth, said: Said): string {
  switch (field) {
    case "principal":
      return `नहीं, ${indian(t.principal)} लिए थे`;
    case "instalment":
      return `नहीं, ${said.freq} ${indian(t.instalment)} देता हूँ`;
    case "frequency":
      return `नहीं, ${FREQ_WORDS[t.frequency][0]} देता हूँ`;
    case "count":
      return `नहीं, ${t.count} ${UNIT_WORDS[t.frequency][0]}`;
    default:
      return t.fee ? `नहीं, ${indian(t.fee)} फ़ीस कटी थी` : "नहीं, कोई फ़ीस नहीं कटी";
  }
}

function valueFor(slot: string, t: Truth): number | undefined {
  if (slot.endsWith("principal")) return t.principal;
  if (slot.endsWith("instalment")) return t.instalment;
  if (slot.endsWith("count")) return t.count;
  if (slot.endsWith("fees")) return t.fee;
  return undefined;
}

function opening(t: Truth, said: Said, wrongPrincipal?: string): string[] {
  const L = t.lender.phrase ? `${t.lender.phrase} ` : "";
  const P = wrongPrincipal ?? said.principal.text;
  const I = said.instalment.text;
  const T = said.tenure.text;
  const F = said.freq;
  const verb = pick(["देता हूँ", "देती हूँ", "भरता हूँ", "देना है"]);
  const fee = t.fee && chance(0.3) ? `, ${indian(t.fee)} फ़ीस कटी थी` : "";
  const shape = int(1, 4);
  // Phase 5.3 0a: the Pappu shape all in Hindi words, "रोज़ दो सौ बीस, सौ दिन", with a comma, a "।"
  // or "रुपये" between the instalment and the count. A 5.2 rule read this as ₹22,000.
  if (shape === 4) {
    const unit = UNIT_WORDS[t.frequency][0];
    const iw = toHindiWords(t.instalment);
    const cw = t.count === 100 && chance(0.5) ? "सौ" : toHindiWords(t.count);
    const sep = pick([", ", "। ", " रुपये, ", " रुपये "]);
    return [`${L}${P} लिए, ${pick(FREQ_WORDS[t.frequency])} ${iw}${sep}${cw} ${unit}${fee}`];
  }
  if (shape === 1) {
    const order = int(0, 2);
    if (order === 0) return [`${L}${P} लिए थे, ${F} ${I} ${verb}, ${T} के लिए${fee}`];
    if (order === 1) return [`${P} का loan लिया था ${L}${T} तक ${F} ${I} की किस्त${fee}`.replace(/\s+/g, " ")];
    return [`${F} ${I} की किस्त है, ${T}, ${L}${P} लिए थे${fee}`];
  }
  if (shape === 2) return [`${L}${P} लिए थे`, `${F} ${I} ${verb}, ${T}${fee}`];
  return [`${L}${P} लिए थे`, `${F} ${I} ${verb}`, `${T}${fee}`];
}

function simulate(t: Truth, isNoisy: boolean, planned: boolean): Outcome {
  const said: Said = {
    principal: amount(t.principal),
    instalment: amount(t.instalment),
    tenure: tenure(t),
    freq: pick(FREQ_WORDS[t.frequency]),
  };
  const wrong = planned ? indian(t.principal + pick([1000, 2000, 5000, -1000])) : undefined;
  const queue = opening(t, said, wrong).map(withFiller);
  const turns: string[] = [];
  const out: Outcome = { kind: "stuck", noisy: isNoisy, plannedCorrection: planned, corrections: 0, sanity: false, turns };
  let r: StepResult;
  try {
    r = step(newSession(), { type: "start", consented: true, door: "purana" });
  } catch {
    return { ...out, kind: "crash" };
  }
  // The user corrects each wrong field once. A field still wrong after its correction is the failure.
  const correctedFields = new Set<string>();
  for (let turn = 0; turn < 20; turn++) {
    const s = r.session;
    if (s.results?.door2) {
      const d2 = s.results.door2;
      const m = mismatch(s, t);
      out.kind = m ? "wrongAfterCorrection" : out.corrections ? "corrected" : "correct";
      if (m) out.failure = { key: `${m.field}:wrong-at-result`, field: m.field, expected: m.expected, got: m.got, turns: [...turns] };
      const name = d2.lenderName;
      if (name) {
        const ok = name
          .split(/\s+/)
          .some((w) => t.lender.nameWords.some((nw) => normWord(nw) === normWord(w) || normWord(w).startsWith(normWord(nw)) || normWord(nw).startsWith(normWord(w))));
        if (!ok) out.nonNameLender = name;
      }
      return out;
    }
    // The sanity gate held after a second "हाँ": the totals were said and the call moved to the closing offer.
    if (s.ask === "openOffer" && !s.results?.door2) {
      const m = mismatch(s, t);
      out.kind = m ? "wrongAfterCorrection" : out.corrections ? "corrected" : "correct";
      if (m) out.failure = { key: `${m.field}:wrong-at-result`, field: m.field, expected: m.expected, got: m.got, turns: [...turns] };
      return out;
    }
    let text: string | undefined;
    let input: Parameters<typeof step>[1] | undefined;
    const a = s.ask;
    const keypad = r.replies.find((x) => x.keypadFor)?.keypadFor;
    if (queue.length && (turn === 0 || (a?.startsWith("loan.") && !s.repair && !keypad))) {
      text = queue.shift()!;
    } else if (keypad) {
      const v = valueFor(keypad, t);
      input = v !== undefined ? { type: "keypad", slot: keypad, value: v } : undefined;
    } else if (s.repair) {
      const v = valueFor(s.repair.slot, t);
      text = v !== undefined ? indian(v) : "हाँ";
    } else if (a === "confirm" || a === "confirm.what") {
      const m = mismatch(s, t);
      if (!m) text = "हाँ";
      else {
        if (correctedFields.has(m.field)) {
          out.kind = "wrongAfterCorrection";
          out.failure ??= { key: `${m.field}:after-correction`, field: m.field, expected: m.expected, got: m.got, turns: [...turns] };
          return out;
        }
        if (!planned) out.failure ??= { key: failureKey(m.field, said, t), field: m.field, expected: m.expected, got: m.got, turns: [...turns] };
        correctedFields.add(m.field);
        out.corrections++;
        text = correctionFor(m.field, t, said);
      }
    } else if (a === "check") {
      const u = s.unsure!;
      const v = valueFor(u.slot, t);
      text = v === u.heard ? "हाँ" : `नहीं, ${v !== undefined ? indian(v) : ""}`.trim();
    } else if (a === "which") {
      const v = s.loose;
      text = v === t.instalment ? "किस्त" : v === t.principal ? "लिए हुए पैसे" : v === t.fee ? "फ़ीस" : "हाँ";
    } else {
      switch (a) {
        case "loan.principal":
          text = said.principal.text;
          break;
        case "loan.instalment":
          text = `${said.freq} ${said.instalment.text}`;
          break;
        case "loan.frequency":
          text = said.freq;
          break;
        case "loan.count":
          text = said.tenure.text;
          break;
        case "loan.fees":
          text = t.fee ? `${amount(t.fee).text} फ़ीस कटी थी` : pick(["नहीं", "कोई फ़ीस नहीं", "नहीं कटी"]);
          break;
        case "loan.quotedPeriod":
          text = "पता नहीं";
          break;
        case "door":
          text = "पुराना loan";
          break;
        default:
          text = "हाँ";
      }
    }
    if (text !== undefined) {
      const spoken = isNoisy && !/^नहीं, /.test(text) && text !== "हाँ" ? noisy(text).text : text;
      turns.push(spoken);
      input = { type: "text", text: spoken };
    } else if (input?.type === "keypad") {
      turns.push(`[keypad ${input.value}]`);
    }
    if (!input) return { ...out, kind: "stuck" };
    try {
      r = step(s, input);
    } catch (e) {
      out.failure = { key: "crash", field: "-", expected: "-", got: String(e), turns: [...turns] };
      return { ...out, kind: "crash" };
    }
    if (r.replies.some((x) => x.display.includes(SANITY))) out.sanity = true;
  }
  return { ...out, kind: "loop" };
}

function failureKey(field: string, said: Said, t: Truth): string {
  if (field === "principal") return `principal:${said.principal.form}`;
  if (field === "instalment") return `instalment:${said.instalment.form}`;
  if (field === "count") return `count:${said.tenure.form}`;
  if (field === "frequency") return `frequency:${said.freq}`;
  return `fees:${t.fee ? "some" : "none"}`;
}

// ---------- run ----------

function main() {
  rnd = mulberry32(SEED);
  const outs: Outcome[] = [];
  for (let i = 0; i < N; i++) {
    const t = truth();
    const isNoisy = i % 2 === 1;
    const planned = chance(0.1);
    const o = simulate(t, isNoisy, planned);
    (o as Outcome & { truth?: Truth }).truth = t;
    outs.push(o);
  }
  const by = (f: (o: Outcome) => boolean) => outs.filter(f).length;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const unplanned = (noisyCalls: boolean) => outs.filter((o) => o.noisy === noisyCalls && !o.plannedCorrection);
  const clean = unplanned(false);
  const noisyCalls = unplanned(true);
  const summary = {
    calls: N,
    seed: SEED,
    crashes: by((o) => o.kind === "crash"),
    loops: by((o) => o.kind === "loop"),
    stuck: by((o) => o.kind === "stuck"),
    correctNoCorrection: {
      clean: `${pct(clean.filter((o) => o.kind === "correct").length, clean.length)}% of ${clean.length}`,
      noisy: `${pct(noisyCalls.filter((o) => o.kind === "correct").length, noisyCalls.length)}% of ${noisyCalls.length}`,
    },
    correctedThenRight: by((o) => o.kind === "corrected"),
    plannedCorrections: by((o) => o.plannedCorrection),
    wrongAfterCorrection: by((o) => o.kind === "wrongAfterCorrection"),
    sanityGateOnReasonableLoans: by((o) => o.sanity),
    nonNameLenders: by((o) => !!o.nonNameLender),
  };
  const groups = new Map<string, Outcome[]>();
  for (const o of outs) {
    const key = o.failure?.key ?? (o.kind === "loop" || o.kind === "stuck" ? o.kind : o.nonNameLender ? "lender:non-name" : o.sanity ? "sanity" : undefined);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  const top = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 10);
  const lenderMiss = outs.filter((o) => o.nonNameLender);
  if (JSON_OUT) {
    console.log(JSON.stringify({ summary, top: top.map(([k, os]) => ({ key: k, n: os.length, examples: os.slice(0, EXAMPLES).map((o) => ({ turns: o.turns, failure: o.failure, lender: o.nonNameLender })) })) }, null, 2));
  } else {
    console.log("Phase 5.2 F1 dialogue fuzz");
    console.log(JSON.stringify(summary, null, 2));
    console.log("\nTop failures:");
    for (const [k, os] of top) {
      console.log(`\n${k}: ${os.length}`);
      for (const o of os.slice(0, EXAMPLES)) {
        console.log(`  turns: ${o.turns.map((x) => JSON.stringify(x)).join(" → ")}`);
        if (o.failure) console.log(`  expected ${o.failure.field}=${o.failure.expected}, got ${JSON.stringify(o.failure.got)}`);
        if (o.nonNameLender) console.log(`  lender read as: ${o.nonNameLender}`);
      }
    }
  }
  if (!JSON_OUT) for (const o of lenderMiss) console.log(`\nnon-name lender "${o.nonNameLender}": ${o.turns.map((x) => JSON.stringify(x)).join(" → ")}`);
  if (!JSON_OUT) for (const o of outs.filter((x) => x.kind === "wrongAfterCorrection").slice(0, 12)) console.log(`\nwrong after correction (${o.failure?.key}): ${o.turns.map((x) => JSON.stringify(x)).join(" → ")}  expected ${o.failure?.expected}, got ${JSON.stringify(o.failure?.got)}`);
  const cleanPct = pct(clean.filter((o) => o.kind === "correct").length, clean.length);
  const noisyPct = pct(noisyCalls.filter((o) => o.kind === "correct").length, noisyCalls.length);
  const met =
    summary.crashes === 0 && summary.loops === 0 && cleanPct >= 98 && noisyPct >= 90 && summary.wrongAfterCorrection === 0 && summary.nonNameLenders === 0;
  console.log(`\nTargets ${met ? "met" : "NOT met"}: 0 crashes, 0 loops, clean ≥98%, noisy ≥90%, 0 wrong after correction, 0 non-name lenders.`);
  process.exitCode = met ? 0 : 1;
}

main();
