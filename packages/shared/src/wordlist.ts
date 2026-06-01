/**
 * The Word List (CONTEXT): the static, finite dictionary a string must appear in to
 * count as a valid Word. Held by both client and server (ADR-0002/0005). The real
 * list file is supplied by the project owner; `createWordList` is the loader contract.
 */
import { MIN_FIND_LENGTH } from "./validate";

export interface WordList {
  has(word: string): boolean;
  readonly size: number;
}

/**
 * A string below this length can never be a valid Word: a Find must span at least
 * {@link MIN_FIND_LENGTH} Cells, so shorter entries are unreachable dead weight. Both the
 * main Word List and the server-only secondary list are filtered to this floor on load.
 */
export const MIN_WORD_LENGTH = MIN_FIND_LENGTH;

export function createWordList(words: Iterable<string>): WordList {
  const set = new Set<string>();
  for (const w of words) {
    if (w.length < MIN_WORD_LENGTH) continue;
    set.add(w.toUpperCase());
  }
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
