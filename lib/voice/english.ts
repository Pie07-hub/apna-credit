// Finale: a caller who speaks English hears English for the rest of the call, until they speak Hindi again.
// Pure. The dialogue engine is unchanged: English mode only shows and speaks each reply's existing `en` text.

import { mostlyEnglish } from "../dialogue/offscript";
import type { Reply } from "../dialogue/types";

export type CallLang = "hi" | "en";

/**
 * The language after this turn. Mostly English (5.2's detection) switches to English; a mostly Devanagari
 * turn switches back to Hindi. A tapped chip, a bare "yes" or a number keeps the current language.
 */
export function nextLang(prev: CallLang, text: string, chips: string[] = []): CallLang {
  const t = text.trim();
  if (!t || chips.includes(t)) return prev;
  if (mostlyEnglish(t)) return "en";
  const latin = (t.match(/[A-Za-z]/g) ?? []).length;
  const deva = (t.match(/[ऀ-ॿ]/g) ?? []).length;
  if (deva > 0 && deva >= latin) return "hi";
  return prev;
}

/** "1 lakh", "1.75 lakh", "2 crore": Indian style, digits only (no Hindi number words). */
function indian(n: number): string {
  const trim = (x: number) => String(Math.round(x * 100) / 100);
  if (n >= 1_00_00_000) return `${trim(n / 1_00_00_000)} crore`;
  if (n >= 1_00_000) return `${trim(n / 1_00_000)} lakh`;
  return n.toLocaleString("en-IN");
}

/** How the English text is said: "₹1,00,000" is "1 lakh rupees", "₹20,000" is "20,000 rupees", "%" is "percent". */
export function englishSpeech(en: string): string {
  return en
    .replace(/≈\s*/g, "about ")
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, (_, d: string) => `${indian(Number(d.replace(/,/g, "")))} rupees`)
    .replace(/(\d)\s?%/g, "$1 percent")
    .replace(/\s+/g, " ")
    .trim();
}

/** The replies as shown and spoken in this language. Hindi returns them untouched. */
export function presentReplies(lang: CallLang, replies: Reply[]): Reply[] {
  if (lang === "hi") return replies;
  return replies.map((r) => ({ ...r, display: r.en, speak: englishSpeech(r.en) }));
}
