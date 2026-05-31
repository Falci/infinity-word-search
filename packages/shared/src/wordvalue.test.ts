import { describe, it, expect } from "vitest";
import { surprisal, wordValue } from "./wordvalue";
import { placeholderModel } from "./markov";

describe("surprisal", () => {
  it("grows as a word gets longer (each letter adds positive bits)", () => {
    expect(surprisal("CATS", placeholderModel)).toBeGreaterThan(
      surprisal("CAT", placeholderModel),
    );
  });

  it("is higher for rarer letters than common ones at equal length", () => {
    // Z/Q/X are rare; E/T/A are common — a rare triple should out-score a common one.
    expect(surprisal("ZQX", placeholderModel)).toBeGreaterThan(
      surprisal("EAT", placeholderModel),
    );
  });

  it("is deterministic", () => {
    expect(surprisal("PUZZLE", placeholderModel)).toBe(
      surprisal("PUZZLE", placeholderModel),
    );
  });
});

describe("wordValue", () => {
  it("is case-insensitive and positive", () => {
    expect(wordValue("tree")).toBe(wordValue("TREE"));
    expect(wordValue("TREE")).toBeGreaterThan(0);
  });
});
