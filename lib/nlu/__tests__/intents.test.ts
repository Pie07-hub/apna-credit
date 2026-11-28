import { describe, expect, it } from "vitest";
import { detectIntent, isNo, isYes } from "@/lib/nlu";

describe("intents (brief 5.4)", () => {
  it("N16: yes and no", () => {
    for (const y of ["haan ji", "sahi hai", "हां", "हाँ", "haan", "theek hai", "bilkul", "हाँ, बताइए।", "Haan, shuru karein"]) {
      expect(isYes(y), y).toBe(true);
      expect(detectIntent(y).intent, y).toBe("yes");
    }
    for (const n of ["galat", "nahi", "नहीं।", "ना"]) {
      expect(isNo(n), n).toBe(true);
      expect(detectIntent(n).intent, n).toBe("no");
    }
    expect(isYes("haan nahi")).toBe(false);
  });

  it("N12: no plus a number is a correction", () => {
    expect(detectIntent("nahi, 250 roz").intent).toBe("correction");
    expect(detectIntent("galat hai, 100 din nahi 120 din").intent).toBe("correction");
  });

  it("N15: sensitive numbers win", () => {
    expect(detectIntent("mera aadhaar 1234 5678 9012").intent).toBe("sensitive_number");
  });

  it("doors from the first sentence", () => {
    expect(detectIntent("पप्पू भाई से बीस हज़ार लिए थे, रोज़ दो सौ बीस देता हूँ").door).toBe("purana");
    expect(detectIntent("purana loan chal raha hai").intent).toBe("door_purana");
    expect(detectIntent("naya loan chahiye").intent).toBe("door_naya");
    expect(detectIntent("30 hazaar chahiye maal ke liye")).toEqual({ intent: "give_need", door: "naya" });
    expect(detectIntent("Ek app loan de raha hai, le loon?")).toEqual({ intent: "check_offer", door: "naya" });
    expect(
      detectIntent("हाँ, दुकान के लिए शादी के सीज़न का माल लेना है। एक ऐप तीस हज़ार दे रहा है, ले लूँ?"),
    ).toEqual({ intent: "check_offer", door: "naya" });
  });

  it("profile answers", () => {
    expect(detectIntent("kamaai barah sau, ghar ka kharcha chhah sau").intent).toBe("give_profile");
  });

  it("M8 inputs: harassment, distress and out of scope", () => {
    expect(detectIntent("app wale dhamki de rahe hain").intent).toBe("harassment");
    expect(detectIntent("wo ghar aa gaye aur gaali de rahe the").intent).toBe("harassment");
    expect(detectIntent("photo viral kar denge bole").intent).toBe("harassment");
    expect(detectIntent("ab to mar jaana hi theek hai").intent).toBe("distress");
    expect(detectIntent("जीना नहीं है अब").intent).toBe("distress");
    expect(detectIntent("bitcoin kharidun kya").intent).toBe("out_of_scope");
    expect(detectIntent("share market mein paisa lagaun?").intent).toBe("out_of_scope");
    expect(detectIntent("ilaaj ke liye paisa chahiye").intent).not.toBe("out_of_scope");
  });

  it("repeat, explain, share, goodbye", () => {
    expect(detectIntent("phir se boliye").intent).toBe("repeat");
    expect(detectIntent("ye kaise nikala").intent).toBe("explain_calc");
    expect(detectIntent("whatsapp pe bhejo").intent).toBe("share");
    expect(detectIntent("bas, dhanyavaad").intent).toBe("goodbye");
  });
});
