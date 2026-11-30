// Builds the demo from the live engine: the script's user lines go through the real machine,
// and every app line shown is the machine's own reply. Nothing numeric is copied from the script.

import script from "@/data/demo-script.json";
import { newSession, step, type Card, type Session } from "@/lib/dialogue";
import type { Door } from "@/lib/nlu";

export interface DemoLine {
  n: number;
  speaker: "app" | "user";
  display: string;
  speak: string;
  en: string;
  audio?: string;
  cards: Card[];
  door?: Door;
  /** True when the door changed from Door 2 to Door 1 at or before this line. */
  bridged: boolean;
}

interface ScriptLine {
  n: number;
  speaker: "app" | "user";
  display: string;
  speak: string;
  en: string;
  audio?: string;
}

export const DEMO_NAME = (script as { persona: { userName: string } }).persona.userName;

export function buildDemo(): DemoLine[] {
  const lines = (script as { lines: ScriptLine[] }).lines;
  const out: DemoLine[] = [];
  let s: Session = newSession({ subtitles: true, demo: true });
  let firstDoor: Door | undefined;
  const appQueue: { display: string; speak: string; en: string; cards: Card[] }[] = [];
  const push = (session: Session, replies: { display: string; speak: string; en: string; cards: Card[] }[]) => {
    s = session;
    firstDoor ??= s.door;
    appQueue.push(...replies);
  };
  const r0 = step(s, { type: "start", userName: DEMO_NAME });
  push(r0.session, r0.replies);

  for (const l of lines) {
    if (l.speaker === "user") {
      out.push({ ...l, cards: [], door: s.door, bridged: !!firstDoor && s.door !== firstDoor });
      const r = step(s, { type: "text", text: l.display });
      push(r.session, r.replies);
      continue;
    }
    const reply = appQueue.shift();
    if (!reply) continue;
    out.push({
      n: l.n,
      speaker: "app",
      display: reply.display,
      speak: reply.speak,
      en: reply.en,
      audio: l.audio,
      cards: reply.cards,
      door: s.door,
      bridged: !!firstDoor && s.door !== firstDoor,
    });
  }
  return out;
}

const RESULT = new Set(["cost", "offer", "options", "nextSteps"]);

/** The next line that shows a result card, for "सीधे नतीजे पर जाएँ". */
export function nextResult(lines: DemoLine[], from: number): number {
  for (let i = from + 1; i < lines.length; i++) if (lines[i].cards.some((c) => RESULT.has(c.type))) return i;
  return lines.length - 1;
}
