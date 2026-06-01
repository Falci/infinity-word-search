import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { loadWordList, wordListPath } from "./wordlist-load";

describe("loadWordList", () => {
  it("resolves the dictionary file inside the shared package", () => {
    const path = wordListPath();
    expect(path).toMatch(/shared[/\\]data[/\\]wordlist\.txt$/);
    expect(existsSync(path)).toBe(true);
  });

  it("builds a WordList from the real dictionary", () => {
    const list = loadWordList();
    // A few everyday words must be present, case-insensitively (createWordList uppercases).
    expect(list.has("tree")).toBe(true);
    expect(list.has("PUZZLE")).toBe(true);
    // The full English list is large; guard against an accidentally truncated file.
    expect(list.size).toBeGreaterThan(100_000);
  });

  it("does not admit a blank entry from a trailing newline", () => {
    expect(loadWordList().has("")).toBe(false);
  });
});
