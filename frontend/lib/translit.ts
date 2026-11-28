// Typing an Indian language in English letters: "vanakkam" -> வணக்கம், "namaste" -> नमस्ते.
// A small rule-based scheme. Unicode Indian scripts share one layout, so one table
// (positions in the Devanagari block) works for each script by moving to its block.

type Cfg = { base: number; finalVirama: boolean; dravidian: boolean; tamil?: boolean; bengali?: boolean };

export const SCRIPTS: Record<string, Cfg> = {
  hi: { base: 0x0900, finalVirama: false, dravidian: false },
  mr: { base: 0x0900, finalVirama: false, dravidian: false },
  ne: { base: 0x0900, finalVirama: false, dravidian: false },
  bn: { base: 0x0980, finalVirama: false, dravidian: false, bengali: true },
  as: { base: 0x0980, finalVirama: false, dravidian: false, bengali: true },
  pa: { base: 0x0a00, finalVirama: false, dravidian: false },
  gu: { base: 0x0a80, finalVirama: false, dravidian: false },
  or: { base: 0x0b00, finalVirama: false, dravidian: false },
  ta: { base: 0x0b80, finalVirama: true, dravidian: true, tamil: true },
  te: { base: 0x0c00, finalVirama: false, dravidian: true },
  kn: { base: 0x0c80, finalVirama: false, dravidian: true },
  ml: { base: 0x0d00, finalVirama: true, dravidian: true },
};

// Consonants: letters -> offset. Longest match first.
const CONS: [string, number][] = [
  ["chh", 0x1b], ["ksh", -1], ["kh", 0x16], ["gh", 0x18], ["ng", 0x19], ["ch", 0x1a], ["jh", 0x1d], ["ny", 0x1e],
  ["Th", 0x20], ["Dh", 0x22], ["th", 0x25], ["dh", 0x27], ["ph", 0x2b], ["bh", 0x2d], ["sh", 0x36], ["Sh", 0x37],
  ["zh", 0x34], ["rr", 0x31],
  ["k", 0x15], ["g", 0x17], ["c", 0x1a], ["j", 0x1c], ["T", 0x1f], ["D", 0x21], ["N", 0x23], ["t", 0x24], ["d", 0x26],
  ["n", 0x28], ["p", 0x2a], ["f", 0x2b], ["b", 0x2c], ["m", 0x2e], ["y", 0x2f], ["r", 0x30], ["R", 0x31], ["l", 0x32],
  ["L", 0x33], ["v", 0x35], ["w", 0x35], ["s", 0x38], ["S", 0x37], ["h", 0x39], ["q", 0x15], ["z", 0x1c], ["x", -2],
];
// Vowels: letters -> [independent offset, sign offset (0 = none)].
function vowels(cfg: Cfg): [string, [number, number]][] {
  const e: [number, number] = cfg.dravidian ? [0x0e, 0x46] : [0x0f, 0x47];
  const o: [number, number] = cfg.dravidian ? [0x12, 0x4a] : [0x13, 0x4b];
  return [
    ["aa", [0x06, 0x3e]], ["ai", [0x10, 0x48]], ["au", [0x14, 0x4c]], ["ee", cfg.dravidian ? [0x0f, 0x47] : [0x08, 0x40]],
    ["ii", [0x08, 0x40]], ["oo", cfg.dravidian ? [0x13, 0x4b] : [0x0a, 0x42]], ["uu", [0x0a, 0x42]],
    ["A", [0x06, 0x3e]], ["I", [0x08, 0x40]], ["U", [0x0a, 0x42]], ["E", [0x0f, 0x47]], ["O", [0x13, 0x4b]],
    ["a", [0x05, 0]], ["i", [0x07, 0x3f]], ["u", [0x09, 0x41]], ["e", e], ["o", o],
  ];
}

const VIRAMA = 0x4d;
const ANUSVARA = 0x02;

// Tamil has fewer consonant letters: map the others to the nearest one.
const TAMIL_MAP: Record<number, number> = {
  0x16: 0x15, 0x17: 0x15, 0x18: 0x15, 0x1b: 0x1a, 0x1d: 0x1c, 0x20: 0x1f, 0x21: 0x1f, 0x22: 0x1f,
  0x25: 0x24, 0x26: 0x24, 0x27: 0x24, 0x2b: 0x2a, 0x2c: 0x2a, 0x2d: 0x2a, 0x36: 0x37,
};

function consonants(off: number, cfg: Cfg): number[] {
  if (off === -1) return [0x15, VIRAMA, 0x37]; // ksh
  if (off === -2) return [0x15, VIRAMA, 0x38]; // x = ks
  let o = off;
  if (cfg.tamil) o = TAMIL_MAP[o] ?? o;
  if (cfg.bengali && o === 0x35) o = 0x2c; // Bengali writes v as b
  return [o];
}

/** Convert one word written in English letters. Anything else is left as it is. */
export function translitWord(word: string, lang: string): string {
  const cfg = SCRIPTS[lang];
  if (!cfg || !/^[A-Za-z]+$/.test(word)) return word;
  const V = vowels(cfg);
  const out: number[] = [];
  let i = 0;
  let pending = false; // last thing written was a consonant still waiting for its vowel
  const match = <T,>(table: [string, T][]): [string, T] | null => {
    for (const [k, v] of table) {
      if (word.startsWith(k, i)) return [k, v];
      // Lower-case letters also match their capital forms only when the table has no exact lower-case entry.
    }
    for (const [k, v] of table) if (k.length > 1 && word.toLowerCase().startsWith(k, i) && k === k.toLowerCase()) return [k, v];
    return null;
  };
  while (i < word.length) {
    // "M" or "n" before a consonant at the end of a syllable can be anusvara; keep it simple: "M" only.
    if (word[i] === "M") {
      out.push(ANUSVARA);
      pending = false;
      i += 1;
      continue;
    }
    const v = match(V);
    if (v) {
      const [k, [ind, sign]] = v;
      if (pending) {
        out.pop(); // drop the virama added after the consonant
        if (sign) out.push(sign);
      } else {
        out.push(ind);
      }
      pending = false;
      i += k.length;
      continue;
    }
    const c = match(CONS);
    if (c) {
      const [k, off] = c;
      let codes = consonants(off, cfg);
      // Tamil: "n" inside a word is usually ன, at the start or before t/d it is ந.
      if (cfg.tamil && k === "n") {
        const next = word.slice(i + 1, i + 2).toLowerCase();
        codes = [i === 0 || next === "t" || next === "d" ? 0x28 : 0x29];
      }
      out.push(...codes, VIRAMA);
      pending = true;
      i += k.length;
      continue;
    }
    i += 1; // unknown letter: skip
  }
  // A final consonant keeps its virama in Tamil and Malayalam; elsewhere the "a" is silent.
  if (pending && !cfg.finalVirama) out.pop();
  return String.fromCodePoint(...out.map((o) => cfg.base + o));
}

/** Convert every English-letter word in a piece of text. */
export function translitText(text: string, lang: string): string {
  return text.replace(/[A-Za-z]+/g, (w) => translitWord(w, lang));
}

/**
 * After a space or punctuation, convert the English-letter word just typed before the cursor.
 * Returns the new value and cursor position, or null if nothing changed.
 */
export function convertLastWord(value: string, cursor: number, lang: string): { value: string; cursor: number } | null {
  const before = value.slice(0, cursor);
  const m = before.match(/([A-Za-z]+)([\s.,!?;:]+)$/);
  if (!m) return null;
  const word = translitWord(m[1], lang);
  if (word === m[1]) return null;
  const start = before.length - m[0].length;
  const nextBefore = before.slice(0, start) + word + m[2];
  return { value: nextBefore + value.slice(cursor), cursor: nextBefore.length };
}

/** Which ready language a piece of text is written in, from its script. */
export function detectScript(text: string): string | null {
  const counts: Record<string, number> = {};
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    const lang =
      c >= 0x0900 && c <= 0x097f ? "hi" : c >= 0x0980 && c <= 0x09ff ? "bn" : c >= 0x0a00 && c <= 0x0a7f ? "pa" :
      c >= 0x0a80 && c <= 0x0aff ? "gu" : c >= 0x0b00 && c <= 0x0b7f ? "or" : c >= 0x0b80 && c <= 0x0bff ? "ta" :
      c >= 0x0c00 && c <= 0x0c7f ? "te" : c >= 0x0c80 && c <= 0x0cff ? "kn" : c >= 0x0d00 && c <= 0x0d7f ? "ml" :
      c >= 0x0600 && c <= 0x06ff ? "ur" : null;
    if (lang) counts[lang] = (counts[lang] ?? 0) + 1;
  }
  // Assamese shares the Bengali block; ৰ and ৱ are used only in Assamese.
  if (counts.bn && /[\u09F0\u09F1]/.test(text)) {
    counts.as = counts.bn;
    delete counts.bn;
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 3 ? best[0] : null;
}
