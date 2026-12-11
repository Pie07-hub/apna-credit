"use client";

import { apiFetch } from "@/components/net/session";

// Phase 5.1 A6: wake the three voice routes (204, no provider call) so the first turn never pays a cold
// start. Called when Home loads and again when the call button is pressed.
export function warmRoutes() {
  if (typeof window === "undefined") return;
  for (const r of ["/api/stt", "/api/tts", "/api/understand", "/api/answer"]) apiFetch(`${r}?warm=1`, { cache: "no-store" }).catch(() => {});
}
