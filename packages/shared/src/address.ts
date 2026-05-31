import { CHUNK_SIZE } from "./generator";
import type { Step } from "./direction";

/**
 * A Cell is addressed by an explicit signed 4-tuple — Chunk Coordinate plus Local
 * Offset (ADR-0001). This is the only arithmetic-safe address: stepping is a clean
 * (dx, dy) on the local pair with a chunk borrow at the 0/9 edge, valid across the
 * origin and into negatives.
 */
export interface Cell {
  readonly chunkX: number;
  readonly chunkY: number;
  readonly localX: number; // 0–9 once normalized
  readonly localY: number; // 0–9 once normalized
}

function floorDiv(n: number, d: number): number {
  return Math.floor(n / d);
}

function floorMod(n: number, d: number): number {
  return ((n % d) + d) % d;
}

/** Fold any out-of-range Local Offset back into 0–9 with the matching chunk borrow. */
export function normalizeCell(cell: Cell): Cell {
  const chunkX = cell.chunkX + floorDiv(cell.localX, CHUNK_SIZE);
  const chunkY = cell.chunkY + floorDiv(cell.localY, CHUNK_SIZE);
  return {
    chunkX,
    chunkY,
    localX: floorMod(cell.localX, CHUNK_SIZE),
    localY: floorMod(cell.localY, CHUNK_SIZE),
  };
}

/** Move one Cell in the given Direction step. */
export function stepCell(cell: Cell, step: Step): Cell {
  return normalizeCell({
    chunkX: cell.chunkX,
    chunkY: cell.chunkY,
    localX: cell.localX + step.dx,
    localY: cell.localY + step.dy,
  });
}

/** Move `n` Cells in the given Direction step. */
export function advanceCell(cell: Cell, step: Step, n: number): Cell {
  return normalizeCell({
    chunkX: cell.chunkX,
    chunkY: cell.chunkY,
    localX: cell.localX + step.dx * n,
    localY: cell.localY + step.dy * n,
  });
}

/** Canonical string key for a Cell (used in Occurrence keys). */
export function cellKey(cell: Cell): string {
  const c = normalizeCell(cell);
  return `${c.chunkX},${c.chunkY},${c.localX},${c.localY}`;
}

export function cellsEqual(a: Cell, b: Cell): boolean {
  return cellKey(a) === cellKey(b);
}
