// Sensitive-number guard (brief 2.9). Aadhaar, PAN, OTP, card and bank account numbers are
// detected on the raw text, dropped, and never stored. Callers parse only the redacted text.

import { asciiDigits } from "./normalise";

export type SensitiveKind = "aadhaar" | "pan" | "otp" | "card" | "account";

export interface SensitiveResult {
  found: boolean;
  kinds: SensitiveKind[];
  /** The text with every sensitive number replaced. Safe to show as a caption. */
  redacted: string;
}

export const REDACTION = "[नंबर हटाया]";

const RULES: { kind: SensitiveKind; re: RegExp }[] = [
  { kind: "card", re: /(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/g },
  { kind: "aadhaar", re: /(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/g },
  { kind: "pan", re: /\b[A-Za-z]{5}[0-9]{4}[A-Za-z]\b/g },
  { kind: "otp", re: /(\b(?:otp|o\.t\.p)\b|ओटीपी)[^\d]{0,20}\d{4,8}(?!\d)/gi },
  { kind: "otp", re: /(?<!\d)\d{4,8}[^\d]{0,12}(\b(?:otp)\b|ओटीपी)/gi },
  { kind: "account", re: /(\b(?:account|acc|a\/c|khata|khaata)\b|खाता|अकाउंट)[^\d]{0,25}\d{9,18}(?!\d)/gi },
];

export function detectSensitive(text: string): SensitiveResult {
  let s = asciiDigits(text);
  const kinds = new Set<SensitiveKind>();
  for (const { kind, re } of RULES) {
    s = s.replace(re, (m) => {
      kinds.add(kind);
      if (kind === "otp" || kind === "account") return m.replace(/\d{4,18}/, REDACTION);
      return REDACTION;
    });
  }
  return { found: kinds.size > 0, kinds: [...kinds], redacted: s };
}
