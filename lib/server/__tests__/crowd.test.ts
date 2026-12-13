import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));

// Phase 5.2 C: a hall of judges on one Wi-Fi share one public IP.
const KEYS = ["SARVAM_API_KEY", "ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID", "LLM_PROVIDER"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(async () => {
  for (const k of KEYS) saved[k] = process.env[k];
  process.env.SARVAM_API_KEY = "sk-test-not-real";
  process.env.ELEVENLABS_API_KEY = "el-test-not-real";
  process.env.ELEVENLABS_VOICE_ID = "voice1";
  process.env.LLM_PROVIDER = "sarvam";
  (await import("../ratelimit")).resetRateLimit();
  (await import("../budget")).resetBudget();
});
afterEach(() => {
  for (const k of KEYS) if (saved[k] === undefined) delete process.env[k];
  else process.env[k] = saved[k];
  vi.unstubAllGlobals();
});

const IP = "203.0.113.7";
const und = (sid?: string) =>
  new Request("http://x/api/understand", {
    method: "POST",
    body: JSON.stringify({ text: "bees hazaar", expectedSlots: ["loan.principal"] }),
    headers: { "content-type": "application/json", "x-forwarded-for": IP, ...(sid ? { "x-ac-session": sid } : {}) },
  });
const tts = (sid: string, text = "जी") =>
  new Request("http://x/api/tts", {
    method: "POST",
    body: JSON.stringify({ text }),
    headers: { "content-type": "application/json", "x-forwarded-for": IP, "x-ac-session": sid },
  });
const sid = (i: number) => `judge-session-${String(i).padStart(4, "0")}`;

describe("C: per-session limits on one shared IP", () => {
  it("20 sessions from one IP each get their full 60 understand calls a minute", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ choices: [{ message: { content: '{"amount": 20000}' } }] })));
    const { POST } = await import("@/app/api/understand/route");
    const codes: number[] = [];
    for (let s = 0; s < 20; s++) for (let i = 0; i < 30; i++) codes.push((await POST(und(sid(s)))).status);
    expect(codes.filter((c) => c !== 200)).toEqual([]);
  });

  it("one session over its limit gets 429, others on the same IP still pass", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ choices: [{ message: { content: '{"amount": 20000}' } }] })));
    const { POST } = await import("@/app/api/understand/route");
    const codes: number[] = [];
    for (let i = 0; i < 61; i++) codes.push((await POST(und(sid(1)))).status);
    expect(codes.slice(0, 60).every((c) => c === 200)).toBe(true);
    expect(codes[60]).toBe(429);
    expect((await POST(und(sid(2)))).status).toBe(200);
  });

  it("the IP cap is 40x the session limit (Finale A4: a whole hall on one IP)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ choices: [{ message: { content: '{"amount": 20000}' } }] })));
    const { POST } = await import("@/app/api/understand/route");
    let ok = 0;
    for (let s = 0; s < 41; s++) for (let i = 0; i < 60; i++) if ((await POST(und(sid(s)))).status === 200) ok++;
    expect(ok).toBe(2400);
  });

  it("calls without the header keep the old 30 a minute per IP", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ choices: [{ message: { content: '{"amount": 20000}' } }] })));
    const { POST } = await import("@/app/api/understand/route");
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await POST(und())).status);
    expect(codes.slice(0, 30).every((c) => c === 200)).toBe(true);
    expect(codes[30]).toBe(429);
  });

  it("TTS: 240 a minute per session; 20,000 characters a day per session", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1]))));
    const { POST } = await import("@/app/api/tts/route");
    const codes: number[] = [];
    for (let i = 0; i < 241; i++) codes.push((await POST(tts(sid(3)))).status);
    expect(codes.slice(0, 240).every((c) => c === 200)).toBe(true);
    expect(codes[240]).toBe(429);

    const { resetRateLimit } = await import("../ratelimit");
    const long = "अ".repeat(400);
    let spent = 0;
    let last = 200;
    for (let i = 0; i < 60 && last === 200; i++) {
      resetRateLimit();
      last = (await POST(tts(sid(4), long))).status;
      if (last === 200) spent += 400;
    }
    expect(spent).toBe(20_000);
    expect(last).toBe(429);
    resetRateLimit();
    expect((await POST(tts(sid(5), long))).status).toBe(200);
  });

  it("a malformed session id falls back to the per-IP limit", async () => {
    const { sessionId } = await import("../ratelimit");
    const r = (v: string) => new Request("http://x", { headers: { "x-ac-session": v } });
    expect(sessionId(r("abc"))).toBeUndefined();
    expect(sessionId(r("x".repeat(65)))).toBeUndefined();
    expect(sessionId(r("a b c d e f g h"))).toBeUndefined();
    expect(sessionId(r("abcdef0123456789"))).toBe("abcdef0123456789");
  });

  it("/api/health shows the limits", async () => {
    const h = await (await (await import("@/app/api/health/route")).GET()).json();
    expect(h.limits.perSession).toEqual({ stt: 60, understand: 60, answer: 30, tts: 240, ttsCharsPerDay: 20_000 });
    expect(h.limits.perIpWithSession.stt).toBe(2400);
    expect(h.limits.perIpWithoutSession.understand).toBe(30);
  });
});

describe("A3: /api/answer", () => {
  const ask = (body: unknown, sid = "answer-session-01") =>
    new Request("http://x/api/answer", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json", "x-forwarded-for": IP, "x-ac-session": sid },
    });
  const model = (content: string) => vi.fn(async (_u: string, init: RequestInit) => {
    const b = JSON.parse(init.body as string);
    expect(b.temperature).toBe(0);
    expect(b.messages[0].content).toContain("cms.rbi.org.in");
    return Response.json({ choices: [{ message: { content } }] });
  });

  it("no key: 503 key not set", async () => {
    delete process.env.SARVAM_API_KEY;
    const r = await (await import("@/app/api/answer/route")).POST(ask({ text: "x?" }));
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "key not set" });
  });

  it("a checked answer comes back; one that fails a check is null", async () => {
    const { POST } = await import("@/app/api/answer/route");
    vi.stubGlobal("fetch", model('{"answer": "CIBIL स्कोर 300 से 900 तक होता है।", "en": "A CIBIL score runs from 300 to 900."}'));
    expect(await (await POST(ask({ text: "score kya hai?" }))).json()).toEqual({ answer: "CIBIL स्कोर 300 से 900 तक होता है।", en: "A CIBIL score runs from 300 to 900." });
    vi.stubGlobal("fetch", model('{"answer": "आपका लोन पक्का approve होगा, ब्याज ₹437।", "en": "Approved."}'));
    expect(await (await POST(ask({ text: "x?" }))).json()).toEqual({ answer: null });
  });

  it("30 a minute per session", async () => {
    vi.stubGlobal("fetch", model('{"answer": "जी।", "en": "Yes."}'));
    const { POST } = await import("@/app/api/answer/route");
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await POST(ask({ text: "x?" }, "answer-session-02"))).status);
    expect(codes.slice(0, 30).every((c) => c === 200)).toBe(true);
    expect(codes[30]).toBe(429);
  });
});
