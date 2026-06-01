/**
 * Scoring: points = Word Value × decay(Word Popularity) × bonuses, frozen at find
 * time (CONTEXT / ADR-0007). The MULTIPLIERS and the decay curve are deliberately
 * open tuning knobs — these defaults are a reasonable starting point, not a decision
 * recorded in an ADR. Tune freely.
 */
import { wordValue } from "./wordvalue";

export const BONUS_MULTIPLIERS = {
  /** First Player to find a given Occurrence. */
  firstFinder: 1.5,
  /** The Word is one of today's Daily Words. */
  daily: 2.0,
  /** The Find runs on a diagonal — harder to spot, so it pays more. */
  diagonal: 1.25,
} as const;

/**
 * The Bounty Word's reward grows with how long it has gone unclaimed (CONTEXT / ADR-0011):
 * the longer a word is "wanted", the more its claim pays. Modelled as a multiplier that
 * starts at `base` and rises `perHour` for every hour wanted, capped at `max`. At zero
 * hours it equals the old flat Bounty multiplier, so a just-set Bounty pays as before.
 */
export const BOUNTY_TUNING = {
  base: 10,
  perHour: 2,
  max: 100,
} as const;

/** The Bounty multiplier for a Word that has been wanted `hoursWanted` hours. */
export function bountyMultiplier(hoursWanted: number): number {
  const hours = Math.max(0, hoursWanted);
  return Math.min(BOUNTY_TUNING.max, BOUNTY_TUNING.base + BOUNTY_TUNING.perHour * hours);
}

/**
 * The points a Bounty Word is worth right now, before popularity decay and the
 * firstFinder bonus — the figure shown to Players on the public wanted poster. Rises
 * continuously with `hoursWanted`, so clients recompute it live.
 */
export function bountyEstimate(word: string, hoursWanted: number): number {
  return Math.round(wordValue(word) * bountyMultiplier(hoursWanted));
}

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
  /** The Find runs on a diagonal axis (CONTEXT / ADR-0009). */
  readonly diagonal: boolean;
  /** How long the claimed Bounty had been wanted (hours); only read when `bounty`. */
  readonly bountyHoursWanted?: number;
}

/**
 * The full factor stack behind a Find's points — one shared source of truth for both the
 * authoritative total and the itemized receipt the client renders (CONTEXT: Score). Each
 * multiplier is 1 when its bonus does not apply, so `total === round(base × every factor)`.
 */
export interface ScoreBreakdown {
  /** Intrinsic Word Value (surprisal), before any decay or bonus. */
  readonly base: number;
  /** Popularity decay factor in (0, 1]. */
  readonly popularityDecay: number;
  /** First-finder multiplier: BONUS_MULTIPLIERS.firstFinder, or 1. */
  readonly firstFinderMult: number;
  /** Daily-Word multiplier: BONUS_MULTIPLIERS.daily, or 1. */
  readonly dailyMult: number;
  /** Diagonal multiplier: BONUS_MULTIPLIERS.diagonal, or 1. */
  readonly diagonalMult: number;
  /** Bounty multiplier (time-scaled), or 1 when the Find did not claim the Bounty. */
  readonly bountyMult: number;
  /** The frozen, rounded points awarded. */
  readonly total: number;
}

export function scoreFind(input: ScoreInput): ScoreBreakdown {
  const decay = popularityDecay(input.popularity);
  const firstFinderMult = input.firstFinder ? BONUS_MULTIPLIERS.firstFinder : 1;
  const dailyMult = input.daily ? BONUS_MULTIPLIERS.daily : 1;
  const diagonalMult = input.diagonal ? BONUS_MULTIPLIERS.diagonal : 1;
  const bountyMult = input.bounty ? bountyMultiplier(input.bountyHoursWanted ?? 0) : 1;

  const total = Math.round(
    input.wordValue * decay * firstFinderMult * dailyMult * diagonalMult * bountyMult,
  );

  return {
    base: input.wordValue,
    popularityDecay: decay,
    firstFinderMult,
    dailyMult,
    diagonalMult,
    bountyMult,
    total,
  };
}
