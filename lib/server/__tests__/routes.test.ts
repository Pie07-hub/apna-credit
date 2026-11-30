import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));

const KEYS = ["SARVAM_API_KEY", "ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID", "LLM_PROVIDER"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(async () => {
  for (const k of KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  (await import("../ratelimit")).resetRateLimit();
});
afterEach(() => {
  for (const k of KEYS) if (saved[k] === undefined) delete process.env[k];
  else process.env[k] = saved[k];
  vi.unstubAllGlobals();
});

const audioReq = (bytes = 2000, ip = "1.1.1.1") => {
  const f = new FormData();
  f.append("audio", new Blob([new Uint8Array(bytes)], { type: "audio/webm" }), "a.webm");
  return new Request("http://x/api/stt", { method: "POST", body: f, headers: { "x-forwarded-for": ip } });
};
const json = (url: string, body: unknown, ip = "1.1.1.1") =>
  new Request(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", "x-forwarded-for": ip } });

describe("no keys: every provider route says key not set", () => {
  it("stt, tts, understand return 503 and health agrees", async () => {
    const stt = await (await import("@/app/api/stt/route")).POST(audioReq());
    const tts = await (await import("@/app/api/tts/route")).POST(json("http://x/api/tts", { text: "नमस्ते" }));
    const und = await (await import("@/app/api/understand/route")).POST(json("http://x/api/understand", { text: "x", expectedSlots: ["loan.principal"] }));
    for (const r of [stt, tts, und]) {
      expect(r.status).toBe(503);
      expect(await r.json()).toEqual({ error: "key not set" });
    }
    const h = await (await (await import("@/app/api/health/route")).GET()).json();
    expect(h.providers).toEqual({ stt: "browser", tts: "browser", llm: "none", sarvam: "key not set", elevenlabs: "key not set" });
  });
});

describe("with keys (upstream mocked)", () => {
  beforeEach(() => {
    process.env.SARVAM_API_KEY = "sk-test-not-real";
    process.env.ELEVENLABS_API_KEY = "el-test-not-real";
    process.env.ELEVENLABS_VOICE_ID = "voice1";
    process.env.LLM_PROVIDER = "sarvam";
  });

  it("stt forwards saaras:v4 codemix hi-IN and returns the transcript", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const f = init.body as FormData;
      expect([f.get("model"), f.get("mode"), f.get("language_code")]).toEqual(["saaras:v4", "codemix", "hi-IN"]);
      expect((init.headers as Record<string, string>)["api-subscription-key"]).toBe("sk-test-not-real");
      return Response.json({ transcript: "बीस हज़ार" });
    });
    vi.stubGlobal("fetch", fetchMock);
    const r = await (await import("@/app/api/stt/route")).POST(audioReq());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ text: "बीस हज़ार" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.sarvam.ai/speech-to-text");
  });

  it("stt refuses audio over 1 MB", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const r = await (await import("@/app/api/stt/route")).POST(audioReq(1_100_000));
    expect(r.status).toBe(413);
  });

  it("tts streams audio/mpeg; upstream 401 comes back as 401 with no upstream text", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "audio/mpeg" } })));
    const { POST } = await import("@/app/api/tts/route");
    const ok = await POST(json("http://x/api/tts", { text: "नमस्ते" }));
    expect(ok.headers.get("content-type")).toBe("audio/mpeg");
    expect(new Uint8Array(await ok.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));

    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ detail: "invalid key sk-xyz" }, { status: 401 })));
    const bad = await POST(json("http://x/api/tts", { text: "नमस्ते" }));
    expect(bad.status).toBe(401);
    expect(await bad.text()).not.toContain("sk-");
  });

  it("tts refuses text over 400 characters", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const r = await (await import("@/app/api/tts/route")).POST(json("http://x/api/tts", { text: "अ".repeat(401) }));
    expect(r.status).toBe(413);
  });

  it("a slow upstream (over 6 s) is a 504", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw Object.assign(new Error("t"), { name: "TimeoutError" });
    }));
    const r = await (await import("@/app/api/tts/route")).POST(json("http://x/api/tts", { text: "नमस्ते" }));
    expect(r.status).toBe(504);
  });

  it("understand sends temperature 0 with a JSON schema and validates the fields", async () => {
    const fetchMock = vi.fn(async (_u: string, init: RequestInit) => {
      const b = JSON.parse(init.body as string);
      expect(b.temperature).toBe(0);
      expect(b.model).toBe("sarvam-105b-conversations");
      expect(b.response_format.type).toBe("json_schema");
      return Response.json({ choices: [{ message: { content: '{"amount": 20000, "frequency": "hourly", "count": -3}' } }] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const r = await (await import("@/app/api/understand/route")).POST(json("http://x/api/understand", { text: "bees", expectedSlots: ["loan.principal"] }));
    expect(await r.json()).toEqual({ slots: { amount: 20000 } });
  });

  it("understand refuses unknown slots", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const r = await (await import("@/app/api/understand/route")).POST(json("http://x/api/understand", { text: "x", expectedSlots: ["aadhaar"] }));
    expect(r.status).toBe(400);
  });

  it("rate limit per IP per route: 120 a minute for TTS (one request per sentence)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1]))));
    const { POST } = await import("@/app/api/tts/route");
    const codes: number[] = [];
    for (let i = 0; i < 121; i++) codes.push((await POST(json("http://x/api/tts", { text: "जी" }, "9.9.9.9"))).status);
    expect(codes.slice(0, 120).every((c) => c === 200)).toBe(true);
    expect(codes[120]).toBe(429);
    expect((await POST(json("http://x/api/tts", { text: "जी" }, "8.8.8.8"))).status).toBe(200);
  });
});

describe("stt content type", () => {
  it("forwards audio/webm without codec parameters", async () => {
    process.env.SARVAM_API_KEY = "sk-test-not-real";
    let sent = "";
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => {
      sent = ((init.body as FormData).get("file") as Blob).type;
      return Response.json({ transcript: "हाँ" });
    }));
    const f = new FormData();
    f.append("audio", new Blob([new Uint8Array(500)], { type: "audio/webm;codecs=opus" }), "a.webm");
    const r = await (await import("@/app/api/stt/route")).POST(new Request("http://x/api/stt", { method: "POST", body: f }));
    expect(r.status).toBe(200);
    expect(sent).toBe("audio/webm");
  });
});

describe("A1: speaking pace", () => {
  it("clamps ELEVENLABS_SPEED to 0.88..1.0, default 0.94", async () => {
    const { clampSpeed } = await import("../env");
    expect([clampSpeed(undefined), clampSpeed("abc"), clampSpeed("0.7"), clampSpeed("1.2"), clampSpeed("0.92")]).toEqual([0.94, 0.94, 0.88, 1.0, 0.92]);
  });

  it("merges speed into the voice's stored settings, fetched once", async () => {
    process.env.ELEVENLABS_API_KEY = "el-test-not-real";
    process.env.ELEVENLABS_VOICE_ID = "voice1";
    (await import("../providers")).resetVoiceSettings();
    const calls: { url: string; body?: unknown }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body ? JSON.parse(init.body as string) : undefined });
      if (url.endsWith("/settings")) return Response.json({ stability: 0.5, similarity_boost: 0.75, style: 0, use_speaker_boost: true, speed: 1 });
      return new Response(new Uint8Array([1]));
    }));
    const { POST } = await import("@/app/api/tts/route");
    await POST(json("http://x/api/tts", { text: "जी" }));
    await POST(json("http://x/api/tts", { text: "हाँ" }));
    expect(calls.filter((c) => c.url === "https://api.elevenlabs.io/v1/voices/voice1/settings")).toHaveLength(1);
    expect((calls[1].body as { voice_settings: unknown }).voice_settings).toEqual({ stability: 0.5, similarity_boost: 0.75, style: 0, use_speaker_boost: true, speed: 0.94 });
  });

  it("sends speed alone if the settings cannot be read", async () => {
    process.env.ELEVENLABS_API_KEY = "el-test-not-real";
    process.env.ELEVENLABS_VOICE_ID = "voice2";
    process.env.ELEVENLABS_SPEED = "0.9";
    (await import("../providers")).resetVoiceSettings();
    let sent: unknown;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/settings")) return new Response("no", { status: 401 });
      sent = JSON.parse(init.body as string).voice_settings;
      return new Response(new Uint8Array([1]));
    }));
    await (await import("@/app/api/tts/route")).POST(json("http://x/api/tts", { text: "जी" }));
    expect(sent).toEqual({ speed: 0.9 });
    // The failed fetch is remembered: the next line does not wait on it again.
    let settingsCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.endsWith("/settings")) settingsCalls++;
      return new Response(new Uint8Array([1]));
    }));
    await (await import("@/app/api/tts/route")).POST(json("http://x/api/tts", { text: "हाँ" }));
    expect(settingsCalls).toBe(0);
    delete process.env.ELEVENLABS_SPEED;
  });

  it("browser fallback speaks at 0.95", async () => {
    const { BROWSER_RATE } = await import("@/components/voice/capabilities");
    expect(BROWSER_RATE).toBe(0.95);
  });
});
