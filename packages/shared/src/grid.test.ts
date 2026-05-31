import { describe, it, expect } from "vitest";
import { readCell, readRun } from "./grid";
import { generateChunk, localIndex } from "./generator";
import { advanceCell, type Cell } from "./address";
import { DIRECTIONS } from "./direction";

const at = (chunkX: number, chunkY: number, localX: number, localY: number): Cell => ({
  chunkX,
  chunkY,
  localX,
  localY,
});

describe("readCell", () => {
  it("returns the Generator's letter at a Local Offset", () => {
    const chunk = generateChunk(2, -3);
    expect(readCell(at(2, -3, 5, 7))).toBe(chunk[localIndex(5, 7)]);
  });
});

describe("readRun", () => {
  it("reads a horizontal run that crosses a chunk boundary", () => {
    const start = at(0, 0, 8, 0);
    // 4 cells: (8,0),(9,0) in chunk 0 then (0,0),(1,0) in chunk (1,0)
    const expected = [0, 1, 2, 3]
      .map((i) => readCell(advanceCell(start, DIRECTIONS.H, i)))
      .join("");
    expect(readRun(start, DIRECTIONS.H, 4)).toBe(expected);
  });

  it("reads a diagonal-up run", () => {
    const start = at(0, 0, 0, 5);
    expect(readRun(start, DIRECTIONS.DU, 3)).toHaveLength(3);
    expect(readRun(start, DIRECTIONS.DU, 3)).toMatch(/^[A-Z]{3}$/);
  });
});
