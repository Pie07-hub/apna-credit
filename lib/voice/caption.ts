// Live captions show what the recogniser heard before the machine sees it, so they are redacted too.
// The machine's own guard (lib/nlu/sensitive) runs first; then any long run of digits is masked, because a
// half-heard Aadhaar or account number ("1234 5678 9…") does not yet match a full pattern.

import { asciiDigits, detectSensitive, REDACTION } from "../nlu";

const LONG_DIGITS = /(?<![\d,])\d(?:[ -]?\d){7,}(?![\d,])/g;

export function safeCaption(text: string): string {
  return asciiDigits(detectSensitive(text).redacted).replace(LONG_DIGITS, REDACTION);
}
