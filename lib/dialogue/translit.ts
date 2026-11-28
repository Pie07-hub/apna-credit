// Devanagari to Roman for names in English subtitles only ("पप्पू भाई" -> "Pappu bhai").
// Good enough for short names; never used for numbers or anything the engine computes.

const CONS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
const NUKTA_CONS: Record<string, string> = { ज: "z", फ: "f", ड: "r", ढ: "rh", क: "q", ख: "kh", ग: "g" };
const VOWELS: Record<string, string> = {
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऋ: "ri",
};
const MATRAS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri",
};
const VIRAMA = "्";
const NUKTA = "़";

function word(w: string): string {
  const ch = [...w.normalize("NFD")];
  let out = "";
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    if (CONS[c]) {
      let r = CONS[c];
      if (ch[i + 1] === NUKTA) {
        r = NUKTA_CONS[c] ?? r;
        i++;
      }
      out += r;
      const next = ch[i + 1];
      if (next === VIRAMA) i++;
      else if (next && MATRAS[next]) {
        out += MATRAS[next];
        i++;
      } else if (next && (CONS[next] || next === "ं" || next === "ँ")) out += "a"; // inherent vowel inside a word
      continue;
    }
    if (VOWELS[c]) out += VOWELS[c];
    else if (c === "ं" || c === "ँ") out += "n";
    else if (!/[ऀ-ॿ]/.test(c)) out += c;
  }
  return out;
}

/** "पप्पू भाई" -> "Pappu bhai". Roman input is returned as typed. */
export function romanName(name: string): string {
  if (!/[ऀ-ॿ]/.test(name)) return name;
  const r = name.split(/\s+/).map(word).join(" ");
  return r.charAt(0).toUpperCase() + r.slice(1);
}
