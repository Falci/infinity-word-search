import { describe, it, expect } from "vitest";
import { signSession, verifySession } from "./jwt";
import { mintClaims } from "./session";

const secret = "test-secret-please-change";

describe("session JWT", () => {
  it("round-trips the bearer id through sign + verify (ADR-0012)", async () => {
    const claims = mintClaims();
    const token = await signSession(claims, secret);
    const back = await verifySession(token, secret);
    expect(back.playerId).toBe(claims.playerId);
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await signSession(mintClaims(), secret);
    await expect(verifySession(token, "wrong-secret")).rejects.toThrow();
  });
});
