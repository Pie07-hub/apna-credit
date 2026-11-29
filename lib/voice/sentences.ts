// Splits a reply's speak text so TTS can start on the first sentence while the rest is fetched.
// Pure, no browser APIs.

/** Sentence ends in Hindi and English captions: danda, full stop, question and exclamation marks. */
const END = /([।?!.]+)\s+/g;

export function sentences(text: string): string[] {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return [];
  const out: string[] = [];
  let last = 0;
  for (const m of t.matchAll(END)) {
    const end = (m.index ?? 0) + m[1].length;
    out.push(t.slice(last, end).trim());
    last = end + (m[0].length - m[1].length);
  }
  if (last < t.length) out.push(t.slice(last).trim());
  return out.filter(Boolean);
}

/**
 * At most two chunks: the first sentence, then everything else. Two requests per reply keeps the
 * rate limit (30 a minute) safe in a fast call. A very short first sentence ("जी।") is joined to the next.
 */
export function speechChunks(text: string, maxChars = 400): string[] {
  const s = sentences(text);
  if (s.length <= 1) return s.map((x) => x.slice(0, maxChars));
  let first = s[0];
  let i = 1;
  while (first.length < 12 && i < s.length) first = `${first} ${s[i++]}`;
  const rest = s.slice(i).join(" ");
  return [first, rest].filter(Boolean).map((x) => x.slice(0, maxChars));
}
