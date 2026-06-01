/**
 * The HTTP wire contract between client and server. Lives in the shared package so
 * both sides agree by construction. (Captured here per the design handoff; not yet
 * an ADR.)
 */
import type { Direction } from "./direction";
import type { Cell } from "./address";
import type { ScoreBreakdown } from "./scoring";

/** POST /find request body. JWT travels in the Authorization header. */
export interface FindRequest {
  readonly word: string;
  readonly direction: Direction;
  readonly start: Cell;
}

/** POST /find response. */
export interface FindResponse {
  readonly accepted: boolean;
  /** Why it was rejected, when accepted === false. */
  readonly reason?: "invalid" | "duplicate" | "rate_limited";
  readonly points: number;
  /** How many distinct Players have now found this Occurrence (incl. this one). */
  readonly occurrenceCount: number;
  /** All-time times this Word has been found. */
  readonly wordTimesFound: number;
  readonly bountyHit: boolean;
  readonly dailyHit: boolean;
  /**
   * The factor stack behind `points` — base Word Value, popularity decay, and each bonus
   * multiplier — so the client can render an itemized receipt without re-deriving the
   * scoring rules. Present only on an accepted Find.
   */
  readonly breakdown?: ScoreBreakdown;
  /**
   * The Player's authoritative totals AFTER this Find, read back from server state
   * (ADR-0012). Meaningful only when `accepted` (both 0 on a rejected Find). The JWT
   * is an immutable bearer id, so there is nothing to re-sign or store back.
   */
  readonly allTimeScore: number;
  readonly score24h: number;
}

/**
 * POST /session response — a freshly minted anonymous session. The JWT is an immutable
 * bearer id carrying only the playerId; mutable state lives server-side (ADR-0012).
 */
export interface SessionResponse {
  readonly jwt: string;
  readonly playerId: string;
}

/** GET /daily response — today's revealed Daily Words. */
export interface DailyResponse {
  readonly date: string; // YYYY-MM-DD (UTC)
  readonly words: readonly string[];
}

/**
 * GET /bounty response — the public "most wanted" Word. `since` is the epoch-ms the
 * Word became wanted; clients recompute its (time-scaled) value live from it. `word` is
 * null only if the eligibility pool is exhausted.
 */
export interface BountyResponse {
  readonly word: string | null;
  readonly since: number;
}

export type LeaderboardSubject = "word" | "player" | "longest";
export type LeaderboardWindow = "all" | "24h";

export interface LeaderboardEntry {
  readonly name: string; // Word string, or Player id
  // For "word"/"player": a find/score count. For "longest": the Word's length.
  readonly score: number;
}

export interface LeaderboardResponse {
  readonly subject: LeaderboardSubject;
  readonly window: LeaderboardWindow;
  readonly entries: readonly LeaderboardEntry[];
}
