import { CHUNK_SIZE } from "./generator";
import { normalizeCell, type Cell } from "./address";
import type { Direction } from "./direction";
import { MIN_FIND_LENGTH } from "./validate";

/** Absolute integer coordinates of a Cell (chunk * 10 + local). */
export function globalX(cell: Cell): number {
  return cell.chunkX * CHUNK_SIZE + cell.localX;
}
export function globalY(cell: Cell): number {
  return cell.chunkY * CHUNK_SIZE + cell.localY;
}

/** Build a Cell from absolute integer coordinates. */
export function cellAt(gx: number, gy: number): Cell {
  return normalizeCell({ chunkX: 0, chunkY: 0, localX: gx, localY: gy });
}

export interface Line {
  readonly direction: Direction;
  readonly start: Cell;
  readonly length: number;
}

/**
 * Given two endpoint Cells from a drag-painted run, return the Find Line if the two
 * lie exactly on one of the eight Directions — or null. The run is read in the drag's
 * own order: `a` is the start (the Word's first letter) and the Direction is whichever
 * of the eight the drag follows, including the reverse readings (CONTEXT / ADR-0009).
 * Off-axis runs are rejected, not snapped. Runs shorter than the minimum are rejected.
 */
export function lineBetween(a: Cell, b: Cell): Line | null {
  const dx = globalX(b) - globalX(a);
  const dy = globalY(b) - globalY(a);
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);

  let direction: Direction;
  let length: number;

  if (dy === 0 && dx !== 0) {
    direction = dx > 0 ? "H" : "HR";
    length = adx + 1;
  } else if (dx === 0 && dy !== 0) {
    direction = dy > 0 ? "V" : "VR";
    length = ady + 1;
  } else if (adx === ady && adx !== 0) {
    // A diagonal read in the drag's direction: ↘/↗ forward, ↖/↙ reverse.
    if (dx > 0) direction = dy > 0 ? "DD" : "DU";
    else direction = dy > 0 ? "DUR" : "DDR";
    length = adx + 1;
  } else {
    return null; // off-axis
  }

  if (length < MIN_FIND_LENGTH) return null;

  // Start is where the drag began — the Cell holding the Word's first letter.
  return { direction, start: normalizeCell(a), length };
}
