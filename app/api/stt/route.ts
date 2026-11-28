import { keyNotSet, readEnv } from "@/lib/server/env";

// Speech to text via Sarvam Saaras v4. Without SARVAM_API_KEY this returns 503 "key not set"
// and the browser falls back to Web Speech, then to the text box.
export async function POST() {
  const env = readEnv();
  if (!env.sarvamKey) return keyNotSet();
  // Provider call is added in Phase 3 (lib/server/sarvam.ts).
  return Response.json({ error: "provider not wired yet" }, { status: 501 });
}
