// Finale F3: lender matching v0. An approval-ease label per ranked option and one spoken line; ranking unchanged.
import { describe, expect, it } from "vitest";
import { newSession, step, type Session } from "@/lib/dialogue";
import { approvalEase, easiest, rank, type RankInput } from "@/lib/recommend";
import { presentReplies } from "@/lib/voice/english";

const go = (s: Session, t: string) => step(s, { type: "text", text: t });

/** The M3 door-1 call, with the assets answer swapped in. */
function door1(...assets: string[]) {
  let s = step(newSession(), { type: "start" }).session;
  for (const t of ["haan", "naya loan chahiye", "dukaan ke maal ke liye bees hazaar chahiye", "nahi", "haan, poochiye", "nahi", "roz hazaar kamata hoon", "ghar ka kharcha roz paanch sau", ...assets, "kabhi nahi"]) s = go(s, t).session;
  expect(s.phase).toBe("CONFIRM");
  return go(s, "haan ji");
}
const texts = (r: ReturnType<typeof door1>) => r.replies.map((x) => x.display);

describe("F3: approval-ease labels", () => {
  it("an FD owner gets the FD loan as easiest", () => {
    const input: RankInput = { amount: 20000, purpose: "business", businessType: "shop", hasFd: true };
    const r = rank(input);
    expect(easiest(r, input)!.option.id).toBe("fd_loan_bank");
    expect(approvalEase(r.options.find((o) => o.id === "fd_loan_bank")!, input)!.ease).toBe("आसान");
  });
  it("a gold owner gets the gold loan", () => {
    const input: RankInput = { amount: 20000, purpose: "business", businessType: "shop", hasGold: true };
    const r = rank(input);
    const e = easiest(r, input)!;
    expect(e.option.id).toBe("gold_loan_bank");
    expect(e.label.ease).toBe("आसान");
  });
  it("a caller with no assets: Mudra is ठीक-ठाक", () => {
    const input: RankInput = { amount: 20000, purpose: "business", businessType: "shop" };
    const e = easiest(rank(input), input)!;
    expect(e.option.id).toBe("mudra_shishu");
    expect(e.label.ease).toBe("ठीक-ठाक");
  });
  it("a street vendor: SVANidhi from its business_types", () => {
    const input: RankInput = { amount: 15000, purpose: "business", businessType: "street_vendor" };
    const sv = rank(input).options.find((o) => o.id === "pm_svanidhi")!;
    expect(approvalEase(sv, input)!.ease).toBe("आसान");
  });
  it("the ranking order and rates do not change", () => {
    const input: RankInput = { amount: 20000, purpose: "business", businessType: "shop", hasGold: true, hasFd: true };
    const before = rank(input);
    easiest(before, input);
    expect(rank(input)).toEqual(before);
  });
  it("no labels known: no line, no crash", () => {
    expect(easiest({ options: [], ineligible: [], comparison: [], notes: [] }, { amount: 1, purpose: "personal" })).toBeUndefined();
  });
});

describe("F3: the spoken line", () => {
  it("no assets: cheapest Mudra is also the easiest", () => {
    const r = door1("kuch nahi");
    expect(r.session.results!.door1!.top!.id).toBe("mudra_shishu");
    const t = texts(r);
    const i = t.findIndex((x) => x.startsWith("सबसे सस्ता सही रास्ता"));
    expect(t[i + 1]).toBe("यही सबसे सस्ता भी है और मंज़ूरी में भी सबसे आसान।");
    expect(presentReplies("en", r.replies)[i + 1].display).toBe("This is also the easiest one to get approved.");
    expect(r.session.ask).toBe("howTo");
  });
  it("a gold owner: the line names the gold loan, after the cheapest line, in Hindi and English", () => {
    const r = door1("sona hai", "pachaas hazaar ka");
    const top = r.session.results!.door1!.top!;
    const t = texts(r);
    const i = t.findIndex((x) => x.startsWith("सबसे सस्ता सही रास्ता"));
    if (top.id === "gold_loan_bank") {
      expect(t[i + 1]).toBe("यही सबसे सस्ता भी है और मंज़ूरी में भी सबसे आसान।");
    } else {
      expect(t[i + 1]).toBe("मंज़ूरी के हिसाब से आपके लिए सबसे आसान: बैंक का गोल्ड लोन, क्योंकि लोन आपके अपने सोने की गारंटी पर बनता है। यह अनुमान है, बैंक तय करेगा।");
      expect(presentReplies("en", r.replies)[i + 1].display).toBe(
        "Easiest to get approved for you: a bank gold loan, because the loan is secured by your own gold. This is an estimate; the bank decides.",
      );
    }
  });
});
