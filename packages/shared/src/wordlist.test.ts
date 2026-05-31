import { describe, it, expect } from "vitest";
import { createWordList } from "./wordlist";

describe("createWordList", () => {
  it("recognizes a contained word case-insensitively", () => {
    const list = createWordList(["TREE", "cat"]);
    expect(list.has("tree")).toBe(true);
    expect(list.has("CAT")).toBe(true);
    expect(list.has("dog")).toBe(false);
  });

  it("reports its size", () => {
    expect(createWordList(["a", "b", "B"]).size).toBe(2);
  });
});
