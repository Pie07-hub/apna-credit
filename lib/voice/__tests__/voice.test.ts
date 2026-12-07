import { describe, expect, it } from "vitest";
import { newSession, step, type Input, type Session } from "@/lib/dialogue";
import { degrade, initialChain, isDegrading, llmAvailable, pillText, sttProvider, ttsProvider, type Health } from "../chain";
import { sentences, speechChunks } from "../sentences";
import { canonicalText, parseModelJson, validateUnderstood } from "../understand";

const keyless: Health = {
  ok: true,
  demoMode: true,
  providers: { stt: "browser", tts: "browser", llm: "none", sarvam: "key not set", elevenlabs: "key not set" },
};
const keyed: Health = {
  ok: true,
  demoMode: true,
  providers: { stt: "sarvam", tts: "elevenlabs", llm: "sarvam-105b-conversations", sarvam: "configured", elevenlabs: "configured" },
};
const chrome = { webSpeech: true, hindiVoice: true, mediaRecorder: true };

describe("provider chain", () => {
  it("keyless: browser voice, pill says browser", () => {
    const c = { ...initialChain(chrome), health: keyless };
    expect(sttProvider(c)).toBe("browser");
    expect(ttsProvider(c)).toBe("browser");
    expect(llmAvailable(c)).toBe(false);
    expect(pillText(c)).toBe("आवाज़: Browser · Sarvam key नहीं");
  });
  it("keyed: Sarvam + ElevenLabs", () => {
    const c = { ...initialChain(chrome), health: keyed };
    expect(sttProvider(c)).toBe("sarvam");
    expect(ttsProvider(c)).toBe("elevenlabs");
    expect(llmAvailable(c)).toBe(true);
    expect(pillText(c)).toBe("आवाज़: Sarvam + ElevenLabs");
  });
  it("a failing ElevenLabs falls back to the browser voice and the pill says so", () => {
    const c = degrade({ ...initialChain(chrome), health: keyed }, "elevenlabs", "401");
    expect(ttsProvider(c)).toBe("browser");
    expect(pillText(c)).toBe("ElevenLabs रुका, ब्राउज़र आवाज़ चल रही है");
  });
  it("a failing Sarvam falls back to Web Speech, and turns the LLM off too", () => {
    const c = degrade({ ...initialChain(chrome), health: keyed }, "sarvam", "timeout");
    expect(sttProvider(c)).toBe("browser");
    expect(llmAvailable(c)).toBe(false);
    expect(pillText(c)).toBe("Sarvam रुका, ब्राउज़र सुन रहा है");
  });
  it("both down: the pill names both", () => {
    let c = degrade({ ...initialChain(chrome), health: keyed }, "sarvam", "403");
    c = degrade(c, "elevenlabs", "401");
    expect(pillText(c)).toBe("Sarvam और ElevenLabs रुके, ब्राउज़र आवाज़ चल रही है");
  });
  it("no Web Speech and no Hindi voice: text box and captions only", () => {
    const c = { ...initialChain({ webSpeech: false, hindiVoice: false, mediaRecorder: true }), health: keyless };
    expect(sttProvider(c)).toBe("text");
    expect(ttsProvider(c)).toBe("none");
  });
  it("degrades on 401, 402, 429 and 5xx, not on 400", () => {
    expect([401, 402, 403, 429, 500, 503].every(isDegrading)).toBe(true);
    expect(isDegrading(400)).toBe(false);
    expect(isDegrading(413)).toBe(false);
  });
});

describe("speech chunks", () => {
  it("splits on the danda and question mark", () => {
    expect(sentences("नमस्ते! मैं साक्षी हूँ। शुरू करें?")).toEqual(["नमस्ते!", "मैं साक्षी हूँ।", "शुरू करें?"]);
  });
  it("first sentence alone, the rest together; a tiny first sentence joins the next", () => {
    expect(speechChunks("आप लगभग सत्तर रुपये दे रहे हैं। ये महँगा है। बैंक से पूछिए।")).toEqual([
      "आप लगभग सत्तर रुपये दे रहे हैं।",
      "ये महँगा है। बैंक से पूछिए।",
    ]);
    expect(speechChunks("जी। बीस हज़ार लिए थे। सही है?")).toEqual(["जी। बीस हज़ार लिए थे।", "सही है?"]);
    expect(speechChunks("सही है?")).toEqual(["सही है?"]);
  });
});

describe("LLM helper output is validated in code", () => {
  it("drops bad fields, keeps good ones", () => {
    expect(validateUnderstood({ amount: "20,000", frequency: "daily", count: 100.5, purpose: "loan", answer: "maybe", x: 1 })).toEqual({
      amount: 20000,
      frequency: "daily",
    });
    expect(validateUnderstood({ amount: -5, householdSpend: Infinity })).toEqual({});
    expect(validateUnderstood("hello")).toEqual({});
    expect(validateUnderstood([1])).toEqual({});
  });
  it("reads JSON wrapped in a code fence", () => {
    expect(parseModelJson('```json\n{"amount": 250}\n```')).toEqual({ amount: 250 });
    expect(parseModelJson("no json")).toBeUndefined();
  });
});

/** Drives a fresh Door 2 or Door 1 call until the machine asks `ask`. */
function at(door: "naya" | "purana", answers: string[]): Session {
  let s = step(newSession(), { type: "start", consented: true }).session;
  s = step(s, { type: "text", text: door === "naya" ? "नया लोन" : "पुराना लोन" }).session;
  for (const t of answers) s = step(s, { type: "text", text: t }).session;
  return s;
}

describe("the canonical phrase goes back through the rules", () => {
  const cases: { name: string; s: () => Session; u: Parameters<typeof canonicalText>[1]; check: (s: Session) => unknown; want: unknown }[] = [
    { name: "loan.principal", s: () => at("purana", []), u: { amount: 20000 }, check: (s) => s.slots.loan.principal, want: 20000 },
    { name: "loan.instalment", s: () => at("purana", ["20000"]), u: { amount: 220, frequency: "daily" }, check: (s) => [s.slots.loan.instalment, s.slots.loan.frequency], want: [220, "daily"] },
    { name: "need.amountPurpose", s: () => at("naya", []), u: { amount: 50000, purpose: "business" }, check: (s) => [s.slots.need.amount, s.slots.need.purpose], want: [50000, "business"] },
  ];
  for (const k of cases) {
    it(k.name, () => {
      const s = k.s();
      expect(s.ask).toBe(k.name);
      const text = canonicalText(s.ask!, k.u)!;
      const r = step(s, { type: "text", text, shown: "kuch aur bola" } as Input);
      expect(r.missed).toBeUndefined();
      expect(k.check(r.session)).toEqual(k.want);
      // The transcript keeps the user's own words, not the rewritten phrase.
      expect(r.session.history.filter((t) => t.who === "user").at(-1)?.display).toBe("kuch aur bola");
    });
  }

  it("every ask the rules can miss gets a phrase the rules read", () => {
    let s = at("purana", ["20000"]);
    const q = (ask: string) => {
      expect(s.ask).toBe(ask);
      const t = canonicalText(s.ask!, { amount: 220, frequency: "daily", count: 100, answer: "no" })!;
      const r = step(s, { type: "text", text: t });
      expect(r.missed, `${ask}: "${t}"`).toBeUndefined();
      s = r.session;
    };
    q("loan.instalment");
    q("loan.count");
  });

  it("a rules miss is reported, and nothing is computed", () => {
    const s = at("purana", []);
    const r = step(s, { type: "text", text: "pata nahi kitna tha woh" });
    expect(r.missed).toBe("loan.principal");
    expect(r.session.results).toBeUndefined();
  });

  it("returns undefined when the helper found nothing for the question", () => {
    expect(canonicalText("loan.principal", { frequency: "daily" })).toBeUndefined();
    expect(canonicalText("consent", { answer: "yes" })).toBeUndefined();
  });
});

describe("live captions are redacted", async () => {
  const { safeCaption } = await import("../caption");
  it("masks Aadhaar, half-heard long numbers and OTPs, keeps money", () => {
    expect(safeCaption("mera aadhaar 1234 5678 9012 hai")).toBe("mera aadhaar [नंबर हटाया] hai");
    expect(safeCaption("number 9876 5432 1")).toBe("number [नंबर हटाया]");
    expect(safeCaption("otp 482913")).toBe("otp [नंबर हटाया]");
    expect(safeCaption("बीस हज़ार, रोज़ 220, ₹1,50,000")).toBe("बीस हज़ार, रोज़ 220, ₹1,50,000");
  });
});

describe("A6: copy transcript text", () => {
  it("lists turns and timings", async () => {
    const { transcriptText } = await import("../transcript");
    const t = transcriptText(
      [{ who: "user", via: "voice", text: "पुराना लोन" }, { who: "app", reply: { display: "कितने पैसे लिए थे?" } }],
      [{ stt: "sarvam", sttMs: 300, tts: "elevenlabs", toFirstAudioMs: 420, understandMs: undefined }],
    );
    expect(t).toBe("आप (voice): पुराना लोन\nसाक्षी: कितने पैसे लिए थे?\n\nTimings (ms) per turn:\n1. stt=sarvam sttMs=300 tts=elevenlabs toFirstAudioMs=420\n\nMedian per answer type:\n(none)");
  });
});

describe("A2.2: the LLM fallback understands, the templates speak", () => {
  const door = () => step(newSession(), { type: "start", consented: true }).session;
  it("small talk the rules missed is answered by our own line", () => {
    const s = door();
    const t = canonicalText("door", validateUnderstood({ intent: "small_talk", smallTalk: "how_are_you" }))!;
    expect(step(s, { type: "text", text: t }).replies[0].display.startsWith("मैं ठीक हूँ, धन्यवाद!")).toBe(true);
  });
  it("a product question is answered from our data", () => {
    const t = canonicalText("door", validateUnderstood({ intent: "product_question", topic: "fd" }))!;
    expect(step(door(), { type: "text", text: t }).replies[0].display).toContain("FD पर लोन");
  });
  it("assets, period and history are validated, then read by the rules", () => {
    expect(validateUnderstood({ assets: ["gold", "car", "fd"], period: "yearly", history: "late" })).toEqual({ assets: ["gold", "fd"], history: "late" });
    expect(canonicalText("assets", { assets: ["gold", "fd"] })).toBe("सोना और FD है");
    expect(canonicalText("assets", { assets: [] })).toBe("कुछ नहीं");
    expect(canonicalText("profile.period", { period: "monthly" })).toBe("महीने का");
    expect(canonicalText("profile.dailyEarnings", { amount: 30000, period: "monthly" })).toBe("महीने की कमाई ₹30000");
  });
});
