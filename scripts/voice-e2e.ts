// Phase 5.2 F3: synthetic voice end to end.
//
//   BASE_URL=https://apna-credit.vercel.app npx tsx scripts/voice-e2e.ts          render, then test
//   BASE_URL=... npx tsx scripts/voice-e2e.ts --dry                               only count characters
//
// 40 short borrower answers are rendered with ElevenLabs in Sakshi's voice and, if the account has one,
// a Hindi male voice. Each is sent clean and with pink noise at 10 dB SNR (ffmpeg) to /api/stt, and the
// transcript goes into the real reducer at the question it answers. The slots are compared with what was
// said. Stops before rendering if the total would pass 8,000 characters. Renders are kept in
// .voice-e2e/ (git-ignored), so a re-run pays nothing. Keys are read from .env.local and never printed.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { newSession, step, type Session } from "../lib/dialogue";
import { clampSpeed, DEFAULT_MODEL_ID, elevenTtsRequest, type ElevenVoice } from "../lib/server/eleven";

const ROOT = process.cwd();
const OUT = path.join(ROOT, ".voice-e2e");
const MAX_CHARS = 8_000;
const BASE = (process.env.BASE_URL ?? "").replace(/\/$/, "");
const DRY = process.argv.includes("--dry");
const SNR_DB = 10;

// ---------- the 40 lines ----------

type Door = "naya" | "purana";
interface Case {
  id: string;
  door: Door;
  /** Text turns that bring the call to the question this line answers. */
  setup: string[];
  /** What the borrower says. */
  say: string;
  /** Slot paths and the values the answer must leave. */
  expect: Record<string, unknown>;
}

const P20 = ["बीस हज़ार लिए थे"];
const P20D = [...P20, "रोज़ दो सौ बीस देता हूँ"];
const P20M = [...P20, "हर महीने दो हज़ार"];
const P20W = [...P20, "हर हफ़्ते ग्यारह सौ"];
const PAPPU = ["पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ", "सौ दिन", "नहीं"];
const NEED = ["दुकान के लिए पचास हज़ार चाहिए"];
const PROFILE = [...NEED, "नहीं", "हाँ, पूछिए", "नहीं"];
const ASSETS = [...PROFILE, "रोज़ दो हज़ार", "रोज़ एक हज़ार"];

const CASES: Case[] = [
  // The amount taken (old loan).
  { id: "p-pappu", door: "purana", setup: [], say: "पप्पू भाई से बीस हज़ार लिए थे", expect: { "loan.principal": 20000 } },
  { id: "p-dedh", door: "purana", setup: [], say: "डेढ़ लाख लिए थे", expect: { "loan.principal": 150000 } },
  { id: "p-25k", door: "purana", setup: [], say: "पच्चीस हज़ार", expect: { "loan.principal": 25000 } },
  { id: "p-cred", door: "purana", setup: [], say: "Cred से पचास हज़ार लिए थे", expect: { "loan.principal": 50000 } },
  { id: "p-sadhe", door: "purana", setup: [], say: "साढ़े तीन हज़ार लिए थे", expect: { "loan.principal": 3500 } },
  { id: "p-10k", door: "purana", setup: [], say: "दस हज़ार", expect: { "loan.principal": 10000 } },
  { id: "p-1l20", door: "purana", setup: [], say: "एक लाख बीस हज़ार लिए थे", expect: { "loan.principal": 120000 } },
  { id: "p-1500", door: "purana", setup: [], say: "पंद्रह सौ लिए थे", expect: { "loan.principal": 1500 } },
  { id: "p-dhai", door: "purana", setup: [], say: "ढाई लाख", expect: { "loan.principal": 250000 } },
  { id: "p-70k", door: "purana", setup: [], say: "सत्तर हज़ार लिए थे", expect: { "loan.principal": 70000 } },
  // The instalment.
  { id: "i-220", door: "purana", setup: P20, say: "रोज़ दो सौ बीस देता हूँ", expect: { "loan.instalment": 220, "loan.frequency": "daily" } },
  { id: "i-1100w", door: "purana", setup: P20, say: "हर हफ़्ते ग्यारह सौ", expect: { "loan.instalment": 1100, "loan.frequency": "weekly" } },
  { id: "i-5000m", door: "purana", setup: P20, say: "महीने के पाँच हज़ार", expect: { "loan.instalment": 5000, "loan.frequency": "monthly" } },
  { id: "i-300", door: "purana", setup: P20, say: "रोज़ तीन सौ", expect: { "loan.instalment": 300, "loan.frequency": "daily" } },
  { id: "i-1250m", door: "purana", setup: P20, say: "हर महीने बारह सौ पचास", expect: { "loan.instalment": 1250, "loan.frequency": "monthly" } },
  { id: "i-800w", door: "purana", setup: P20, say: "हफ़्ते के आठ सौ देती हूँ", expect: { "loan.instalment": 800, "loan.frequency": "weekly" } },
  // The number of instalments.
  { id: "c-100d", door: "purana", setup: P20D, say: "सौ दिन", expect: { "loan.count": 100 } },
  { id: "c-60d", door: "purana", setup: P20D, say: "साठ दिन", expect: { "loan.count": 60 } },
  { id: "c-120d", door: "purana", setup: P20D, say: "एक सौ बीस दिन", expect: { "loan.count": 120 } },
  { id: "c-12m", door: "purana", setup: P20M, say: "बारह महीने", expect: { "loan.count": 12 } },
  { id: "c-1y", door: "purana", setup: P20M, say: "एक साल", expect: { "loan.count": 12 } },
  { id: "c-24m", door: "purana", setup: P20M, say: "चौबीस महीने", expect: { "loan.count": 24 } },
  { id: "c-10w", door: "purana", setup: P20W, say: "दस हफ़्ते", expect: { "loan.count": 10 } },
  // Fees.
  { id: "f-500", door: "purana", setup: [...P20D, "सौ दिन"], say: "पाँच सौ फ़ीस कटी थी", expect: { "loan.fees": 500 } },
  { id: "f-none", door: "purana", setup: [...P20D, "सौ दिन"], say: "कोई फ़ीस नहीं कटी", expect: { "loan.fees": 0 } },
  { id: "f-1000", door: "purana", setup: [...P20D, "सौ दिन"], say: "हज़ार रुपये कटे थे", expect: { "loan.fees": 1000 } },
  // The read-back and after the result.
  { id: "k-yes", door: "purana", setup: PAPPU, say: "हाँ, सही है", expect: { "results.door2.cost.totalRepay": 22000 } },
  { id: "k-fix", door: "purana", setup: PAPPU, say: "नहीं, रोज़ ढाई सौ", expect: { "loan.instalment": 250 } },
  { id: "k-left", door: "purana", setup: [...PAPPU, "हाँ"], say: "बासठ दिन दे चुका हूँ, कितना बचा?", expect: { "results.door2.balance.remainingAmount": 8360 } },
  // New loan: amount and purpose, the offer.
  { id: "n-shop", door: "naya", setup: [], say: "दुकान के लिए पचास हज़ार चाहिए", expect: { "need.amount": 50000, "need.purpose": "business" } },
  { id: "n-wed", door: "naya", setup: [], say: "शादी के लिए एक लाख चाहिए", expect: { "need.amount": 100000, "need.purpose": "personal" } },
  { id: "n-fees", door: "naya", setup: [], say: "बच्चों की फ़ीस के लिए बीस हज़ार चाहिए", expect: { "need.amount": 20000, "need.purpose": "personal" } },
  { id: "n-dedh", door: "naya", setup: [], say: "दुकान के लिए डेढ़ लाख चाहिए", expect: { "need.amount": 150000 } },
  {
    id: "n-offer",
    door: "naya",
    setup: [],
    say: "एक app तीस हज़ार दे रहा है, छह महीने तक हर महीने छह हज़ार",
    expect: { "offer.principal": 30000, "offer.instalment": 6000, "offer.count": 6 },
  },
  // Earnings, household, assets.
  { id: "e-earn", door: "naya", setup: PROFILE, say: "रोज़ दो हज़ार कमाता हूँ", expect: { "profile.dailyEarnings": 2000 } },
  { id: "e-house", door: "naya", setup: [...PROFILE, "रोज़ दो हज़ार"], say: "घर का खर्च रोज़ एक हज़ार", expect: { "profile.dailyHouseholdSpend": 1000 } },
  { id: "a-gold", door: "naya", setup: ASSETS, say: "सोना है", expect: { "assets.gold": true } },
  { id: "a-both", door: "naya", setup: ASSETS, say: "FD और सोना दोनों हैं", expect: { "assets.gold": true, "assets.fd": true } },
  { id: "a-none", door: "naya", setup: ASSETS, say: "नहीं, कुछ नहीं है", expect: { "assets.gold": false, "assets.fd": false } },
  { id: "a-goldv", door: "naya", setup: [...ASSETS, "सोना है"], say: "लगभग एक लाख का", expect: { "assets.goldValue": 100000 } },
];

// ---------- the reducer at the right question ----------

function at(c: Case): Session {
  let s = step(newSession(), { type: "start", consented: true, door: c.door }).session;
  for (const t of c.setup) s = step(s, { type: "text", text: t }).session;
  return s;
}

function get(s: Session, p: string): unknown {
  const root: Record<string, unknown> = { ...s.slots, results: s.results };
  return p.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), root);
}

/** The keys the answer got wrong, after the transcript goes into the reducer. */
function judge(c: Case, transcript: string): string[] {
  let s = step(at(c), { type: "text", text: transcript }).session;
  // "आपने सोना कहा?" or a check question: the borrower says हाँ, as on a real call.
  if (s.flags.goldCheck) s = step(s, { type: "text", text: "हाँ" }).session;
  return Object.entries(c.expect)
    .filter(([k, v]) => get(s, k) !== v)
    .map(([k, v]) => `${k}=${JSON.stringify(get(s, k))} (want ${JSON.stringify(v)})`);
}

// ---------- ElevenLabs ----------

function readEnvLocal(): Record<string, string> {
  const file = path.join(ROOT, ".env.local");
  const out: Record<string, string> = {};
  if (!existsSync(file)) return out;
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = raw.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2].replace(/\s+#.*$/, "");
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1);
    if (v) out[m[1]] = v;
  }
  return out;
}

const env = { ...readEnvLocal(), ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v)) } as Record<string, string>;
const key = env.ELEVENLABS_API_KEY;

interface VoiceInfo {
  voice_id: string;
  name: string;
  labels?: Record<string, string>;
  verified_languages?: { language?: string }[];
}

async function hindiMale(exclude: string): Promise<VoiceInfo | undefined> {
  const r = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": key } });
  if (!r.ok) return undefined;
  const { voices } = (await r.json()) as { voices: VoiceInfo[] };
  const male = voices.filter((v) => v.voice_id !== exclude && /male/i.test(v.labels?.gender ?? "") && !/female/i.test(v.labels?.gender ?? ""));
  const hindi = (v: VoiceInfo) =>
    /hi|hindi/i.test(v.labels?.language ?? "") || /indian|hindi/i.test(`${v.labels?.accent ?? ""} ${v.labels?.description ?? ""} ${v.name}`) || (v.verified_languages ?? []).some((l) => l.language === "hi");
  return male.find(hindi);
}

async function render(v: ElevenVoice, text: string, file: string) {
  if (existsSync(file)) return 0;
  for (let attempt = 0; ; attempt++) {
    const { url, init } = elevenTtsRequest(v, {}, text, "mp3_44100_64");
    const res = await fetch(url, init);
    if (res.ok) {
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      return text.length;
    }
    await res.body?.cancel().catch(() => {});
    if (attempt < 2 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    throw new Error(`ElevenLabs ${res.status}`);
  }
}

// ---------- audio ----------

function hasFfmpeg() {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** Mean volume in dB, from ffmpeg's volumedetect (it prints to stderr). */
function meanDb(file: string): number {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" });
  const m = /mean_volume:\s*(-?[\d.]+) dB/.exec(`${r.stdout}${r.stderr}`);
  if (!m) throw new Error(`no volume for ${file}`);
  return Number(m[1]);
}

/** 16 kHz mono WAV, clean. */
function toWav(mp3: string, wav: string) {
  if (!existsSync(wav)) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", mp3, "-ac", "1", "-ar", "16000", wav]);
}

/** The same WAV with pink noise at SNR_DB below the speech's mean level. */
function withNoise(wav: string, noisy: string) {
  if (existsSync(noisy)) return;
  const noise = noisy.replace(/\.wav$/, ".pink.wav");
  const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav], { encoding: "utf8" }).trim());
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `anoisesrc=color=pink:duration=${dur.toFixed(2)}:sample_rate=16000:amplitude=0.5`, "-ac", "1", noise]);
  const gain = meanDb(wav) - SNR_DB - meanDb(noise);
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-i", wav, "-i", noise,
    "-filter_complex", `[1:a]volume=${gain.toFixed(2)}dB[n];[0:a][n]amix=inputs=2:duration=first:normalize=0`,
    "-ac", "1", "-ar", "16000", noisy,
  ]);
}

// ---------- STT ----------

async function stt(file: string, sid: string): Promise<string | { error: number }> {
  for (let attempt = 0; ; attempt++) {
    const fd = new FormData();
    fd.append("audio", new Blob([readFileSync(file)], { type: "audio/wav" }), "turn.wav");
    const res = await fetch(`${BASE}/api/stt`, { method: "POST", headers: { "x-ac-session": sid }, body: fd, signal: AbortSignal.timeout(20000) });
    if (res.ok) return ((await res.json()) as { text: string }).text;
    if (res.status === 429 && attempt < 4) {
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
      continue;
    }
    return { error: res.status };
  }
}

// ---------- run ----------

async function main() {
  // The cases must pass as text first, or a voice miss would be blamed on the voice.
  const bad = CASES.map((c) => [c.id, judge(c, c.say)] as const).filter(([, w]) => w.length);
  if (bad.length) {
    for (const [id, w] of bad) console.error(`text check failed: ${id}: ${w.join(", ")}`);
    process.exit(1);
  }
  if (!key || !env.ELEVENLABS_VOICE_ID) {
    console.error("ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID must be set in .env.local.");
    process.exit(1);
  }
  const base = { key, modelId: env.ELEVENLABS_MODEL_ID || DEFAULT_MODEL_ID, speed: clampSpeed(env.ELEVENLABS_SPEED) };
  const voices: { label: string; v: ElevenVoice }[] = [{ label: "Sakshi", v: { ...base, voiceId: env.ELEVENLABS_VOICE_ID } }];
  const male = await hindiMale(env.ELEVENLABS_VOICE_ID);
  if (male) voices.push({ label: `male (${male.name})`, v: { ...base, voiceId: male.voice_id } });
  else console.log("No Hindi male voice on this account; Sakshi only.");

  mkdirSync(OUT, { recursive: true });
  const file = (vi: number, c: Case, kind: string) => {
    const h = createHash("sha1").update(`${voices[vi].v.voiceId}|${voices[vi].v.modelId}|${c.say}`).digest("hex").slice(0, 16);
    return path.join(OUT, `${h}.${kind}`);
  };
  const toRender = voices.flatMap((_, vi) => CASES.filter((c) => !existsSync(file(vi, c, "mp3"))).map((c) => c.say.length));
  const chars = toRender.reduce((a, b) => a + b, 0);
  console.log(`${CASES.length} lines × ${voices.length} voice(s); ${toRender.length} to render, ${chars} characters.`);
  if (chars > MAX_CHARS) {
    console.error(`That passes ${MAX_CHARS} characters. Nothing rendered.`);
    process.exit(1);
  }
  if (DRY) return;
  if (!BASE) {
    console.error("Set BASE_URL to test the renders through /api/stt.");
    process.exit(2);
  }

  let rendered = 0;
  for (let vi = 0; vi < voices.length; vi++) for (const c of CASES) rendered += await render(voices[vi].v, c.say, file(vi, c, "mp3"));
  const noise = hasFfmpeg();
  if (!noise) console.log("ffmpeg not found: clean audio only, as WAV is needed for the noisy runs.");

  const sid = randomUUID();
  const rows: { voice: string; kind: string; id: string; said: string; heard: string; wrong: string[] }[] = [];
  for (let vi = 0; vi < voices.length; vi++) {
    for (const c of CASES) {
      const mp3 = file(vi, c, "mp3");
      const kinds: [string, string][] = [];
      if (noise) {
        const wav = file(vi, c, "wav");
        toWav(mp3, wav);
        kinds.push(["clean", wav]);
        const noisy = file(vi, c, `snr${SNR_DB}.wav`);
        withNoise(wav, noisy);
        kinds.push(["noisy", noisy]);
      } else kinds.push(["clean", mp3]);
      for (const [kind, f] of kinds) {
        const heard = await stt(f, sid);
        const text = typeof heard === "string" ? heard : "";
        const wrong = typeof heard === "string" ? judge(c, text) : [`STT ${heard.error}`];
        rows.push({ voice: voices[vi].label, kind, id: c.id, said: c.say, heard: text, wrong });
        await new Promise((r) => setTimeout(r, 1100));
      }
    }
  }

  console.log("\nAccuracy (slots right after the transcript goes into the reducer):");
  for (const v of voices.map((x) => x.label)) {
    for (const kind of ["clean", "noisy"]) {
      const rs = rows.filter((r) => r.voice === v && r.kind === kind);
      if (rs.length) console.log(`  ${v}, ${kind}: ${rs.filter((r) => !r.wrong.length).length}/${rs.length}`);
    }
  }
  for (const kind of ["clean", "noisy"]) {
    const rs = rows.filter((r) => r.kind === kind);
    if (rs.length) console.log(`  all, ${kind}: ${rs.filter((r) => !r.wrong.length).length}/${rs.length} (${Math.round((rs.filter((r) => !r.wrong.length).length / rs.length) * 1000) / 10}%)`);
  }
  console.log("\nMisses:");
  for (const r of rows.filter((x) => x.wrong.length)) console.log(`  [${r.voice}, ${r.kind}] ${r.id}: said "${r.said}", heard "${r.heard}" -> ${r.wrong.join(", ")}`);
  console.log(`\nElevenLabs characters rendered this run: ${rendered}.`);
}

main();
