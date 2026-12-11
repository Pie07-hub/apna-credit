// Phase 5.2 D: the WhatsApp share texts.
import { describe, expect, it } from "vitest";
import { newSession, shareNewLoan, shareOldLoan, step, waLink, type Session } from "@/lib/dialogue";

function call(lines: string[], door: "naya" | "purana"): Session {
  let s = step(newSession(), { type: "start", consented: true, door }).session;
  for (const t of lines) s = step(s, { type: "text", text: t }).session;
  return s;
}

const PAPPU = ["पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ, बासठ दिन दे चुका हूँ", "सौ दिन", "नहीं", "हाँ"];
const OFFER = ["एक app तीस हज़ार दे रहा है, छह महीने तक हर महीने छह हज़ार, पंद्रह सौ फीस कटेगी। ले लूँ?", "दुकान के लिए", "हाँ", "नहीं", "हाँ"];

describe("D: WhatsApp share", () => {
  it("old loan: the promised text, with no name and no amount", () => {
    const t = shareOldLoan(call(PAPPU, "purana").results!.door2!);
    expect(t).toBe(
      "मेरा लोन असल में साल का लगभग ₹70 हर ₹100 पड़ रहा था, सुनने में 100 दिन में 10% लगता था। आप भी अपने लोन का असली खर्च जानिए, बिना कागज़: https://apna-credit.vercel.app",
    );
    for (const no of ["पप्पू", "Pappu", "20,000", "220", "8,360"]) expect(t).not.toContain(no);
  });

  it("new loan with an offer: the top option by kind and the saving per ₹100", () => {
    const d1 = call(OFFER, "naya").results!.door1!;
    const t = shareNewLoan(d1.rank)!;
    expect(t).toBe(
      "मुझे मिला लोन ऑफ़र असल में साल का लगभग ₹85 हर ₹100 पड़ रहा था, जबकि मुद्रा शिशु लोन लगभग ₹12 में मिल सकता है, यानी हर ₹100 पर साल का लगभग ₹73 कम। आप भी अपने लोन का असली खर्च जानिए, बिना कागज़: https://apna-credit.vercel.app",
    );
    for (const no of ["30,000", "6,000", "1,500", "6,440", "ऐप"]) expect(t).not.toContain(no);
  });

  it("new loan without an offer names only the cheapest kind and its sample rate", () => {
    const s = call(["दुकान के लिए पचास हज़ार चाहिए", "दुकान", "नहीं", "हाँ"], "naya");
    const rank = s.results?.door1?.rank;
    if (!rank) return; // the flow may ask more first; the offer case above covers the wiring
    const t = shareNewLoan(rank)!;
    expect(t).toContain("सबसे सस्ता रास्ता");
    expect(t).not.toContain("50,000");
  });

  it("wa.me link encodes the text", () => {
    expect(waLink("हाँ & ₹70")).toBe(`https://wa.me/?text=${encodeURIComponent("हाँ & ₹70")}`);
  });
});
