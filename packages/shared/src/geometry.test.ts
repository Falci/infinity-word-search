import { describe, it, expect } from "vitest";
import { globalX, globalY, lineBetween } from "./geometry";
import type { Cell } from "./address";

const at = (chunkX: number, chunkY: number, localX: number, localY: number): Cell => ({
  chunkX,
  chunkY,
  localX,
  localY,
});

describe("globalX / globalY", () => {
  it("map a Cell to absolute integer coordinates across chunk borders", () => {
    expect(globalX(at(1, 0, 3, 0))).toBe(13);
    expect(globalX(at(-1, 0, 9, 0))).toBe(-1);
    expect(globalY(at(0, 2, 0, 4))).toBe(24);
  });
});

describe("lineBetween", () => {
  it("recognizes a left→right drag as forward horizontal, starting where the drag began", () => {
    const line = lineBetween(at(0, 0, 2, 2), at(0, 0, 5, 2));
    expect(line).toEqual({ direction: "H", start: at(0, 0, 2, 2), length: 4 });
  });

  it("recognizes a right→left drag as reverse horizontal (HR), keeping the drag's order", () => {
    const line = lineBetween(at(0, 0, 5, 2), at(0, 0, 2, 2));
    expect(line).toEqual({ direction: "HR", start: at(0, 0, 5, 2), length: 4 });
  });

  it("recognizes a top→bottom drag as forward vertical", () => {
    const line = lineBetween(at(0, 0, 3, 1), at(0, 0, 3, 6));
    expect(line).toEqual({ direction: "V", start: at(0, 0, 3, 1), length: 6 });
  });

  it("recognizes a bottom→top drag as reverse vertical (VR)", () => {
    const line = lineBetween(at(0, 0, 3, 6), at(0, 0, 3, 1));
    expect(line).toEqual({ direction: "VR", start: at(0, 0, 3, 6), length: 6 });
  });

  it("recognizes diagonal-down ↘ and its reverse ↖ (DDR)", () => {
    expect(lineBetween(at(0, 0, 1, 1), at(0, 0, 4, 4))).toEqual({
      direction: "DD",
      start: at(0, 0, 1, 1),
      length: 4,
    });
    expect(lineBetween(at(0, 0, 4, 4), at(0, 0, 1, 1))).toEqual({
      direction: "DDR",
      start: at(0, 0, 4, 4),
      length: 4,
    });
  });

  it("recognizes diagonal-up ↗ and its reverse ↙ (DUR)", () => {
    // drag up-right: bottom-left (2,5) → top-right (5,2)
    expect(lineBetween(at(0, 0, 2, 5), at(0, 0, 5, 2))).toEqual({
      direction: "DU",
      start: at(0, 0, 2, 5),
      length: 4,
    });
    // drag down-left: top-right (5,2) → bottom-left (2,5)
    expect(lineBetween(at(0, 0, 5, 2), at(0, 0, 2, 5))).toEqual({
      direction: "DUR",
      start: at(0, 0, 5, 2),
      length: 4,
    });
  });

  it("rejects an off-axis drag (not snapped)", () => {
    expect(lineBetween(at(0, 0, 0, 0), at(0, 0, 3, 1))).toBeNull();
  });

  it("rejects a single cell (below minimum length)", () => {
    expect(lineBetween(at(0, 0, 2, 2), at(0, 0, 2, 2))).toBeNull();
  });
});
