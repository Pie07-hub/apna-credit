// Sakshi, the AI loan expert (design v4.1 A). One place for her name, tag and state words.

import type { VoiceSphereState } from "@/lib/voice-sphere/engine";

export const AGENT = "साक्षी";
export const AGENT_EN = "Sakshi";
export const AGENT_ROLE = "लोन एक्सपर्ट · अपना क्रेडिट";

/** State words, feminine. Idle in the call bar asks for the mic. */
export const STATE_WORD: Record<VoiceSphereState, string> = {
  idle: "माइक दबाकर बोलिए",
  listening: "सुन रही है…",
  thinking: "सोच रही है…",
  speaking: "बोल रही है…",
};

/** "साक्षी" with the small AI tag. tone picks the tag background for white or lavender surfaces. */
export function AgentName({ size = 18, tone = "white", className = "" }: { size?: number; tone?: "white" | "tint"; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="font-bold text-deep" style={{ fontSize: size }}>
        {AGENT}
      </span>
      <span className={`num rounded-[5px] px-[5px] py-px text-[10px] font-bold tracking-[.4px] text-primary ${tone === "white" ? "bg-white" : "bg-tint"}`}>AI</span>
    </span>
  );
}
