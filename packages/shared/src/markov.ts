/**
 * The Markov model behind the Grid. The SAME tables that weight the Generator's
 * letters (see generator.ts) also score a Word's surprisal (ADR-0007: Word Value is
 * the model's own surprisal, not an external frequency list). These tables are the
 * single source of truth, imported by both sides, so the Generator and Word Value
 * cannot drift.
 *
 * `gridModel` mirrors the Generator's per-letter conditional EXACTLY for the case the
 * Generator actually biases on — the preceding letter in walk order: a `HINT_FOLLOW`
 * chance of following a digraph hint, otherwise an English-weighted draw. The Generator's
 * Pivot Stages (ADR-0010) are rigid transforms of that same walk, so a run read along the
 * Stage's favoured axis (horizontal or vertical) is faithful by construction; off-axis
 * (diagonal) runs are a close approximation. Surprisal scores the Word's letters, not its
 * position, so Word Value is independent of Stage either way.
 */

export interface MarkovModel {
  /** How many preceding letters the model conditions on (1 = previous letter). */
  readonly order: number;
  /**
   * Probability of `letter` given the preceding `context` (its last `order` letters,
   * possibly empty at a word's start). Always > 0 for every A–Z letter, so surprisal
   * is finite.
   */
  prob(context: string, letter: string): number;
}

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// English-weighted letters, ordered most→least frequent (Generator letter pool).
export const LETTERS: readonly string[] = [
  "E", "T", "A", "O", "I", "N", "S", "H", "R", "D",
  "L", "C", "U", "M", "W", "F", "G", "Y", "P", "B",
  "V", "K", "J", "X", "Q", "Z",
];

// Approximate English letter frequencies, index-aligned with LETTERS.
export const WEIGHTS: readonly number[] = [
  12.0, 9.1, 8.1, 7.5, 7.0, 6.7, 6.3, 6.1, 6.0, 4.3,
  4.0, 2.8, 2.8, 2.4, 2.4, 2.2, 2.0, 2.0, 1.9, 1.5,
  1.0, 0.8, 0.15, 0.15, 0.1, 0.07,
];

export const TOTAL_WEIGHT = WEIGHTS.reduce((a, b) => a + b, 0);

/** Small digraph bias: after a key letter, lean toward these followers. */
export const NEXT_LETTER_HINTS: Record<string, readonly string[]> = {
  Q: ["U"],
  T: ["H", "R", "E", "A"],
  H: ["E", "I", "A"],
  E: ["R", "N", "D", "S"],
  I: ["N", "T", "S"],
  A: ["N", "R", "T"],
  O: ["N", "R", "U"],
};

/** Chance the Generator follows a digraph hint instead of a weighted draw. */
export const HINT_FOLLOW = 0.35;

const WEIGHT_OF: Record<string, number> = Object.fromEntries(
  LETTERS.map((l, i) => [l, WEIGHTS[i]!]),
);

/** Marginal (context-free) probability of a single A–Z letter. */
export function weightProb(letter: string): number {
  return (WEIGHT_OF[letter] ?? 0) / TOTAL_WEIGHT;
}

export const gridModel: MarkovModel = {
  order: 1,
  prob(context, letter) {
    const prev = context.length > 0 ? context[context.length - 1]! : "";
    const base = weightProb(letter);
    const hints = prev ? NEXT_LETTER_HINTS[prev] : undefined;
    if (!hints) return base;
    const hitFraction = hints.filter((h) => h === letter).length / hints.length;
    return HINT_FOLLOW * hitFraction + (1 - HINT_FOLLOW) * base;
  },
};
