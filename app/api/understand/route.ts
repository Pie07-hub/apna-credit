import { keyNotSet, readEnv } from "@/lib/server/env";

// Optional parsing helper (Sarvam-105B), used only when the rules leave an expected slot empty.
// Needs SARVAM_API_KEY and LLM_PROVIDER=sarvam. Every field it returns is validated in code later.
export async function POST() {
  const env = readEnv();
  if (!env.sarvamKey || env.llmProvider !== "sarvam") return keyNotSet();
  // Provider call is added in Phase 3 (lib/server/sarvam.ts).
  return Response.json({ error: "provider not wired yet" }, { status: 501 });
}
