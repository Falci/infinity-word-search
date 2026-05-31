/**
 * Scoring: points = Word Value × decay(Word Popularity) × bonuses, frozen at find
 * time (CONTEXT / ADR-0007). The MULTIPLIERS and the decay curve are deliberately
 * open tuning knobs — these defaults are a reasonable starting point, not a decision
 * recorded in an ADR. Tune freely.
 */

export const BONUS_MULTIPLIERS = {
  /** First Player to find a given Occurrence. */
  firstFinder: 1.5,
  /** The Word is one of today's Daily Words. */
  daily: 2.0,
  /** The Find landed on the secret Bounty Word. */
  bounty: 10.0,
} as const;

/**
 * Popularity decay: 1 for a never-found Word, asymptotically shrinking as a Word is
 * found more. "The more a Word has been found, the less it pays."
 */
export function popularityDecay(popularity: number): number {
  return 1 / (1 + Math.log2(1 + Math.max(0, popularity)));
}

export interface ScoreInput {
  /** Intrinsic Word Value (surprisal). */
  readonly wordValue: number;
  /** Current Word Popularity used for decay. */
  readonly popularity: number;
  readonly firstFinder: boolean;
  readonly daily: boolean;
  readonly bounty: boolean;
}

export function scoreFind(input: ScoreInput): number {
  let multiplier = 1;
  if (input.firstFinder) multiplier *= BONUS_MULTIPLIERS.firstFinder;
  if (input.daily) multiplier *= BONUS_MULTIPLIERS.daily;
  if (input.bounty) multiplier *= BONUS_MULTIPLIERS.bounty;

  return Math.round(input.wordValue * popularityDecay(input.popularity) * multiplier);
}
