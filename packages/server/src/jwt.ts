import { SignJWT, jwtVerify } from "jose";
import type { SessionClaims } from "./session";

/**
 * The JWT is an immutable bearer id (ADR-0012). HS256 with a server secret; it carries
 * only the playerId and is minted once at /session — never re-signed, since no mutable
 * state rides in it anymore. No expiry: clearing browser storage is how a Player is
 * abandoned, and the orphaned server-side state TTLs out on its own.
 */
function keyOf(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims, secret: string): Promise<string> {
  return new SignJWT({ playerId: claims.playerId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .sign(keyOf(secret));
}

export async function verifySession(token: string, secret: string): Promise<SessionClaims> {
  const { payload } = await jwtVerify(token, keyOf(secret));
  return { playerId: String(payload.playerId) };
}
