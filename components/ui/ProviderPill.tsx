"use client";

import { liveRemote, pillText } from "@/lib/voice/chain";
import { useChain } from "../voice/status";

/**
 * The pill must tell the truth: it reads /api/health and the live provider chain, and never guesses.
 * Shown only under `next dev`, where it helps testing; users never see provider names (Phase 4.2 C6).
 */
export function ProviderPill(p: { short?: boolean }) {
  if (process.env.NODE_ENV !== "development") return null;
  return <Pill {...p} />;
}

function Pill({ short = false }: { short?: boolean }) {
  const chain = useChain();
  const text = pillText(chain, short);
  const live = liveRemote(chain);
  return (
    <span
      role="status"
      title={pillText(chain)}
      data-testid="provider-pill"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-2.5 text-ink-2 ${
        short ? "h-8 text-[12px]" : "h-[34px] px-3 text-[14px]"
      }`}
    >
      <span aria-hidden className={`size-[7px] rounded-full ${live ? "bg-call" : chain.healthFailed ? "bg-end" : "bg-ink-4"}`} />
      {text}
    </span>
  );
}
