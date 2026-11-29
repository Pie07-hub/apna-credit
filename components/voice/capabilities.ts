// Browser voice capabilities. Feature-detected, never assumed (brief 5.7).

import type { BrowserCaps } from "@/lib/voice/chain";

/** Browser voices known to be female. speechSynthesis exposes no gender, so names are the only hint. */
const FEMALE = /(female|woman|swara|kalpana|lekha|heera|aditi|kajal|neerja|google हिन्दी|google hindi)/i;

/** Sakshi's browser voice: an hi-IN female voice when one exists, else any Hindi voice. */
export function hindiVoice(): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return undefined;
  const hi = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("hi"));
  return hi.find((v) => FEMALE.test(v.name)) ?? hi[0];
}

/** Browser speech rate for Sakshi (brief 4.2). */
export const BROWSER_RATE = 0.95;

export function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function detectCaps(): BrowserCaps {
  if (typeof window === "undefined") return { webSpeech: false, hindiVoice: false, mediaRecorder: false };
  return {
    webSpeech: !!speechRecognitionCtor() && !!navigator.mediaDevices?.getUserMedia,
    hindiVoice: !!hindiVoice(),
    mediaRecorder: typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
  };
}

/** How long a reply stays on screen when no voice can say it: about reading speed. */
export function speakMs(text: string): number {
  return Math.min(4200, Math.max(1400, text.length * 38));
}

/** The parts of the Web Speech API we use (not in TypeScript's DOM lib everywhere). */
export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart?: (() => void) | null;
}
