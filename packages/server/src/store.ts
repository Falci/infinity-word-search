import type { LeaderboardEntry, LeaderboardWindow } from "@iws/shared";

/**
 * The server's only persistence (ADR-0006): aggregate + bounded, plus per-Player state
 * that is TTL-bounded to ~24h (ADR-0012). Every method maps to a native Redis
 * primitive in the production implementation; an in-memory implementation backs tests
 * and local dev. There is still NO permanent (Player, Word) table — the dedup set is
 * 24h-TTL'd and only prevents a Player re-scoring a Word they have already found
 * (ADR-0014, rekeyed from Occurrence to Word).
 */
export interface Store {
  /** Increment an Occurrence's lifetime counter; returns the count after (the "Nth"). */
  incrOccurrence(occKey: string): Promise<number>;

  /**
   * Record one Find of a Word at `hourEpoch` (epoch hours): bumps the all-time
   * counter, the current 24h hourly bucket, and the Word leaderboards. Also retires the
   * Word from Bounty eligibility — a Word found anywhere can never become the Bounty
   * (CONTEXT: the Bounty is single-use). Returns the all-time count AFTER this Find.
   */
  recordWordFind(word: string, hourEpoch: number): Promise<number>;

  /**
   * Has this Player already scored this Word within the live dedup window? The
   * server-side per-Word scoring guard (ADR-0014, amending ADR-0012's per-Occurrence
   * guard): a Word a Player has found anywhere — replayed, rolled back, or genuinely
   * re-found at a new spot — is rejected here before any shared counter moves. `now`
   * lets the in-memory store model the sticky 24h TTL; the Redis store relies on key
   * expiry and ignores it.
   */
  hasFoundWord(playerId: string, word: string, now: number): Promise<boolean>;

  /**
   * Record an accepted Find for a Player: add the Word to the dedup set (sticky 24h
   * TTL, refreshed), add `points` to the all-time Score, add them to the current hourly
   * bucket, update the bounded Player leaderboards, and return the Player's
   * authoritative totals AFTER this Find. The 24h Score is summed from the trailing-24
   * hourly buckets.
   */
  recordPlayerFind(
    playerId: string,
    word: string,
    points: number,
    hourEpoch: number,
    now: number,
  ): Promise<{ allTimeScore: number; score24h: number }>;

  topWords(window: LeaderboardWindow, n: number, nowHour: number): Promise<LeaderboardEntry[]>;
  topPlayers(window: LeaderboardWindow, n: number, nowHour: number): Promise<LeaderboardEntry[]>;

  /**
   * The longest distinct Words found anywhere on the Grid, ranked by length (each
   * entry's `score` is the Word's length). All-time only — length is intrinsic, so no
   * window applies; a Word qualifies the moment it has been found at least once.
   */
  topLongest(n: number): Promise<LeaderboardEntry[]>;

  /**
   * Atomically check + record the combined rate-limit windows for every given scope
   * key. Returns true iff ALL windows for ALL scopes are within budget (and only
   * then are the hits recorded).
   */
  rateLimitOk(scopes: readonly string[], now: number): Promise<boolean>;

  /** Session-mint throttle for an IP. Returns true iff a new mint is allowed. */
  mintThrottleOk(ip: string, now: number): Promise<boolean>;

  /** The current public Bounty Word with when it was set (ms), or null if none. */
  getBounty(): Promise<BountyState | null>;

  /**
   * Seed the Bounty on boot if none is set: load `secondary` into the eligibility
   * pool and pick an initial Bounty from it, stamped at `now`. Idempotent — a no-op
   * once a Bounty exists, so it is safe to call on every boot / every instance.
   */
  seedBounty(secondary: readonly string[], now: number): Promise<void>;

  /**
   * Atomically: if the current Bounty equals `word`, rotate it to a fresh word drawn
   * from the eligibility pool (never a Word found before), stamped at `nextSince`, and
   * report the claim plus how long the claimed word had been wanted (`since`, ms). If
   * the pool is exhausted the Bounty clears. Non-matching `word` → `{ claimed: false }`.
   * A Redis Lua script in production (ADR-0006); the race-free single claim is the
   * whole point of the Bounty (CONTEXT).
   */
  claimBountyIfMatch(word: string, nextSince: number): Promise<BountyClaim>;
}

/** The public Bounty: the wanted Word and the epoch-ms it became wanted. */
export interface BountyState {
  readonly word: string;
  readonly since: number;
}

/** Outcome of a Bounty claim attempt; `since` is the claimed word's wanted-since (ms). */
export interface BountyClaim {
  readonly claimed: boolean;
  readonly since: number;
}
