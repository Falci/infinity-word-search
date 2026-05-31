import {
  validateFind,
  occurrenceKey,
  wordValue,
  scoreFind,
  type FindRequest,
  type WordList,
} from "@iws/shared";
import type { Store } from "./store";
import { recordFind, hasFound, score24h, type SessionClaims } from "./session";

const HOUR_MS = 3_600_000;

export interface FindDeps {
  readonly store: Store;
  readonly wordList: WordList;
  /** Today's Daily Words (uppercased). */
  readonly dailyWords: ReadonlySet<string>;
  /** Chooses the next secret Bounty Word when the current one is claimed. */
  readonly pickBounty: () => string;
}

export interface ProcessResult {
  readonly accepted: boolean;
  readonly reason?: "invalid" | "duplicate" | "rate_limited";
  readonly points: number;
  readonly occurrenceCount: number;
  readonly wordTimesFound: number;
  readonly bountyHit: boolean;
  readonly dailyHit: boolean;
  /** The Player's claims after this Find (the HTTP layer signs them into a JWT). */
  readonly claims: SessionClaims;
}

function reject(
  claims: SessionClaims,
  reason: ProcessResult["reason"],
): ProcessResult {
  return {
    accepted: false,
    reason,
    points: 0,
    occurrenceCount: 0,
    wordTimesFound: 0,
    bountyHit: false,
    dailyHit: false,
    claims,
  };
}

/**
 * The /find flow (ADR-0002): rate check → geometric+lexical Validation → dedup vs
 * the JWT found-set → score = Word Value × decay(Popularity) × bonuses → update
 * Redis → atomic Bounty check → return re-signable claims. Pure orchestration: no
 * HTTP, no JWT signing, so it is fully testable against any Store.
 */
export async function processFind(
  deps: FindDeps,
  claims: SessionClaims,
  request: FindRequest,
  rateScopes: readonly string[],
  now: number,
): Promise<ProcessResult> {
  // 1. Rate limit (per-IP AND per-Player, combined windows).
  if (!(await deps.store.rateLimitOk(rateScopes, now))) {
    return reject(claims, "rate_limited");
  }

  // 2. Validate (geometric + lexical).
  const normalized: FindRequest = { ...request, word: request.word.toUpperCase() };
  if (!validateFind(normalized, deps.wordList).valid) {
    return reject(claims, "invalid");
  }

  // 3. Dedup against the JWT's rolling-24h found-set.
  const occKey = occurrenceKey(normalized);
  if (hasFound(claims.found, occKey, now)) {
    return reject(claims, "duplicate");
  }

  // 4. Tally + score.
  const hourEpoch = Math.floor(now / HOUR_MS);
  const wordTimesFound = await deps.store.recordWordFind(normalized.word, hourEpoch);
  const occurrenceCount = await deps.store.incrOccurrence(occKey);

  const firstFinder = occurrenceCount === 1;
  const dailyHit = deps.dailyWords.has(normalized.word);
  const bountyHit = await deps.store.claimBountyIfMatch(normalized.word, deps.pickBounty());

  const points = scoreFind({
    wordValue: wordValue(normalized.word),
    popularity: wordTimesFound - 1, // popularity as of just before this Find
    firstFinder,
    daily: dailyHit,
    bounty: bountyHit,
  });

  // 5. Re-sign claims + update the bounded Player leaderboards.
  const nextClaims = recordFind(claims, occKey, points, now);
  await deps.store.recordPlayerScore(
    nextClaims.playerId,
    nextClaims.allTimeScore,
    score24h(nextClaims.found, now),
    hourEpoch,
  );

  return {
    accepted: true,
    points,
    occurrenceCount,
    wordTimesFound,
    bountyHit,
    dailyHit,
    claims: nextClaims,
  };
}
