import { randomUUID } from "node:crypto";

/**
 * The session is now just an identity (ADR-0012, superseding ADR-0003). The JWT is an
 * immutable bearer id carrying only the Player's anonymous id; all mutable state — the
 * all-time Score, the trailing-24h Score, and the per-Player dedup of found
 * Occurrences — lives server-side in Redis, keyed by that id. So this module holds
 * nothing but the claim shape and the mint; `jwt.ts` signs/verifies it.
 */
export interface SessionClaims {
  readonly playerId: string;
}

export function mintClaims(): SessionClaims {
  return { playerId: randomUUID() };
}
