/**
 * The HTTP wire contract between client and server. Lives in the shared package so
 * both sides agree by construction. (Captured here per the design handoff; not yet
 * an ADR.)
 */
import type { Direction } from "./direction";
import type { Cell } from "./address";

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
  /** Re-signed session token, to be stored back in localStorage. */
  readonly jwt: string;
}

/** POST /session response — a freshly minted anonymous session. */
export interface SessionResponse {
  readonly jwt: string;
  readonly playerId: string;
}

/** GET /daily response — today's revealed Daily Words. */
export interface DailyResponse {
  readonly date: string; // YYYY-MM-DD (UTC)
  readonly words: readonly string[];
}

export type LeaderboardSubject = "word" | "player";
export type LeaderboardWindow = "all" | "24h";

export interface LeaderboardEntry {
  readonly name: string; // Word string, or Player id
  readonly score: number;
}

export interface LeaderboardResponse {
  readonly subject: LeaderboardSubject;
  readonly window: LeaderboardWindow;
  readonly entries: readonly LeaderboardEntry[];
}
