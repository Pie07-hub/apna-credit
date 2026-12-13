// Phase 5.1: speed, stage mode, noise and empty turns, the voice cache and the credit guard.
import { offScriptSpeech } from "@/lib/dialogue/offscript";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerType, isNoiseText, newSession, notATurn, step, toSpeech, type Session } from "@/lib/dialogue";
import { degrade, initialChain, ttsProvider, type Health } from "@/lib/voice/chain";
import { transcriptText } from "@/lib/voice/transcript";
import { autoListen, canLateMerge, mergeTurnText, pickFiller, silenceMsFor, voiceBargeIn } from "@/lib/voice/turn";
import { wantsSecondOpinion } from "@/lib/voice/understand";
import { cachePlan, cacheTexts, FILLERS, fixedDisplays, LISTENING_LINE, type VoiceManifest } from "@/lib/voice/voice-cache";
import manifest from "@/public/voice/manifest.json";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));

const go = (s: Session, ...texts: string[]) => {
  for (const t of texts) s = step(s, { type: "text", text: t }).session;
  return s;
};
const start = () => step(newSession(), { type: "start", consented: true }).session;

describe("A2 silence wait per answer type", () => {
  it("matches the table, and no question pending waits 1200 ms", () => {
    expect(silenceMsFor("yes_no")).toBe(700);
    for (const t of ["amount", "count", "frequency", "period_only", "multi_select"] as const) expect(silenceMsFor(t)).toBe(900);
    expect(silenceMsFor("amount_with_period")).toBe(1100);
    expect(silenceMsFor("free_text")).toBe(1200);
    expect(silenceMsFor(undefined)).toBe(1200);
    expect(silenceMsFor(answerType("profile.permission"))).toBe(700);
    expect(silenceMsFor(answerType("loan.instalment"))).toBe(1100);
  });
});

describe("A2 late merge", () => {
  it("'मैंने… (pause) …पचास हज़ार लिए थे' is one turn: ₹50,000, not a miss", () => {
    const s = go(start(), "पुराना loan");
    expect(s.ask).toBe("loan.principal");
    const first = step(s, { type: "text", text: "मैंने…" });
    // Alone, the fragment only gets "जी, बोलिए…" back; the merged turn replaces it.
    expect(first.session.slots.loan.principal).toBeUndefined();
    const merged = step(s, { type: "text", text: mergeTurnText("मैंने…", "…पचास हज़ार लिए थे") });
    expect(merged.missed).toBeUndefined();
    expect(merged.session.slots.loan.principal).toBe(50000);
  });

  it("merges only while the reply's audio has not started", () => {
    expect(canLateMerge({ replyAudioStarted: false, live: true })).toBe(true);
    expect(canLateMerge({ replyAudioStarted: true, live: true })).toBe(false);
    expect(canLateMerge({ replyAudioStarted: false, live: false })).toBe(false);
    expect(mergeTurnText("बीस हज़ार।", "रोज़ दो सौ")).toBe("बीस हज़ार रोज़ दो सौ");
  });
});

describe("C empty and filler turns", () => {
  it("empty, punctuation, hesitation sounds and blips are not turns", () => {
    for (const t of ["", "   ", "।", "...", "हम्म", "अं", "उम्म", "आ", "hmm", "umm", "uh", "हम्म, अं।"]) expect(notATurn(t)).toBe(true);
    expect(notATurn("कुछ", 120)).toBe(true);
  });

  it("real short answers are never dropped, even when short", () => {
    for (const t of ["हाँ", "हां", "ना", "नहीं", "जी", "ठीक", "ok", "एक", "दो", "50", "₹200", "सौ"]) {
      expect(notATurn(t)).toBe(false);
      expect(notATurn(t, 150)).toBe(false);
    }
    expect(notATurn("बीस हज़ार लिए थे", 900)).toBe(false);
  });

  it("regression 30 Nov: no 'मतलब हाँ, या नहीं?' after the permission question without words", () => {
    const s = go(start(), "पुराना loan", "बीस हज़ार लिए, रोज़ 220, सौ दिन", "नहीं", "हाँ");
    expect(s.ask).toBe("profile.permission");
    for (const t of ["", "।", "हम्म", "uh"]) {
      const r = step(s, { type: "text", text: t });
      expect(r.replies.map((x) => x.display).join(" ")).not.toContain("मतलब हाँ, या नहीं?");
    }
    // Real words that are not a yes or a no still get it.
    expect(step(s, { type: "text", text: "देखा था कुछ" }).replies[0].display).toBe("मतलब हाँ, या नहीं?");
    expect(isNoiseText("देखा था कुछ")).toBe(false);
  });
});

describe("A3 fillers", () => {
  const base = { understanding: false, greetingOrTap: false, replyStarted: false };
  it("never on the greeting, after a tap, or when the reply is ready", () => {
    expect(pickFiller({ ...base, greetingOrTap: true })).toBeNull();
    expect(pickFiller({ ...base, replyStarted: true })).toBeNull();
  });
  it("never the same twice in a row; 'एक सेकंड' only while understand runs", () => {
    const a = pickFiller(base)!;
    const b = pickFiller({ ...base, last: a })!;
    expect(b).not.toBe(a);
    expect([a, b]).not.toContain("जी, एक सेकंड।");
    expect(pickFiller({ ...base, understanding: true })).toBe("जी, एक सेकंड।");
    expect(pickFiller({ ...base, understanding: true, last: "जी, एक सेकंड।" })).not.toBe("जी, एक सेकंड।");
  });
  it("fillers never reach captions or the transcript", () => {
    // Captions and the transcript come only from machine replies; a filler is never one.
    let s = start();
    const items: { who: "user" | "app"; text?: string; reply?: { display: string } }[] = [];
    for (const t of ["पुराना loan", "बीस हज़ार लिए, रोज़ 220, सौ दिन", "नहीं", "हाँ"]) {
      const r = step(s, { type: "text", text: t });
      s = r.session;
      items.push({ who: "user", text: t }, ...r.replies.map((reply) => ({ who: "app" as const, reply })));
    }
    const out = transcriptText(items, [{ type: "amount", totalMs: 1200, filler: 1 }]);
    for (const f of FILLERS) expect(out.split("\n").filter((l) => l.startsWith("साक्षी:")).some((l) => l.trim() === `साक्षी: ${f}`)).toBe(false);
    expect(out).toContain("Median per answer type:\namount (1): totalMs=1200");
  });
});

describe("A4 voice cache manifest", () => {
  const m: VoiceManifest = { version: 1, voice: "v", format: "mp3_44100_64", lines: { "जी।": "a.mp3", "कितने पैसे लिए थे?": "b.mp3", "जी हाँ, ज़रूर।": "c.mp3" } };
  it("hit, miss, and a chunk made of cached sentences", () => {
    expect(cachePlan(m, "जी।")).toEqual(["/voice/a.mp3"]);
    expect(cachePlan(m, "बीस हज़ार रुपये, समझ गई।")).toBeNull();
    expect(cachePlan(m, "जी हाँ, ज़रूर। कितने पैसे लिए थे?")).toEqual(["/voice/c.mp3", "/voice/b.mp3"]);
    expect(cachePlan(m, "जी हाँ, ज़रूर। बीस हज़ार?")).toBeNull();
    expect(cachePlan(null, "जी।")).toBeNull();
  });
  it("collects only lines with no interpolated value", () => {
    const src = 'a: () => line("कितने पैसे लिए थे?", "x"), b: (n) => line(`${n} रुपये`, "y"), c: () => line(`जी, बोलिए…`, "z")';
    expect(fixedDisplays(src)).toEqual(["कितने पैसे लिए थे?", "जी, बोलिए…"]);
  });
  it("the committed manifest covers every fixed sentence, the fillers and the listening line", () => {
    const src = readFileSync(path.join(process.cwd(), "lib/dialogue/templates.hi.ts"), "utf8");
    const want = cacheTexts([...fixedDisplays(src).map(toSpeech), ...offScriptSpeech()]);
    const lines = (manifest as VoiceManifest).lines;
    for (const t of want) expect(lines[t], t).toMatch(/^[0-9a-f]{40}\.mp3$/);
    for (const f of [...FILLERS, "जी, मैं सुन रही हूँ।", "बोलिए।"]) expect(lines[f]).toBeDefined();
    expect(cachePlan(manifest as VoiceManifest, LISTENING_LINE)).not.toBeNull();
  });
});

describe("A5 faster second opinion", () => {
  it("a clean long reading of the asked slot does not wait for the LLM", () => {
    const long = "मैंने पप्पू भाई से पूरे बीस हज़ार रुपये लिए थे पिछले महीने";
    expect(wantsSecondOpinion(long, "amount")).toBe(true);
    expect(wantsSecondOpinion(long, "amount", true)).toBe(false);
    expect(wantsSecondOpinion("नहीं नहीं, तीस हज़ार लिए थे", "amount", true)).toBe(true);
    expect(wantsSecondOpinion("ये क्यों पूछ रही हैं आप मुझसे बताइए", "amount", true)).toBe(true);
    expect(wantsSecondOpinion("अरे पुराना वाला लोन है जो चल रहा है उसका", "amount", true)).toBe(true);
  });
});

describe("B stage mode (updated in 5.3: stage listens by itself)", () => {
  it("auto-listen after she speaks, in stage mode too, but no voice barge-in", () => {
    expect(autoListen({ handsFree: true, muted: false, stage: false })).toBe(true);
    expect(autoListen({ handsFree: true, muted: false, stage: true })).toBe(true);
    expect(autoListen({ handsFree: true, muted: true, stage: true })).toBe(false);
    // Finale fix: no voice barge-in in any mode, whatever BARGE_IN says; only a tap interrupts her.
    expect(voiceBargeIn({ stage: false, bargeIn: true, voiceInput: true, muted: false })).toBe(false);
    expect(voiceBargeIn({ stage: true, bargeIn: true, voiceInput: true, muted: false })).toBe(false);
    expect(voiceBargeIn({ stage: false, bargeIn: false, voiceInput: true, muted: false })).toBe(false);
  });
});

const KEYS = ["SARVAM_API_KEY", "ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID", "LLM_PROVIDER", "TTS_DAILY_CHARS_PER_IP", "LOG_TIMINGS"] as const;
const saved: Record<string, string | undefined> = {};

describe("routes", () => {
  beforeEach(async () => {
    for (const k of KEYS) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
    (await import("@/lib/server/ratelimit")).resetRateLimit();
    (await import("@/lib/server/budget")).resetBudget();
  });
  afterEach(() => {
    for (const k of KEYS) if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
    vi.unstubAllGlobals();
  });

  it("A6 warm: GET ?warm=1 is 204 with no provider call, with or without keys", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const keys of [false, true]) {
      if (keys) Object.assign(process.env, { SARVAM_API_KEY: "x", ELEVENLABS_API_KEY: "y", ELEVENLABS_VOICE_ID: "v", LLM_PROVIDER: "sarvam" });
      for (const r of ["stt", "tts", "understand"]) {
        const mod = await import(`@/app/api/${r}/route`);
        const res = await mod.GET(new Request(`http://x/api/${r}?warm=1`));
        expect(res.status).toBe(204);
        expect((await mod.GET(new Request(`http://x/api/${r}`))).status).toBe(405);
      }
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("D budget: over the daily characters per IP, 429 budget; the browser then uses its own voice", async () => {
    Object.assign(process.env, { ELEVENLABS_API_KEY: "y", ELEVENLABS_VOICE_ID: "v", TTS_DAILY_CHARS_PER_IP: "20" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("mp3")));
    const { POST } = await import("@/app/api/tts/route");
    const req = (text: string, ip = "9.9.9.9") =>
      new Request("http://x/api/tts", { method: "POST", body: JSON.stringify({ text }), headers: { "content-type": "application/json", "x-forwarded-for": ip } });
    expect((await POST(req("नमस्ते जी आप"))).status).toBe(200);
    const over = await POST(req("कितने पैसे लिए थे?"));
    expect(over.status).toBe(429);
    expect(await over.json()).toEqual({ error: "budget" });
    expect((await POST(req("कितने पैसे लिए थे?", "8.8.8.8"))).status).toBe(200);
    // The speaker marks ElevenLabs degraded with reason "budget": the chain moves to the browser voice.
    const health = { ok: true, demoMode: true, providers: { stt: "browser", tts: "elevenlabs", llm: "none", sarvam: "key not set", elevenlabs: "configured" } } as Health;
    const c = { ...initialChain({ webSpeech: true, hindiVoice: true, mediaRecorder: true }), health };
    expect(ttsProvider(c)).toBe("elevenlabs");
    expect(ttsProvider(degrade(c, "elevenlabs", "budget"))).toBe("browser");
  });

  it("health reports voiceCache, 0 without keys or with another voice", async () => {
    const { GET } = await import("@/app/api/health/route");
    expect((await (await GET()).json()).voiceCache).toBe(0);
    Object.assign(process.env, { ELEVENLABS_API_KEY: "y", ELEVENLABS_VOICE_ID: "some-other-voice" });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
    expect((await (await GET()).json()).voiceCache).toBe(0);
  });

  it("A1 timing line holds numbers and ask names only", async () => {
    const { timingLine } = await import("@/lib/server/timing");
    expect(timingLine({ ask: "loan.principal", type: "amount", endWait: 900, stt: 412.4, understand: 0, tts: 0, lead: 160, total: 1490, cache: "hit", filler: 1 })).toBe(
      "[timing] ask=loan.principal type=amount endWait=900 stt=412 understand=0 tts=0 lead=160 total=1490 cache=hit filler=1",
    );
    const evil = timingLine({ ask: "बीस हज़ार लिए", type: "x y", stt: "मेरा नाम", text: "secret words" })!;
    expect(evil).not.toMatch(/बीस|मेरा|secret/);
    expect(evil).toContain("ask=none type=none");
  });
});
