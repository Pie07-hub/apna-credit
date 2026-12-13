// Finale A4: venue-proofing.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IP_FACTOR } from "@/lib/server/ratelimit";

const src = (f: string) => readFileSync(f, "utf8");

describe("venue-proofing", () => {
  it("a whole hall behind one IP is safe", () => expect(IP_FACTOR).toBe(40));
  it("404, error and offline screens are in Hindi with a reload button", () => {
    const e = src("components/ui/ErrorScreen.tsx");
    for (const t of ["ये पेज नहीं मिला", "कुछ गड़बड़ हो गई", "इंटरनेट नहीं चल रहा", "फिर से कोशिश करें", "window.location.replace"]) expect(e).toContain(t);
    expect(src("app/not-found.tsx")).toContain('kind="notFound"');
    expect(src("app/error.tsx")).toContain('kind="error"');
    expect(src("app/global-error.tsx")).toContain('kind="error"');
    expect(src("components/AppShell.tsx")).toContain("<OfflineScreen />");
  });
  it("the Welcome screen promises only what is true", () => {
    const w = src("components/screens/Welcome.tsx");
    expect(w).toContain("आपकी आवाज़ सेव नहीं होती, और हम कभी आधार, पैन या OTP नहीं माँगते।");
    expect(w).not.toContain("100% सुरक्षित");
  });
  it("?debug=1 lasts for that page load only", () => {
    const d = src("components/debug.ts");
    expect(d).not.toContain('localStorage.setItem');
    expect(d).toContain("localStorage.removeItem(KEY)");
  });
});
