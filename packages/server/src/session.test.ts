import { describe, it, expect } from "vitest";
import { mintClaims } from "./session";

describe("mintClaims", () => {
  it("creates a bearer identity with a unique id and nothing else (ADR-0012)", () => {
    const a = mintClaims();
    const b = mintClaims();
    expect(a.playerId).toBeTypeOf("string");
    expect(a.playerId).not.toBe(b.playerId);
    // The session is now just an identity; all mutable state lives server-side.
    expect(Object.keys(a)).toEqual(["playerId"]);
  });
});
