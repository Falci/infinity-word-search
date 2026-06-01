import { describe, it, expect } from "vitest";
import {
  type Camera,
  visibleChunks,
  screenToCell,
  cellToScreen,
  pan,
  centerCell,
  centerOn,
} from "./camera";

const cam: Camera = { camX: 0, camY: 0, cellPx: 32 };

describe("visibleChunks", () => {
  it("covers the viewport plus a one-chunk margin, including negatives", () => {
    // A 320×320 viewport at origin shows cells 0..10 → chunks 0..1, plus margin.
    const chunks = visibleChunks(cam, 320, 320);
    const keys = new Set(chunks.map((c) => `${c.cx},${c.cy}`));
    expect(keys.has("0,0")).toBe(true);
    expect(keys.has("1,1")).toBe(true);
    expect(keys.has("-1,-1")).toBe(true); // margin past the top-left edge
  });

  it("shifts the visible set as the camera pans into positive space", () => {
    const moved: Camera = { camX: 100, camY: 0, cellPx: 32 };
    const chunks = visibleChunks(moved, 320, 320);
    expect(chunks.some((c) => c.cx === 10)).toBe(true); // cell 100 → chunk 10
    expect(chunks.some((c) => c.cx === 0)).toBe(false); // origin scrolled away
  });
});

describe("screenToCell / cellToScreen", () => {
  it("round-trips a cell through screen space", () => {
    const screen = cellToScreen(13, -4, cam);
    const back = screenToCell(screen.x + 1, screen.y + 1, cam); // anywhere inside the cell
    expect(back).toEqual({ gx: 13, gy: -4 });
  });

  it("maps a screen point past the left edge to a negative cell", () => {
    expect(screenToCell(-1, 0, cam)).toEqual({ gx: -1, gy: 0 });
  });
});

describe("centerCell / centerOn", () => {
  it("centerOn then centerCell round-trips an arbitrary world cell", () => {
    for (const [x, y] of [
      [0, 0],
      [123, -456],
      [-7, 8],
    ] as const) {
      const moved = centerOn(cam, x, y, 800, 600);
      expect(centerCell(moved, 800, 600)).toEqual({ x, y });
    }
  });

  it("keeps the zoom level while recentering", () => {
    const moved = centerOn(cam, 50, 50, 800, 600);
    expect(moved.cellPx).toBe(cam.cellPx);
  });
});

describe("pan", () => {
  it("moves the camera opposite to the drag delta, scaled by zoom", () => {
    const next = pan(cam, 64, -32); // drag right 64px, up 32px
    expect(next.camX).toBeCloseTo(-2); // 64px / 32px-per-cell
    expect(next.camY).toBeCloseTo(1);
  });
});
