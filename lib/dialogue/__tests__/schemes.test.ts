import { describe, expect, it } from "vitest";
import raw from "@/data/schemes.json";
import { newSession, step } from "@/lib/dialogue";
import { getScheme, SCHEMES } from "@/lib/schemes";

describe("data/schemes.json", () => {
  it("holds 8 schemes in the v4 order", () => {
    expect(raw.schemes).toHaveLength(8);
    expect(SCHEMES.map((s) => s.id)).toEqual([
      "pm_mudra",
      "pm_svanidhi",
      "pm_vishwakarma",
      "pmegp",
      "stand_up_india",
      "cgtmse",
      "pm_vidyalaxmi",
      "pmay_u2_iss",
    ]);
  });
  it.each(SCHEMES.map((s) => [s.id, s] as const))("%s has an https portal and at least one https source", (_id, s) => {
    expect(new URL(s.portal_url).protocol).toBe("https:");
    expect(s.sources.length).toBeGreaterThanOrEqual(1);
    for (const src of s.sources) expect(new URL(src).protocol).toBe("https:");
    expect(s.name_hi && s.for_hi && s.line_hi && s.apply_hi).toBeTruthy();
    expect(s.tiers.length).toBeGreaterThan(0);
  });
  it("carries the disclaimer and never promises eligibility", () => {
    expect(raw.disclaimer_hi).toBe("शर्तें बदलती रहती हैं, सरकारी पोर्टल पर जाँचें।");
    const text = JSON.stringify(raw);
    for (const banned of ["पक्का मिलेगा", "गारंटी से मिलेगा", "pakka milega", "guaranteed"]) expect(text).not.toContain(banned);
  });
});

describe("machine: a door start that carries a schemeId", () => {
  it("opens Door 1 with the scheme in the session", () => {
    const r = step(newSession(), { type: "start", schemeId: "pm_mudra" });
    expect(r.session.schemeId).toBe("pm_mudra");
    expect(r.session.pendingDoor).toBe("naya");
    expect(r.session.slots.need.purpose).toBe("business");
    // Consent first when it was not given on Welcome.
    expect(r.replies[0].cards.some((c) => c.type === "consent")).toBe(true);
    const after = step(r.session, { type: "yes" });
    expect(after.session.door).toBe("naya");
    expect(after.session.phase).toBe("CAPTURE_NEED");
  });

  it("skips the consent question when Welcome already took consent", () => {
    const r = step(newSession(), { type: "start", schemeId: "pm_svanidhi", consented: true });
    expect(r.session.flags.consent).toBe(true);
    expect(r.session.door).toBe("naya");
    expect(r.session.schemeId).toBe("pm_svanidhi");
    expect(r.replies).toHaveLength(1);
    expect(r.replies[0].cards.some((c) => c.type === "consent")).toBe(false);
  });

  it("ignores an unknown schemeId and still accepts a plain door start", () => {
    const r = step(newSession(), { type: "start", schemeId: "nope", door: "purana", consented: true });
    expect(r.session.schemeId).toBeUndefined();
    expect(r.session.door).toBe("purana");
    expect(getScheme("nope")).toBeUndefined();
  });

  it("does not preset business for a housing scheme", () => {
    const r = step(newSession(), { type: "start", schemeId: "pmay_u2_iss", consented: true });
    expect(r.session.slots.need.purpose).toBeUndefined();
  });

  it("names the scheme on the next-steps card at the end of Door 1", () => {
    let s = step(newSession(), { type: "start", schemeId: "pm_mudra", consented: true }).session;
    const lines = [
      "दुकान के माल के लिए तीस हज़ार चाहिए। एक ऐप तीस हज़ार दे रहा है, छह महीने तक हर महीने छह हज़ार, पंद्रह सौ फ़ीस कटेगी।",
      "हाँ, पूछिए", // permission for the profile questions
      "नहीं", // no other loan running
      "रोज़ की कमाई बारह सौ, घर का खर्च छह सौ।",
      "कुछ नहीं", // assets
      "कभी नहीं", // credit history
      "हाँ",
    ];
    let last;
    for (const t of lines) {
      last = step(s, { type: "text", text: t });
      s = last.session;
    }
    for (let i = 0; i < 4 && s.ask !== "howTo"; i++) {
      last = step(s, { type: "text", text: "हाँ" });
      s = last.session;
    }
    expect(s.ask).toBe("howTo");
    const end = step(s, { type: "text", text: "हाँ, बताइए" });
    const card = end.replies.flatMap((r) => r.cards).find((c) => c.type === "nextSteps");
    expect(card && card.type === "nextSteps" && card.schemeId).toBe("pm_mudra");
  });
});
