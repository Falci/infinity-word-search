import { describe, it, expect } from "vitest";
import { generateChunk, CHUNK_AREA } from "./generator";

describe("generateChunk", () => {
  it("returns a 100-character string of A-Z only", () => {
    const chunk = generateChunk(0, 0);
    expect(chunk).toHaveLength(CHUNK_AREA);
    expect(chunk).toMatch(/^[A-Z]{100}$/);
  });

  it("is deterministic: same coordinate yields the same chunk", () => {
    expect(generateChunk(3, -7)).toBe(generateChunk(3, -7));
  });

  it("produces different content for different coordinates", () => {
    // Not a guarantee in theory, but overwhelmingly true for the placeholder.
    expect(generateChunk(0, 0)).not.toBe(generateChunk(1, 0));
    expect(generateChunk(0, 0)).not.toBe(generateChunk(0, 1));
  });

  it("works for large and negative coordinates", () => {
    expect(generateChunk(-1000, 999999)).toMatch(/^[A-Z]{100}$/);
  });
});
