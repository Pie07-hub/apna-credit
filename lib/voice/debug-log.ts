// Phase 5.2 E: the debug transcript. Pure formatting; the log itself lives in browser memory only and is
// never sent to the server.

export interface DebugTiming {
  via?: string;
  stt?: string;
  sttMs?: number;
  understandMs?: number;
  tts?: string;
  ttsFirstByteMs?: number;
  toFirstAudioMs?: number;
  endWaitMs?: number;
  totalMs?: number;
  cache?: string;
  filler?: number;
}

export interface DebugTurn {
  n: number;
  /** What was heard or typed (or the button pressed). */
  heard: string;
  /** Sakshi's reply as shown. */
  reply: string;
  /** The question pending when the user spoke, and its answer type. */
  ask?: string;
  type?: string;
  /** golden:<id>, live, fallback, or rules. */
  answer: string;
  timing: DebugTiming;
}

const ms = (v?: number) => (v === undefined ? "-" : `${Math.round(v)}ms`);

/** One line of timings: "voice · stt 820ms · understand - · tts 310ms (hit) · first audio 1140ms". */
export function timingLine(t: DebugTiming): string {
  const parts = [
    t.via ?? "-",
    `stt ${ms(t.sttMs)}${t.stt ? ` (${t.stt})` : ""}`,
    `understand ${ms(t.understandMs)}`,
    `tts ${ms(t.ttsFirstByteMs)}${t.tts ? ` (${t.tts}${t.cache ? `, ${t.cache}` : ""})` : ""}`,
    `end wait ${ms(t.endWaitMs)}`,
    `first audio ${ms(t.toFirstAudioMs)}`,
    `total ${ms(t.totalMs)}`,
  ];
  if (t.filler) parts.push("filler");
  return parts.join(" · ");
}

/** The text "Copy transcript" puts on the clipboard. */
export function formatDebugTranscript(turns: DebugTurn[], meta: { when?: string; stage?: boolean } = {}): string {
  const head = [`Apna Credit debug transcript${meta.when ? ` · ${meta.when}` : ""}${meta.stage ? " · stage" : ""}`, ""];
  const body = turns.flatMap((t) => [
    `#${t.n} ask: ${t.ask ?? "-"} (${t.type ?? "-"}) · answer: ${t.answer}`,
    `  heard: ${t.heard}`,
    `  reply: ${t.reply}`,
    `  timing: ${timingLine(t.timing)}`,
    "",
  ]);
  return [...head, ...body].join("\n");
}
