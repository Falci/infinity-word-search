import { placeholderModel, type MarkovModel } from "./markov";

/**
 * Total surprisal of a Word under the Markov model: −Σ log₂ P(letter | context)
 * (ADR-0007). One number that grows with both length and letter-sequence
 * improbability. The model conditions on up to `order` preceding letters.
 */
export function surprisal(word: string, model: MarkovModel): number {
  const w = word.toUpperCase();
  let bits = 0;
  for (let i = 0; i < w.length; i++) {
    const context = w.slice(Math.max(0, i - model.order), i);
    const p = model.prob(context, w[i]!);
    bits += -Math.log2(p);
  }
  return bits;
}

/**
 * Word Value: the intrinsic points a Word is worth before popularity decay and
 * bonuses. Static per Word, computed from the shared model so the client's preview
 * and the server's authoritative figure always agree (ADR-0005 / ADR-0007).
 */
export function wordValue(word: string, model: MarkovModel = placeholderModel): number {
  return surprisal(word, model);
}
