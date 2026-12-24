import { INNOCENT_WORDS, OFFENSIVE_WORDS } from "./offensiveWords";

/*
 * The basic offensive-content filter for suggestions (docs/PRODUCT.md §5.11).
 *
 * It matches WHOLE words from a short list, never part of a longer word, so
 * תזונה (nutrition) passes. Deliberate misspellings will get through: this
 * stops the obvious cases, it doesn't moderate.
 */

const FINAL_LETTERS: Record<string, string> = {
  ך: "כ",
  ם: "מ",
  ן: "נ",
  ף: "פ",
  ץ: "צ",
};

/** The one-letter Hebrew prefixes: and, the, in, to, from, that, as. */
const PREFIX_LETTERS = "והבלמשכ";
const MAX_PREFIX_LETTERS = 2;

/** Lower case, no niqqud or invisible characters, no final letters. */
function normalize(text: string): string {
  return (
    text
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\p{M}\p{Cf}]/gu, "")
      .replace(/[ךםןףץ]/g, (letter) => FINAL_LETTERS[letter]!)
      // A quote mark inside a word (צה"ל, ה"מילה") doesn't split it.
      .replace(/(?<=\p{L})['"`׳״‘’“”](?=\p{L})/gu, "")
  );
}

function toWords(normalized: string): string[] {
  return normalized.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Listed entries by their first word, each as the words that must follow. */
const listed = new Map<string, string[][]>();
for (const entry of OFFENSIVE_WORDS) {
  const [first, ...rest] = toWords(normalize(entry));
  listed.set(first!, [...(listed.get(first!) ?? []), rest]);
}
const innocent = new Set(INNOCENT_WORDS.map(normalize));

function matchesAt(words: string[], index: number): boolean {
  const word = words[index]!;
  for (let cut = 0; cut <= MAX_PREFIX_LETTERS; cut++) {
    if (cut > 0 && !PREFIX_LETTERS.includes(word[cut - 1] ?? " ")) return false;
    const stem = word.slice(cut);
    if (innocent.has(stem)) return false;
    const found = listed
      .get(stem)
      ?.some((rest) => rest.every((next, i) => words[index + 1 + i] === next));
    if (found) return true;
  }
  return false;
}

/** True when the text contains a listed slur or explicit curse. */
export function isOffensive(text: string): boolean {
  const normalized = normalize(text);
  // A letter repeated 3 or more times may stand for one letter or for two
  // ("fuuuck", "assshole"), so try both.
  return ["$1", "$1$1"].some((letters) => {
    const words = toWords(normalized.replace(/(\p{L})\1{2,}/gu, letters));
    return words.some((_, index) => matchesAt(words, index));
  });
}
