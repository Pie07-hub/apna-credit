// Phase 5.2 F2: load test against a running site.
//
//   BASE_URL=https://apna-credit.vercel.app npx tsx scripts/loadtest.ts
//   BASE_URL=http://localhost:3000 USERS=5 SECONDS=30 npx tsx scripts/loadtest.ts
//
// Phase 1: USERS virtual users (default 25) for SECONDS (default 120), each with its own ac_sid, all
// from this one IP, as a hall on one Wi-Fi would be. Each loop: warm GETs, 3 × /api/understand,
// 2 × /api/answer, 5 cached voice files, 1 × /api/stt with a cached voice mp3 as the audio.
// Phase 2: the same loop from one shared session for SHARED_SECONDS (default 30), to show the
// per-session limit fires (429). The limiter is in memory per server instance, so on a platform that
// runs several instances the count is split between them and the limit fires later than 60.
// Prints p50 and p95 per route and every status code. Sends only fixed sample sentences, never a
// user's words, and prints no keys (it never reads any).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const BASE = (process.env.BASE_URL ?? "").replace(/\/$/, "");
if (!BASE) {
  console.error("Set BASE_URL, for example BASE_URL=https://apna-credit.vercel.app");
  process.exit(2);
}
const USERS = Number(process.env.USERS ?? 25);
const SECONDS = Number(process.env.SECONDS ?? 120);
const SHARED_SECONDS = Number(process.env.SHARED_SECONDS ?? 30);
const SHARED_USERS = Number(process.env.SHARED_USERS ?? 10);
/** A short pause between calls, as a person speaking and listening would leave. */
const THINK_MS = Number(process.env.THINK_MS ?? 1500);
/** Phase 2 is a burst with no pause, so the per-session limit (60 a minute) is passed quickly. */
const SHARED_THINK_MS = Number(process.env.SHARED_THINK_MS ?? 0);

const SAMPLES = [
  { text: "पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ", expectedSlots: ["loan.principal"] },
  { text: "सौ दिन", expectedSlots: ["loan.count"] },
  { text: "दुकान के लिए पचास हज़ार चाहिए", expectedSlots: ["need.amountPurpose"] },
  { text: "हर हफ़्ते ग्यारह सौ, दस हफ़्ते", expectedSlots: ["loan.instalment"] },
];
const QUESTIONS = ["मुद्रा लोन क्या है?", "CIBIL score क्या होता है?", "क्या आप लोन देते हो?", "KFS क्या है?"];

const manifest = JSON.parse(readFileSync(join(process.cwd(), "public/voice/manifest.json"), "utf8")) as Record<string, unknown>;
const voiceFiles = collectFiles(manifest);
if (voiceFiles.length < 5) throw new Error("public/voice/manifest.json lists fewer than 5 files");
// The smallest cached line that is still a real sentence, as the STT input.
const sttFile = voiceFiles
  .map((f) => ({ f, n: readFileSync(join(process.cwd(), "public", f.replace(/^\//, ""))).length }))
  .filter((x) => x.n > 15000 && x.n < 60000)
  .sort((a, b) => a.n - b.n)[0].f;
const sttBytes = readFileSync(join(process.cwd(), "public", sttFile.replace(/^\//, "")));

function collectFiles(m: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "string" && v.endsWith(".mp3")) out.add(v.startsWith("/") ? v : `/voice/${v}`);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(m);
  return [...out];
}

interface Hit {
  route: string;
  /** 429 is split: 429 is this app's own limiter ("rate limited"), 429u a provider's limit passed on. */
  status: number | "429u";
  ms: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

async function call(hits: Hit[], route: string, url: string, init: RequestInit = {}): Promise<void> {
  const t0 = performance.now();
  let status: Hit["status"] = 0;
  try {
    const res = await fetch(BASE + url, { ...init, signal: AbortSignal.timeout(20000) });
    status = res.status;
    const body = await res.text();
    if (status === 429 && !body.includes("rate limited")) status = "429u";
  } catch (e) {
    status = (e as Error).name === "TimeoutError" ? -1 : -2;
  }
  hits.push({ route, status, ms: performance.now() - t0 });
}

async function loop(hits: Hit[], sid: string, until: number, think = THINK_MS) {
  const h = { "x-ac-session": sid };
  const json = { ...h, "content-type": "application/json" };
  while (Date.now() < until) {
    await Promise.all(["/api/understand?warm=1", "/api/answer?warm=1", "/api/stt?warm=1", "/api/health"].map((u) => call(hits, "GET warm", u, { headers: h })));
    for (let i = 0; i < 3 && Date.now() < until; i++) {
      const s = pick(SAMPLES);
      await call(hits, "POST /api/understand", "/api/understand", { method: "POST", headers: json, body: JSON.stringify(s) });
      await sleep(think);
    }
    for (let i = 0; i < 2 && Date.now() < until; i++) {
      await call(hits, "POST /api/answer", "/api/answer", { method: "POST", headers: json, body: JSON.stringify({ text: pick(QUESTIONS) }) });
      await sleep(think);
    }
    await Promise.all(Array.from({ length: 5 }, () => call(hits, "GET voice mp3", pick(voiceFiles))));
    if (Date.now() >= until) break;
    const fd = new FormData();
    fd.append("audio", new Blob([sttBytes], { type: "audio/mpeg" }), "turn.mp3");
    await call(hits, "POST /api/stt", "/api/stt", { method: "POST", headers: h, body: fd });
    await sleep(think);
  }
}

function pct(xs: number[], p: number) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]);
}

function report(title: string, hits: Hit[], seconds: number) {
  console.log(`\n${title}: ${hits.length} requests in ${seconds}s`);
  const routes = [...new Set(hits.map((h) => h.route))].sort();
  console.log("route                    count   p50 ms   p95 ms   status codes");
  for (const r of routes) {
    const hs = hits.filter((h) => h.route === r);
    const ok = hs.filter((h) => typeof h.status === "number" && h.status >= 200 && h.status < 300).map((h) => h.ms);
    const codes = new Map<Hit["status"], number>();
    for (const x of hs) codes.set(x.status, (codes.get(x.status) ?? 0) + 1);
    const codeText = [...codes.entries()]
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
      .map(([c, n]) => `${c === -1 ? "timeout" : c === -2 ? "network" : c === "429u" ? "429(provider)" : c === 429 ? "429(app limit)" : c}×${n}`)
      .join(" ");
    console.log(`${r.padEnd(24)} ${String(hs.length).padStart(5)} ${String(pct(ok, 50)).padStart(8)} ${String(pct(ok, 95)).padStart(8)}   ${codeText}`);
  }
}

async function main() {
  console.log(`Load test against ${BASE}. STT input: ${sttFile} (${sttBytes.length} bytes).`);
  const a: Hit[] = [];
  const end = Date.now() + SECONDS * 1000;
  await Promise.all(Array.from({ length: USERS }, () => loop(a, randomUUID(), end)));
  report(`Phase 1, ${USERS} users, own sessions`, a, SECONDS);

  const b: Hit[] = [];
  const shared = randomUUID();
  const end2 = Date.now() + SHARED_SECONDS * 1000;
  await Promise.all(Array.from({ length: SHARED_USERS }, () => loop(b, shared, end2, SHARED_THINK_MS)));
  report(`Phase 2, ${SHARED_USERS} users sharing one session`, b, SHARED_SECONDS);
  const limited = b.filter((h) => h.status === 429).length;
  const upstream = [...a, ...b].filter((h) => h.status === "429u").length;
  if (upstream) console.log(`\nProvider limits: ${upstream} requests got a 429 passed on from Sarvam, not from this app's limiter.`);
  console.log(`\nShared session: ${limited} of ${b.length} requests got 429 ${limited ? "(the per-session limit fired)" : "(the limit did NOT fire)"}.`);
}

main();
