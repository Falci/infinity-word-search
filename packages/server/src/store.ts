import type { LeaderboardEntry, LeaderboardWindow } from "@iws/shared";

/**
 * The server's only persistence (ADR-0006): aggregate + bounded. Every method maps
 * to a native Redis primitive in the production implementation; an in-memory
 * implementation backs tests and local dev. There is NO per-Player and NO
 * (Player, Occurrence) table — dedup lives in the JWT (ADR-0003).
 */
export interface Store {
  /** Increment an Occurrence's lifetime counter; returns the count after (the "Nth"). */
  incrOccurrence(occKey: string): Promise<number>;

  /**
   * Record one Find of a Word at `hourEpoch` (epoch hours): bumps the all-time
   * counter, the current 24h hourly bucket, and the Word leaderboards. Returns the
   * all-time count AFTER this Find.
   */
  recordWordFind(word: string, hourEpoch: number): Promise<number>;

  /** Update the bounded Player leaderboards from JWT-carried Scores. */
  recordPlayerScore(
    playerId: string,
    allTimeScore: number,
    score24h: number,
    hourEpoch: number,
  ): Promise<void>;

  topWords(window: LeaderboardWindow, n: number, nowHour: number): Promise<LeaderboardEntry[]>;
  topPlayers(window: LeaderboardWindow, n: number, nowHour: number): Promise<LeaderboardEntry[]>;

  /**
   * Atomically check + record the combined rate-limit windows for every given scope
   * key. Returns true iff ALL windows for ALL scopes are within budget (and only
   * then are the hits recorded).
   */
  rateLimitOk(scopes: readonly string[], now: number): Promise<boolean>;

  /** Session-mint throttle for an IP. Returns true iff a new mint is allowed. */
  mintThrottleOk(ip: string, now: number): Promise<boolean>;

  /** The current secret Bounty Word, or null if unset. */
  getBounty(): Promise<string | null>;

  /** Set the Bounty only if none is set (idempotent seeding on boot). */
  setBountyIfUnset(word: string): Promise<void>;

  /**
   * Atomically: if the current Bounty equals `word`, rotate it to `next` and return
   * true (this Find claimed it); otherwise leave it and return false. Implemented
   * with a Redis Lua script in production (ADR-0006); the race-free claim is the
   * whole point of the Bounty (CONTEXT).
   */
  claimBountyIfMatch(word: string, next: string): Promise<boolean>;
}
