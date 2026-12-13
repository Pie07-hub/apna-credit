// Finale A6: the result starts fast. A short cached first sentence, and the exact result lines of the
// demo calls (Pappu, Cred) pre-rendered. UPDATE_VOICE_EXTRA=1 rewrites data/voice-extra.json.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { newSession, step, type Session } from "@/lib/dialogue";
import { RESULT_OPENER } from "@/lib/dialogue/templates.hi";
import { speechChunks } from "@/lib/voice/sentences";
import { cachePlan, cacheTexts, type VoiceManifest } from "@/lib/voice/voice-cache";

function resultSpeak(door: "purana" | undefined, lines: string[], userName?: string): string {
  let s: Session = step(newSession(), { type: "start", consented: true, door, userName }).session;
  let speak = "";
  for (const t of lines) {
    const r = step(s, { type: "text", text: t });
    s = r.session;
    if (r.replies.some((x) => x.cards.some((c) => c.type === "cost"))) speak = r.replies.map((x) => x.speak).join(" ");
  }
  return speak;
}

const PAPPU = ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं", "हाँ"];
const PAPPU_DEMO = ["पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ, बासठ दिन दे चुका हूँ।", "सौ दिन।", "नहीं।", "हाँ।"];
const CRED = [
  "मैंने ₹1,00,000 लिए थे Cred platform से।", "मैं ₹7000 महीने की किश्त देता हूँ।", "मुझे 18 महीने तक किस्त देनी है।",
  "हाँ, इन लोगों ने ₹2000 processing fee के नाम से काटे थे।", "हाँ, यह सही है, बिल्कुल सही है।",
];
const extra = () => [
  resultSpeak("purana", PAPPU),
  resultSpeak("purana", PAPPU_DEMO),
  resultSpeak("purana", PAPPU_DEMO, "रमेश"),
  resultSpeak("purana", CRED),
];

describe("A6: the result line starts fast", () => {
  it("the first sentence is short and cached", () => {
    for (const sp of extra()) {
      expect(sp.startsWith(RESULT_OPENER)).toBe(true);
      expect(speechChunks(sp)[0]).toBe(RESULT_OPENER);
    }
    expect(cacheTexts([])).toContain(RESULT_OPENER);
  });
  it("data/voice-extra.json holds the exact demo result lines, under 3,000 characters", () => {
    const file = path.join(process.cwd(), "data", "voice-extra.json");
    const speak = extra();
    if (process.env.UPDATE_VOICE_EXTRA === "1" || !existsSync(file)) writeFileSync(file, `${JSON.stringify({ speak }, null, 2)}\n`);
    expect(JSON.parse(readFileSync(file, "utf8")).speak).toEqual(speak);
    const chars = cacheTexts(speak).filter((t) => !cacheTexts([]).includes(t)).reduce((a, t) => a + t.length, 0);
    expect(chars).toBeLessThan(3000);
  });
  it("every chunk of those lines plays from the static cache", () => {
    const m: VoiceManifest = JSON.parse(readFileSync(path.join(process.cwd(), "public", "voice", "manifest.json"), "utf8"));
    for (const sp of extra()) for (const c of speechChunks(sp)) expect(cachePlan(m, c), c.slice(0, 40)).not.toBeNull();
  });
});
