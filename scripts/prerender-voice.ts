// Pre-renders Sakshi's fixed lines in the live ElevenLabs voice (Phase 5.1 A4).
//
//   npm run voice:prerender            fixed lines -> public/voice/<sha1>.mp3 + manifest.json
//   npm run voice:prerender -- --demo  the Demo screen's lines -> public/audio/*.mp3 + manifest.json
//   add --dry to only count, --max N to stop above N characters
//
// Prints the sentence count and total characters first, and stops unless the total is at most 12,000
// or --yes is passed. Files already rendered in the same voice are kept, so a re-run only pays for new
// lines. Keys are read from .env.local and never printed.

import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { toSpeech } from "../lib/dialogue/templates.hi";
import {
  clampSpeed,
  DEFAULT_MODEL_ID,
  elevenTtsRequest,
  voiceFileName,
  voiceFingerprint,
  voiceSettingsUrl,
  type ElevenVoice,
} from "../lib/server/eleven";
import { cacheTexts, fixedDisplays, type VoiceManifest } from "../lib/voice/voice-cache";
import { offScriptSpeech } from "../lib/dialogue/offscript";

const ROOT = process.cwd();
const argv = process.argv.slice(2);
/** --max N lowers the character cap (Phase 5.3: 6,000); --dry only counts. */
const maxAt = argv.indexOf("--max");
const MAX_CHARS = maxAt >= 0 ? Number(argv[maxAt + 1]) : 12_000;
const FORMAT = "mp3_44100_64" as const;
const args = new Set(process.argv.slice(2));
const YES = args.has("--yes");
const DEMO = args.has("--demo");
const DRY = args.has("--dry");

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
const voiceId = env.ELEVENLABS_VOICE_ID;
if (!key || !voiceId) {
  console.error("ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID must be set in .env.local. Nothing rendered.");
  process.exit(1);
}
const sakshi: ElevenVoice = { key, voiceId, modelId: env.ELEVENLABS_MODEL_ID || DEFAULT_MODEL_ID, speed: clampSpeed(env.ELEVENLABS_SPEED) };

async function settingsFor(id: string): Promise<Record<string, unknown>> {
  try {
    const r = await fetch(voiceSettingsUrl(id), { headers: { "xi-api-key": key, Accept: "application/json" } });
    return r.ok ? ((await r.json()) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Characters used this billing period, if the key may read it. */
async function charactersUsed(): Promise<number | undefined> {
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": key } });
    if (!r.ok) return undefined;
    const b = (await r.json()) as { character_count?: unknown };
    return typeof b.character_count === "number" ? b.character_count : undefined;
  } catch {
    return undefined;
  }
}

async function render(v: ElevenVoice, settings: Record<string, unknown>, text: string): Promise<Buffer> {
  for (let attempt = 0; ; attempt++) {
    const { url, init } = elevenTtsRequest(v, settings, text, FORMAT);
    const res = await fetch(url, init);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    await res.body?.cancel().catch(() => {});
    if (attempt < 2 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    throw new Error(`ElevenLabs ${res.status}`);
  }
}

async function pool<T>(items: T[], n: number, fn: (x: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i], i);
      }
    }),
  );
}

function gate(count: number, chars: number, what: string): boolean {
  console.log(`${what}: ${count} sentences, ${chars} characters to render.`);
  if (!count || DRY) return false;
  if (chars > MAX_CHARS && !YES) {
    console.log(`Over ${MAX_CHARS} characters. Re-run with --yes to render anyway.`);
    return false;
  }
  return true;
}

async function fixedLines() {
  const dir = path.join(ROOT, "public", "voice");
  const manifestFile = path.join(dir, "manifest.json");
  const src = readFileSync(path.join(ROOT, "lib", "dialogue", "templates.hi.ts"), "utf8");
  // Phase 5.2 A2: the golden answers (Hindi and English) and the no-answer template play instantly too.
  // Finale A6: the exact result lines of the Pappu and Cred calls (data/voice-extra.json, kept in step by a test).
  const extra: string[] = JSON.parse(readFileSync(path.join(ROOT, "data", "voice-extra.json"), "utf8")).speak;
  const texts = cacheTexts([...fixedDisplays(src).map(toSpeech), ...offScriptSpeech(), ...extra]);
  const fp = voiceFingerprint(sakshi);
  const old: VoiceManifest | null = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : null;
  const lines: Record<string, string> = {};
  const todo: string[] = [];
  for (const t of texts) {
    const f = voiceFileName(t, sakshi);
    if (old?.voice === fp && old.lines[t] === f && existsSync(path.join(dir, f))) lines[t] = f;
    else todo.push(t);
  }
  const total = texts.reduce((a, t) => a + t.length, 0);
  console.log(`Fixed lines: ${texts.length} sentences, ${total} characters in all; ${texts.length - todo.length} already rendered.`);
  const chars = todo.reduce((a, t) => a + t.length, 0);
  if (todo.length && !gate(todo.length, chars, "To render")) return;
  const settings = await settingsFor(sakshi.voiceId);
  let failed = 0;
  await pool(todo, 3, async (t, i) => {
    try {
      const f = voiceFileName(t, sakshi);
      writeFileSync(path.join(dir, f), await render(sakshi, settings, t));
      lines[t] = f;
      process.stdout.write(`\r${i + 1}/${todo.length}`);
    } catch (e) {
      failed++;
      console.warn(`\nnot rendered (${e instanceof Error ? e.message : "error"}): ${t.slice(0, 40)}`);
    }
  });
  if (todo.length) process.stdout.write("\n");
  const sorted = Object.fromEntries(Object.entries(lines).sort(([a], [b]) => a.localeCompare(b)));
  const manifest: VoiceManifest = { version: 1, voice: fp, format: FORMAT, lines: sorted };
  writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
  // Files from an older voice or a removed line.
  const keep = new Set(Object.values(sorted));
  for (const f of readdirSync(dir)) if (f.endsWith(".mp3") && !keep.has(f)) unlinkSync(path.join(dir, f));
  const bytes = readdirSync(dir).reduce((a, f) => a + readFileSync(path.join(dir, f)).length, 0);
  console.log(`public/voice: ${Object.keys(sorted).length} lines, ${(bytes / 1024 / 1024).toFixed(2)} MB${failed ? `, ${failed} failed` : ""}.`);
}

interface DemoRow {
  file: string;
  speaker: "sakshi" | "ramesh";
  text: string;
}

function demoRows(): DemoRow[] {
  const md = readFileSync(path.join(ROOT, "public", "audio", "README.md"), "utf8");
  const rows: DemoRow[] = [];
  for (const l of md.split("\n")) {
    const m = l.match(/^\|\s*\d+\s*\|\s*`([\w-]+\.mp3)`\s*\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|\s*$/);
    if (!m) continue;
    rows.push({ file: m[1], speaker: m[2] === "साक्षी" ? "sakshi" : "ramesh", text: m[3].replace(/\\\|/g, "|") });
  }
  return rows;
}

async function demoLines() {
  const dir = path.join(ROOT, "public", "audio");
  const rows = demoRows();
  const ramesh: ElevenVoice | null = env.RAMESH_VOICE_ID ? { ...sakshi, voiceId: env.RAMESH_VOICE_ID } : null;
  if (!ramesh) console.log("RAMESH_VOICE_ID is not set: Ramesh's lines are skipped (the demo shows them as captions).");
  const wanted = rows.filter((r) => r.speaker === "sakshi" || ramesh);
  const todo = wanted.filter((r) => args.has("--force") || !existsSync(path.join(dir, r.file)));
  const chars = todo.reduce((a, r) => a + r.text.length, 0);
  if (todo.length && gate(todo.length, chars, "Demo lines to render")) {
    const settings = { sakshi: await settingsFor(sakshi.voiceId), ramesh: ramesh ? await settingsFor(ramesh.voiceId) : {} };
    await pool(todo, 3, async (r, i) => {
      try {
        const v = r.speaker === "sakshi" ? sakshi : ramesh!;
        writeFileSync(path.join(dir, r.file), await render(v, settings[r.speaker], r.text));
        process.stdout.write(`\r${i + 1}/${todo.length}`);
      } catch (e) {
        console.warn(`\nnot rendered (${e instanceof Error ? e.message : "error"}): ${r.file}`);
      }
    });
    process.stdout.write("\n");
  } else if (!todo.length) {
    console.log("Demo lines: all present.");
  }
  const files = rows.map((r) => r.file).filter((f) => existsSync(path.join(dir, f)));
  writeFileSync(path.join(dir, "manifest.json"), `${JSON.stringify({ files }, null, 2)}\n`);
  console.log(`public/audio: ${files.length} of ${rows.length} demo lines have a file.`);
}

async function main() {
  const before = await charactersUsed();
  if (DEMO) await demoLines();
  else await fixedLines();
  const after = await charactersUsed();
  if (before !== undefined && after !== undefined) console.log(`Characters billed by ElevenLabs for this run: ${after - before}.`);
  else console.log("ElevenLabs usage not readable with this key; see the dashboard for credits used.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
