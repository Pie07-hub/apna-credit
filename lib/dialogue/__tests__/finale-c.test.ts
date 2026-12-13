// Finale Part C: noise after the intro, bare "धन्यवाद" mid-flow, and the easiest line on the old-loan path.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { newSession, step, type Session } from "@/lib/dialogue";
import { fillerAllowedAt, silentMiss, START_RUN_DOOR_MS, startRunMsFor } from "@/lib/voice/turn";

const go = (s: Session, t: string) => step(s, { type: "text", text: t });
const start = () => step(newSession(), { type: "start", consented: true }).session;
const MISS = "माफ़ कीजिए, मैं समझ नहीं पाई।";

/** The hook's order: step, then the silent-miss rule. Returns what is said (nothing when silent). */
function voiceTurns(lines: string[], via: "voice" | "text" = "voice") {
  let s = start();
  let silent: string | undefined;
  return lines.map((text) => {
    const r = go(s, text);
    const m = silentMiss(silent, { via, text, missed: !!r.missed && r.session.ask === s.ask, ask: s.ask });
    silent = m.next;
    if (m.silent) return { said: [] as string[], ask: s.ask };
    s = r.session;
    return { said: r.replies.map((x) => x.display), ask: s.ask };
  });
}

describe("Part C: noise right after the intro", () => {
  it("the door question needs 700 ms of continuous speech; other questions keep F1", () => {
    expect(startRunMsFor(undefined, "door")).toBe(START_RUN_DOOR_MS);
    expect(START_RUN_DOOR_MS).toBe(700);
    expect(startRunMsFor("yes_no", "loan.fees")).toBe(250);
    expect(startRunMsFor("amount", "loan.principal")).toBe(400);
  });
  it("no filler at the door question", () => {
    expect(fillerAllowedAt("door")).toBe(false);
    expect(fillerAllowedAt("loan.instalment")).toBe(true);
  });
  it("noise-like short text at the door gets no reply and she keeps listening there", () => {
    const [t] = voiceTurns(["हाँ जी सुनो"]);
    expect(t.said).toEqual([]);
    expect(t.ask).toBe("door");
  });
  it("a real door answer works the first time", () => {
    const [t] = voiceTurns(["पुराना लोन"]);
    expect(t.ask).not.toBe("door");
    expect(t.said.length).toBeGreaterThan(0);
  });
  it("two misses in a row get the line once", () => {
    const ts = voiceTurns(["चलो चाय पीते हैं", "अरे सुनो तो"]);
    expect(ts[0].said).toEqual([]);
    expect(ts[1].said[0].startsWith(MISS)).toBe(true);
    expect(ts.flatMap((t) => t.said).filter((x) => x.startsWith(MISS))).toHaveLength(1);
  });
  it("a typed miss still gets the line at once", () => {
    const [t] = voiceTurns(["चलो चाय पीते हैं"], "text");
    expect(t.said[0].startsWith(MISS)).toBe(true);
  });
  it("the hook drops the silent miss before speaking, and skips fillers at the door", () => {
    const hook = readFileSync("components/useConversation.ts", "utf8");
    expect(hook).toContain("const m = silentMiss(silentAsk.current");
    expect(hook).toContain("if (!fillerAllowedAt(sessionRef.current.ask) || vt.rulesMissed) return;");
    expect(hook).toContain("startRunMsFor(answerType(sessionRef.current.ask), sessionRef.current.ask)");
  });
});

describe("Part C: bare धन्यवाद", () => {
  it("mid-flow returns to the same question", () => {
    const mid = go(start(), "पप्पू भाई से बीस हज़ार लिए").session;
    const r = go(mid, "धन्यवाद");
    expect(r.replies[0].display.startsWith("जी, आपका स्वागत है।")).toBe(true);
    expect(r.session.ask).toBe("loan.instalment");
  });
  it("after the result it ends the call: save offer, then the rating", () => {
    let s = start();
    for (const t of ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं", "हाँ"]) s = go(s, t).session;
    expect(s.results?.door2).toBeDefined();
    const save = go(s, "धन्यवाद");
    expect(save.session.ask).toBe("save");
    expect(go(save.session, "नहीं").session.ask).toBe("feedback");
  });
  it("clear goodbyes still end the call mid-flow", () => {
    const mid = go(start(), "पप्पू भाई से बीस हज़ार लिए").session;
    for (const t of ["और कुछ नहीं", "बस, धन्यवाद", "that's all"]) expect(go(mid, t).session.ask).toBe("feedback");
  });
});

describe("Part C: the old-loan easiest line", () => {
  /** Old-loan Pappu call to the assets question, then the assets answer(s). */
  function pappu(...assets: string[]) {
    let s = start();
    for (const t of ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं", "हाँ", "हाँ"]) s = go(s, t).session;
    const out: string[] = [];
    for (const a of assets) {
      const r = go(s, a);
      s = r.session;
      out.push(...r.replies.map((x) => x.display));
    }
    return { s, out };
  }
  it("with सोना: the easiest line follows the cheapest switch", () => {
    const { s, out } = pappu("सोना है", "पचास हज़ार का");
    expect(s.results?.door2?.refinance?.optionId).toBe("gold_loan_bank");
    expect(out.join(" ")).toContain("यही सबसे सस्ता भी है और मंज़ूरी में भी सबसे आसान।");
  });
  it("with कुछ नहीं: no crash and no misleading line", () => {
    const { out } = pappu("कुछ नहीं");
    expect(out.join(" ")).not.toContain("मंज़ूरी के हिसाब से आपके लिए सबसे आसान: बैंक का बिना गारंटी");
    expect(out.join(" ")).not.toContain("मुश्किल");
  });
});
