import type { VoiceSphereState } from "@/lib/voice-sphere/engine";

/** Backgrounds the white stills were rendered for; anything else uses the lavender set. */
const WHITE = new Set(["#ffffff", "#fff", "#fbfafe", "#fbf7f0"]);

/**
 * A pre-rendered frame of the voice sphere (public/voice-sphere, 192px, same engine) for small avatars.
 * No WebGL: browsers cap live contexts, so every sphere under 64px except the call bar uses this.
 */
export function SphereStill({
  state = "idle",
  size,
  background = "#FFFFFF",
  label = "",
  className,
}: {
  state?: VoiceSphereState;
  size: number;
  background?: string;
  /** Accessible name. Empty (the default) hides it from screen readers. */
  label?: string;
  className?: string;
}) {
  const tone = WHITE.has(background.toLowerCase()) ? "white" : "lavender";
  return (
    // A static file served from public/: no optimisation needed for a 192px PNG.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/voice-sphere/still-${state}-${tone}.png`}
      width={size}
      height={size}
      alt={label}
      aria-hidden={label ? undefined : true}
      draggable={false}
      className={className}
      style={{ width: size, height: size, flex: "none", display: "block" }}
    />
  );
}
