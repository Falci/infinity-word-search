import { generateChunk, localIndex } from "./generator";
import { advanceCell, type Cell } from "./address";
import type { Step } from "./direction";

/** The letter at a single Cell, re-derived from the Generator. */
export function readCell(cell: Cell): string {
  const chunk = generateChunk(cell.chunkX, cell.chunkY);
  return chunk[localIndex(cell.localX, cell.localY)]!;
}

/**
 * Read `length` Cells starting at `start` and stepping in the given Direction.
 * This is what server-side geometric Validation compares against the claimed Word.
 */
export function readRun(start: Cell, step: Step, length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += readCell(advanceCell(start, step, i));
  }
  return out;
}
