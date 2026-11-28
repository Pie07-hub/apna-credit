// What the voice layer can do right now. Speech input and output are wired in Phase 3; until then
// every call answers by typing on the Fallback screen ("no voice provider works", design v4 section 4).

export const VOICE_INPUT_READY = false;

/** How long the agent "speaks" a reply before listening, from its caption length. Visual only until TTS lands. */
export function speakMs(text: string): number {
  return Math.min(4200, Math.max(1400, text.length * 38));
}
