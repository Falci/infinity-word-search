import { SignJWT, jwtVerify } from "jose";
import type { SessionClaims, FoundEntry } from "./session";

/**
 * The JWT IS the session (ADR-0003). HS256 with a server secret. No expiry: the
 * token's value is its rolling-24h found-set, which the server prunes on each Find;
 * a stale token simply carries an empty window. The server re-signs on every
 * accepted Find.
 */
function keyOf(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims, secret: string): Promise<string> {
  return new SignJWT({
    playerId: claims.playerId,
    allTimeScore: claims.allTimeScore,
    found: claims.found,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .sign(keyOf(secret));
}

export async function verifySession(token: string, secret: string): Promise<SessionClaims> {
  const { payload } = await jwtVerify(token, keyOf(secret));
  return {
    playerId: String(payload.playerId),
    allTimeScore: Number(payload.allTimeScore ?? 0),
    found: Array.isArray(payload.found) ? (payload.found as FoundEntry[]) : [],
  };
}
