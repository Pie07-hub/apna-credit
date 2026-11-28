"use client";

import { useState, useSyncExternalStore } from "react";
import type { VoiceSphereState } from "@/lib/voice-sphere/engine";
import { STATE_WORD } from "@/components/voice/agent";
import { SphereStill } from "@/components/voice/SphereStill";
import { MAX_LIVE_SPHERES, VoiceSphere } from "@/components/voice/VoiceSphere";

const STATES: VoiceSphereState[] = ["idle", "listening", "thinking", "speaking"];
const noop = () => () => {};

function webgl(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl") || c.getContext("experimental-webgl"));
  } catch {
    return false;
  }
}

/**
 * The four states at 170 and 48. Two spheres are live (WebGL) and switch state without remounting;
 * the grid below uses the pre-rendered stills, so the page stays inside the live-sphere budget.
 */
export function SphereLab() {
  const [state, setState] = useState<VoiceSphereState>("idle");
  const gl = useSyncExternalStore(noop, webgl, () => null);
  const reduced = useSyncExternalStore(
    noop,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => null,
  );
  return (
    <main className="bg-app min-h-dvh px-6 py-8 text-ink">
      <div className="mx-auto max-w-[900px]">
        <h1 className="text-[24px] font-bold text-deep">Voice sphere</h1>
        <p className="num mt-1 text-[14px] text-ink-3">
          WebGL: {gl === null ? "…" : gl ? "yes" : "no (CSS fallback)"} · reduced motion: {reduced === null ? "…" : reduced ? "on (still)" : "off"} · live
          budget: {MAX_LIVE_SPHERES}
        </p>

        <section className="mt-6 rounded-[22px] border border-line bg-white/70 p-5">
          <h2 className="text-[17px] font-bold">Live (WebGL)</h2>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="state">
            {STATES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={state === s}
                onClick={() => setState(s)}
                className={`num h-10 rounded-full border-[1.5px] px-4 text-[14px] font-semibold ${state === s ? "border-primary bg-primary text-white" : "border-[#CFC4F2] bg-white text-primary"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-10">
            <figure className="flex flex-col items-center gap-2">
              <VoiceSphere size={170} state={state} background="#F1EBFC" />
              <figcaption className="num text-[13px] text-ink-3">170 · page</figcaption>
            </figure>
            <figure className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 rounded-[28px] border border-line bg-white px-3 py-2 shadow-[0_10px_28px_rgba(46,10,86,.14)]">
                <VoiceSphere size={48} state={state} background="#FFFFFF" label="" />
                <span className="pr-3 text-[14px] text-primary">{STATE_WORD[state]}</span>
              </div>
              <figcaption className="num text-[13px] text-ink-3">48 · call bar (#FFFFFF)</figcaption>
            </figure>
          </div>
        </section>

        <section className="mt-6 rounded-[22px] border border-line bg-white/70 p-5">
          <h2 className="text-[17px] font-bold">All four states (stills from public/voice-sphere)</h2>
          <div className="mt-4 grid grid-cols-2 gap-6 sm:grid-cols-4">
            {STATES.map((s) => (
              <figure key={s} className="flex flex-col items-center gap-2">
                <SphereStill size={170} state={s} background="#EEE9FB" label={s} />
                <SphereStill size={48} state={s} background="#FFFFFF" label={`${s} 48`} />
                <figcaption className="text-[13px] text-ink-3">
                  <span className="num">{s}</span> · {STATE_WORD[s]}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
