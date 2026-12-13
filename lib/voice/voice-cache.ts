// Pre-rendered voice for fixed lines (Phase 5.1 A4). Pure, no browser or server APIs.
// scripts/prerender-voice.ts renders every fixed sentence once into public/voice/<sha1>.mp3 and writes
// public/voice/manifest.json, which maps the exact speak text to its file. The speaker looks a chunk up
// there before calling /api/tts: a hit plays a static file, costs no credits and starts at once.

import { sentences, speechChunks } from "./sentences";

/** Short acknowledgments played when a reply is slow (A3). Never captions, never the transcript. */
export const FILLERS = ["जी।", "अच्छा।", "जी, एक सेकंड।"] as const;
export type Filler = (typeof FILLERS)[number];
/** Said after a second empty or noise turn in a row (C). */
export const LISTENING_LINE = "जी, मैं सुन रही हूँ। बोलिए।";
/** Finale A6: the result's first sentence (same text as RESULT_OPENER in lib/dialogue/templates.hi.ts). */
const RESULT_OPENER = "जी, हिसाब तैयार है।";
/** Finale A1: said after the watchdog cancels a stuck turn (kept in lib/voice/turn.ts with its timers). */
const WATCHDOG_LINE = "माफ़ कीजिए, एक बार फिर बोलिए।";
/** Phase 5.3 (I-2): said after two empty turns in a row; the text box opens with it. */
export const NO_VOICE_LINE = "मुझे आपकी आवाज़ नहीं आ रही। फिर से बोलिए, या नीचे लिखकर बताइए।";

export interface VoiceManifest {
  version: 1;
  /** sha1(voiceId|modelId|speed): files are used only when this matches the live voice. */
  voice: string;
  format: string;
  /** speak text -> file name under /voice/. */
  lines: Record<string, string>;
}

/**
 * Display strings of every line() in templates.hi.ts whose first argument is a plain string literal,
 * that is, a line with no interpolated value.
 */
export function fixedDisplays(source: string): string[] {
  const re = /\bline\(\s*("(?:[^"\\\n]|\\.)*"|`[^`$\\]*`)\s*,/g;
  const out: string[] = [];
  for (const m of source.matchAll(re)) out.push(m[1].startsWith('"') ? (JSON.parse(m[1]) as string) : m[1].slice(1, -1));
  return [...new Set(out)];
}

/**
 * Every text to render: the speech chunks and single sentences of each fixed line, the fillers and the
 * listening line. Chunks match a reply said on its own; sentences let a joined reply still hit.
 */
export function cacheTexts(fixedSpeak: string[]): string[] {
  const out = new Set<string>();
  for (const sp of [...fixedSpeak, LISTENING_LINE, NO_VOICE_LINE, WATCHDOG_LINE, RESULT_OPENER]) {
    for (const c of speechChunks(sp)) out.add(c);
    for (const s of sentences(sp)) out.add(s);
  }
  for (const f of FILLERS) out.add(f);
  return [...out];
}

/**
 * The static files that say this chunk, in order: the chunk itself, or each of its sentences when every
 * one is cached. null means ask /api/tts.
 */
export function cachePlan(m: VoiceManifest | null | undefined, chunk: string): string[] | null {
  if (!m) return null;
  const whole = m.lines[chunk];
  if (whole) return [`/voice/${whole}`];
  const parts = sentences(chunk);
  if (parts.length < 2) return null;
  const files = parts.map((s) => m.lines[s]);
  return files.every(Boolean) ? files.map((f) => `/voice/${f}`) : null;
}

export const cachedLineCount = (m: VoiceManifest | null | undefined) => (m ? Object.keys(m.lines).length : 0);
