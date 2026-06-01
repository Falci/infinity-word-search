import { describe, it, expect } from "vitest";
import { createWordList } from "./wordlist";

describe("createWordList", () => {
  it("recognizes a contained word case-insensitively", () => {
    const list = createWordList(["TREE", "cat"]);
    expect(list.has("tree")).toBe(true);
    expect(list.has("CAT")).toBe(true);
    expect(list.has("dog")).toBe(false);
  });

  it("reports its size, deduping case-insensitively", () => {
    expect(createWordList(["sun", "cat", "CAT"]).size).toBe(2);
  });

  it("drops words below the minimum Word length", () => {
    const list = createWordList(["a", "to", "cat", "tree"]);
    expect(list.size).toBe(2);
    expect(list.has("cat")).toBe(true);
    expect(list.has("to")).toBe(false);
    expect(list.has("a")).toBe(false);
  });
});
