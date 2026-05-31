/**
 * The Markov model behind the Grid. The SAME model that weights the Generator's
 * letters also scores a Word's surprisal (ADR-0007: Word Value is the model's own
 * surprisal, not an external frequency list), so client and server agree by
 * construction.
 *
 * This is a PLACEHOLDER order-0 model built from English unigram frequencies — it
 * satisfies the contract (deterministic probabilities, grows surprisal with length
 * and letter rarity) so the rest of the system can be built and tested. The project
 * owner will supply the real higher-order transition tables; they implement the same
 * `MarkovModel` interface and nothing else changes.
 */

export interface MarkovModel {
  /** How many preceding letters the model conditions on (0 = unigram). */
  readonly order: number;
  /**
   * Probability of `letter` given the preceding `context` (the last `order`
   * letters, possibly shorter at a word's start). Must be > 0 for every A–Z letter
   * so surprisal is always finite.
   */
  prob(context: string, letter: string): number;
}

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// Relative English letter frequencies (per-mille-ish). Normalized below.
const FREQ: Record<string, number> = {
  E: 127, T: 91, A: 82, O: 75, I: 70, N: 67, S: 63, H: 61, R: 60, D: 43,
  L: 40, C: 28, U: 28, M: 24, W: 24, F: 22, G: 20, Y: 20, P: 19, B: 15,
  V: 9.8, K: 7.7, J: 1.5, X: 1.5, Q: 0.95, Z: 0.74,
};

const FREQ_TOTAL = Object.values(FREQ).reduce((a, b) => a + b, 0);

/** Normalized unigram probability of a single A–Z letter. */
export function unigramProb(letter: string): number {
  const f = FREQ[letter];
  return f === undefined ? 0 : f / FREQ_TOTAL;
}

/** The placeholder order-0 model used everywhere until the real tables land. */
export const placeholderModel: MarkovModel = {
  order: 0,
  prob(_context, letter) {
    return unigramProb(letter);
  },
};

/** Cumulative distribution over the alphabet, for sampling the Generator. */
const CDF: Array<{ letter: string; cumulative: number }> = (() => {
  let acc = 0;
  return [...ALPHABET].map((letter) => {
    acc += unigramProb(letter);
    return { letter, cumulative: acc };
  });
})();

/** Pick a letter from the model's unigram distribution given a uniform u ∈ [0,1). */
export function sampleLetter(u: number): string {
  for (const { letter, cumulative } of CDF) {
    if (u < cumulative) return letter;
  }
  return "Z"; // floating-point tail guard
}
