/**
 * The Word List (CONTEXT): the static, finite dictionary a string must appear in to
 * count as a valid Word. Held by both client and server (ADR-0002/0005). The real
 * list file is supplied by the project owner; `createWordList` is the loader contract.
 */
export interface WordList {
  has(word: string): boolean;
  readonly size: number;
}

export function createWordList(words: Iterable<string>): WordList {
  const set = new Set<string>();
  for (const w of words) set.add(w.toUpperCase());
  return {
    has: (word) => set.has(word.toUpperCase()),
    get size() {
      return set.size;
    },
  };
}

/**
 * A tiny placeholder Word List so the system runs end-to-end before the real
 * dictionary lands. Skewed to ≤20 letters (the Generator's orientation flips every
 * 2 Chunks, so runs reach ~20 cells).
 */
export const PLACEHOLDER_WORDS: readonly string[] = [
  "CAT", "DOG", "TREE", "STAR", "MOON", "SUN", "RIVER", "STONE", "LIGHT",
  "SHADOW", "FOREST", "MASTER", "PUZZLE", "WANDER", "SILENT", "GARDEN",
  "ANCHOR", "BRIDGE", "CASTLE", "DRAGON", "EMBER", "FROST", "GLACIER",
];

export const placeholderWordList: WordList = createWordList(PLACEHOLDER_WORDS);
