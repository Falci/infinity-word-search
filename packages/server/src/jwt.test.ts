import { describe, it, expect } from "vitest";
import { signSession, verifySession } from "./jwt";
import { mintClaims, recordFind } from "./session";

const secret = "test-secret-please-change";

describe("session JWT", () => {
  it("round-trips claims through sign + verify", async () => {
    const claims = recordFind(mintClaims(), "occ-1", 42, Date.now());
    const token = await signSession(claims, secret);
    const back = await verifySession(token, secret);
    expect(back.playerId).toBe(claims.playerId);
    expect(back.allTimeScore).toBe(42);
    expect(back.found).toEqual(claims.found);
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await signSession(mintClaims(), secret);
    await expect(verifySession(token, "wrong-secret")).rejects.toThrow();
  });
});
