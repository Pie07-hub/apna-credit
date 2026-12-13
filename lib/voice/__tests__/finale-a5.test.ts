// Finale A5: the result card stays on screen through the follow-up questions.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { newSession, step, type Reply, type Session } from "@/lib/dialogue";
import { pinnedResultCards } from "@/lib/voice/turn";

const go = (s: Session, t: string) => step(s, { type: "text", text: t });

describe("pinned result card", () => {
  // The Pappu call up to the question after the result, as the call view's items.
  let s = step(newSession(), { type: "start", consented: true, door: "purana" }).session;
  const items: { who: string; reply?: Reply }[] = [];
  for (const t of ["पप्पू भाई से बीस हज़ार लिए, रोज़ दो सौ बीस, सौ दिन", "नहीं", "हाँ"]) {
    const r = go(s, t);
    s = r.session;
    items.push({ who: "user" }, ...r.replies.map((reply) => ({ who: "app", reply })));
  }
  it("the cost card stays after Sakshi's next question", () => {
    const after = go(s, "हाँ");
    const more = [...items, { who: "user" }, ...after.replies.map((reply) => ({ who: "app", reply }))];
    expect(after.replies.flatMap((r) => r.cards).some((c) => c.type === "cost")).toBe(false);
    const pinned = pinnedResultCards(more, !!after.session.results?.door2);
    expect(pinned.map((c) => c.type)).toEqual(["cost"]);
  });
  it("the no-voice line (not an item) never clears it; no result means nothing pinned", () => {
    expect(pinnedResultCards(items, true).map((c) => c.type)).toEqual(["cost"]);
    expect(pinnedResultCards(items, false)).toEqual([]);
  });
  it("a newer result replaces it", () => {
    const newer = [...items, { who: "app", reply: { cards: [{ type: "options" }] } as unknown as Reply }];
    expect(pinnedResultCards(newer, true).map((c) => c.type)).toEqual(["options"]);
  });
  it("the call view shows the pinned cards before the fallback and listening screens", () => {
    const v = readFileSync("components/call/CallView.tsx", "utf8");
    expect(v.indexOf("pinnedResultCards(")).toBeGreaterThan(0);
    expect(v.indexOf("pinnedResultCards(")).toBeLessThan(v.indexOf("if (p.fallback"));
  });
});
