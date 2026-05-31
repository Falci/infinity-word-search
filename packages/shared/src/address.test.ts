import { describe, it, expect } from "vitest";
import { stepCell, normalizeCell, cellKey, type Cell } from "./address";
import { DIRECTIONS } from "./direction";

const at = (chunkX: number, chunkY: number, localX: number, localY: number): Cell => ({
  chunkX,
  chunkY,
  localX,
  localY,
});

describe("normalizeCell", () => {
  it("borrows a chunk when localX goes below 0", () => {
    expect(normalizeCell(at(0, 0, -1, 3))).toEqual(at(-1, 0, 9, 3));
  });

  it("carries a chunk when localY goes above 9", () => {
    expect(normalizeCell(at(0, 0, 4, 10))).toEqual(at(0, 1, 4, 0));
  });

  it("leaves an in-range cell untouched", () => {
    expect(normalizeCell(at(2, -5, 7, 1))).toEqual(at(2, -5, 7, 1));
  });
});

describe("stepCell", () => {
  it("steps horizontally across the right chunk edge", () => {
    // local (9,4) of chunk (0,0) stepping → lands in chunk (1,0) local (0,4)
    expect(stepCell(at(0, 0, 9, 4), DIRECTIONS.H)).toEqual(at(1, 0, 0, 4));
  });

  it("steps diagonally-up across both a top edge and forward", () => {
    // ↗ is dx=+1, dy=-1: from local (9,0) of (0,0) → chunk (1,-1) local (0,9)
    expect(stepCell(at(0, 0, 9, 0), DIRECTIONS.DU)).toEqual(at(1, -1, 0, 9));
  });
});

describe("cellKey", () => {
  it("is a stable string for the same cell", () => {
    expect(cellKey(at(1, -2, 3, 4))).toBe(cellKey(at(1, -2, 3, 4)));
    expect(cellKey(at(1, -2, 3, 4))).not.toBe(cellKey(at(1, -2, 4, 3)));
  });
});
