import type { Cell, Direction, Line } from "@iws/shared";
import { lineCells } from "./selection";

/**
 * One of the Player's own Finds, kept browser-side (localStorage, browser-lifetime). This
 * single model drives three things: the per-word Grid highlights (its `color` + cells),
 * the side panel rows, and the client-side per-Word "already found" guard (ADR-0014) — the
 * product-facing record of spent Words. The server stays the source of truth; this is a UX
 * record, reset only by clearing storage (which yields a new Player anyway).
 */
export interface FoundWord {
  /** Uppercased Word string — the unit of the per-Word "spent" guard. */
  readonly word: string;
  readonly start: Cell;
  readonly direction: Direction;
  readonly length: number;
  /** Highlight colour, frozen at find time so it is stable across reloads. */
  readonly color: string;
  /** Points the server awarded for this Find (frozen). */
  readonly points: number;
  /** Epoch ms the Find landed — drives the "Recent" sort. */
  readonly foundAt: number;
}

/**
 * A curated, high-contrast palette tuned for the dark Grid — distinct hues so neighbouring
 * Words read as clearly different. Cycled in order as Words are found (CONTEXT: per-word
 * colour from a cycled curated palette).
 */
export const PALETTE = [
  "#5aa0ff", // blue
  "#f0a35a", // orange
  "#7ddf86", // green
  "#e36ad0", // magenta
  "#f0d24a", // gold
  "#5ad8d8", // cyan
  "#b08cff", // violet
  "#ff7a7a", // coral
] as const;

/** The colour the next Find should take, given how many Words have been found so far. */
export function colorForIndex(i: number): string {
  return PALETTE[i % PALETTE.length]!;
}

/** The Find's geometry as a Line, for expanding into the cells it covers. */
export function foundLine(f: FoundWord): Line {
  return { start: f.start, direction: f.direction, length: f.length };
}

/**
 * Map every covered global cell key to the colours of the Words covering it. A cell shared
 * by overlapping Words carries several colours so the Grid can layer them and keep both
 * Words legible (CONTEXT: `[TE(C]A[T)REE]`).
 */
export function cellColorsFrom(found: readonly FoundWord[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const f of found) {
    for (const key of lineCells(foundLine(f))) {
      const colours = map.get(key);
      if (colours) {
        if (!colours.includes(f.color)) colours.push(f.color);
      } else {
        map.set(key, [f.color]);
      }
    }
  }
  return map;
}

/** The set of Words the Player has already found (the client-side per-Word guard). */
export function foundWordSet(found: readonly FoundWord[]): Set<string> {
  return new Set(found.map((f) => f.word));
}

export type FoundSort = "recent" | "length" | "points";

/** Order the rows for the side panel; ties fall back to most-recent for stability. */
export function sortFound(found: readonly FoundWord[], by: FoundSort): FoundWord[] {
  const list = [...found];
  const recent = (a: FoundWord, b: FoundWord) => b.foundAt - a.foundAt;
  switch (by) {
    case "length":
      return list.sort((a, b) => b.length - a.length || recent(a, b));
    case "points":
      return list.sort((a, b) => b.points - a.points || recent(a, b));
    default:
      return list.sort(recent);
  }
}
