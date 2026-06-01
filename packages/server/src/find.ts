import {
  validateFind,
  occurrenceKey,
  wordValue,
  scoreFind,
  type FindRequest,
  type WordList,
} from "@iws/shared";
import type { Store } from "./store";

const HOUR_MS = 3_600_000;

export interface FindDeps {
  readonly store: Store;
  readonly wordList: WordList;
  /** Today's Daily Words (uppercased). */
  readonly dailyWords: ReadonlySet<string>;
}

export interface ProcessResult {
  readonly accepted: boolean;
  readonly reason?: "invalid" | "duplicate" | "rate_limited";
  readonly points: number;
  readonly occurrenceCount: number;
  readonly wordTimesFound: number;
  readonly bountyHit: boolean;
  readonly dailyHit: boolean;
  /** The Player's authoritative totals after this Find (0 on a rejected Find). */
  readonly allTimeScore: number;
  readonly score24h: number;
}

function reject(reason: ProcessResult["reason"]): ProcessResult {
  return {
    accepted: false,
    reason,
    points: 0,
    occurrenceCount: 0,
    wordTimesFound: 0,
    bountyHit: false,
    dailyHit: false,
    allTimeScore: 0,
    score24h: 0,
  };
}

/**
 * The /find flow (ADR-0002, ADR-0012): rate check → geometric+lexical Validation →
 * server-side dedup (the replay guard) → score = Word Value × decay(Popularity) ×
 * bonuses → update Redis → atomic Bounty check → return the Player's new totals. Pure
 * orchestration over a `playerId` and any Store: no HTTP, no JWT. The JWT is an
 * immutable bearer id, so nothing here signs or mutates a token.
 */
export async function processFind(
  deps: FindDeps,
  playerId: string,
  request: FindRequest,
  rateScopes: readonly string[],
  now: number,
): Promise<ProcessResult> {
  // 1. Rate limit (per-IP AND per-Player, combined windows).
  if (!(await deps.store.rateLimitOk(rateScopes, now))) {
    return reject("rate_limited");
  }

  // 2. Validate (geometric + lexical).
  const normalized: FindRequest = { ...request, word: request.word.toUpperCase() };
  if (!validateFind(normalized, deps.wordList).valid) {
    return reject("invalid");
  }

  // 3. Server-side dedup (ADR-0012): the replay/rollback guard. Reject BEFORE touching
  // any shared counter, so a replayed Find can never inflate the tallies.
  const occKey = occurrenceKey(normalized);
  if (await deps.store.hasFoundOccurrence(playerId, occKey, now)) {
    return reject("duplicate");
  }

  // 4. Tally + score.
  const hourEpoch = Math.floor(now / HOUR_MS);
  const wordTimesFound = await deps.store.recordWordFind(normalized.word, hourEpoch);
  const occurrenceCount = await deps.store.incrOccurrence(occKey);

  const firstFinder = occurrenceCount === 1;
  const dailyHit = deps.dailyWords.has(normalized.word);
  // Claiming the Bounty rotates it to a fresh word and tells us how long it had been
  // wanted, so the reward can scale with the wait (CONTEXT / ADR-0011).
  const claim = await deps.store.claimBountyIfMatch(normalized.word, now);
  const bountyHit = claim.claimed;
  const bountyHoursWanted = bountyHit ? (now - claim.since) / HOUR_MS : 0;

  const points = scoreFind({
    wordValue: wordValue(normalized.word),
    popularity: wordTimesFound - 1, // popularity as of just before this Find
    firstFinder,
    daily: dailyHit,
    bounty: bountyHit,
    bountyHoursWanted,
  });

  // 5. Record the Find server-side (dedup set + Score + buckets + leaderboards) and read
  // back the Player's authoritative totals.
  const { allTimeScore, score24h } = await deps.store.recordPlayerFind(
    playerId,
    occKey,
    points,
    hourEpoch,
    now,
  );

  return {
    accepted: true,
    points,
    occurrenceCount,
    wordTimesFound,
    bountyHit,
    dailyHit,
    allTimeScore,
    score24h,
  };
}
