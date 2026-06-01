import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { loadFeaturedWords, featuredWordsPath } from "./featured";

describe("loadFeaturedWords", () => {
  it("resolves the secondary word list inside this package", () => {
    const path = featuredWordsPath();
    expect(path).toMatch(/data[/\\]secondary-words\.txt$/);
    expect(existsSync(path)).toBe(true);
  });

  it("loads the full secondary list, uppercased and length-filtered", () => {
    const words = loadFeaturedWords();
    expect(words.length).toBe(2048);
    expect(words).toContain("ABANDON");
    expect(words.every((w) => w === w.toUpperCase())).toBe(true);
    expect(words.every((w) => w.length >= 3)).toBe(true);
  });
});
