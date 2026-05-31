import { DIRECTIONS, advanceCell, globalX, globalY, type Line, type Cell } from "@iws/shared";

/** Global cell key "gx,gy" — the unit of local highlighting. */
export function cellKeyXY(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

/** Expand a Line into the global cell keys it covers. */
export function lineCells(line: Line): string[] {
  const step = DIRECTIONS[line.direction];
  const keys: string[] = [];
  for (let i = 0; i < line.length; i++) {
    const c = advanceCell(line.start, step, i);
    keys.push(cellKeyXY(globalX(c), globalY(c)));
  }
  return keys;
}

/** The canonical start Cell as a global key (for dedup of own Finds). */
export function startKey(start: Cell): string {
  return cellKeyXY(globalX(start), globalY(start));
}
