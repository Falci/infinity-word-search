import { randomUUID } from "node:crypto";

/**
 * Session claims carried by the JWT (ADR-0003). The token IS the Player identity:
 * an anonymous id, a monotonic all-time Score, and a rolling-24h found-set from
 * which the 24h Score and per-Player dedup derive. No server-side per-Player table.
 *
 * This module is the pure logic over those claims; `jwt.ts` signs/verifies them.
 */

export const WINDOW_MS = 24 * 60 * 60 * 1000;

/** One entry in the rolling found-set: Occurrence key, find timestamp (ms), points. */
export interface FoundEntry {
  readonly o: string;
  readonly t: number;
  readonly p: number;
}

export interface SessionClaims {
  readonly playerId: string;
  readonly allTimeScore: number;
  readonly found: readonly FoundEntry[];
}

export function mintClaims(): SessionClaims {
  return { playerId: randomUUID(), allTimeScore: 0, found: [] };
}

/** Drop found-set entries older than the 24h window. */
export function pruneFound(found: readonly FoundEntry[], now: number): FoundEntry[] {
  const cutoff = now - WINDOW_MS;
  return found.filter((f) => f.t > cutoff);
}

/** The trailing-24h Score: sum of points found within the window. */
export function score24h(found: readonly FoundEntry[], now: number): number {
  const cutoff = now - WINDOW_MS;
  let total = 0;
  for (const f of found) if (f.t > cutoff) total += f.p;
  return total;
}

/** Has this Player found the given Occurrence within the window? (dedup) */
export function hasFound(found: readonly FoundEntry[], occKey: string, now: number): boolean {
  const cutoff = now - WINDOW_MS;
  return found.some((f) => f.o === occKey && f.t > cutoff);
}

/** Append a validated Find: prune stale entries, add it, bump the all-time Score. */
export function recordFind(
  claims: SessionClaims,
  occKey: string,
  points: number,
  now: number,
): SessionClaims {
  return {
    playerId: claims.playerId,
    allTimeScore: claims.allTimeScore + points,
    found: [...pruneFound(claims.found, now), { o: occKey, t: now, p: points }],
  };
}
