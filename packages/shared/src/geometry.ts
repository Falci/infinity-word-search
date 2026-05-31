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
 * lie exactly on one of the four forward Directions — with the canonical (left-most;
 * top-most for vertical) start Cell — or null. Off-axis runs are rejected, not
 * snapped (CONTEXT). Runs shorter than the minimum are also rejected.
 */
export function lineBetween(a: Cell, b: Cell): Line | null {
  const ax = globalX(a);
  const ay = globalY(a);
  const bx = globalX(b);
  const by = globalY(b);

  const dx = bx - ax;
  const dy = by - ay;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);

  let direction: Direction;
  let length: number;

  if (dy === 0 && dx !== 0) {
    direction = "H";
    length = adx + 1;
  } else if (dx === 0 && dy !== 0) {
    direction = "V";
    length = ady + 1;
  } else if (adx === ady && adx !== 0) {
    // A forward diagonal: reading left→right, it goes down (↘) or up (↗).
    direction = dx * dy > 0 ? "DD" : "DU";
    length = adx + 1;
  } else {
    return null; // off-axis
  }

  if (length < MIN_FIND_LENGTH) return null;

  // Canonical start: the left-most endpoint (top-most for vertical, where dx === 0).
  const start = direction === "V" ? (ay <= by ? a : b) : ax <= bx ? a : b;
  return { direction, start: normalizeCell(start), length };
}
