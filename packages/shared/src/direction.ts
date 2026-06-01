/**
 * The eight Directions a Find can run (CONTEXT / ADR-0009: reverse readings count).
 * Each of the four axes is readable both ways, so a Word emerges whether the letters
 * run toward increasing column (H/V/DD/DU) or decreasing (the `*R` reverses). The
 * canonical start Cell of a Find is always the Cell holding the Word's first letter,
 * so `readRun(start, DIRECTIONS[dir], len)` spells the Word exactly.
 */
export type Direction = "H" | "V" | "DD" | "DU" | "HR" | "VR" | "DDR" | "DUR";

export interface Step {
  readonly dx: number;
  readonly dy: number;
}

export const DIRECTIONS: Record<Direction, Step> = {
  H: { dx: 1, dy: 0 }, // horizontal →
  V: { dx: 0, dy: 1 }, // vertical ↓
  DD: { dx: 1, dy: 1 }, // diagonal-down ↘
  DU: { dx: 1, dy: -1 }, // diagonal-up ↗
  HR: { dx: -1, dy: 0 }, // horizontal ←
  VR: { dx: 0, dy: -1 }, // vertical ↑
  DDR: { dx: -1, dy: -1 }, // diagonal ↖ (reverse of DD)
  DUR: { dx: -1, dy: 1 }, // diagonal ↙ (reverse of DU)
};

export const ALL_DIRECTIONS: readonly Direction[] = ["H", "V", "DD", "DU", "HR", "VR", "DDR", "DUR"];

/** Each Direction paired with the opposite reading along the same axis (an involution). */
export const REVERSE_OF: Record<Direction, Direction> = {
  H: "HR",
  V: "VR",
  DD: "DDR",
  DU: "DUR",
  HR: "H",
  VR: "V",
  DDR: "DD",
  DUR: "DU",
};

/** True for the four reverse Directions (letters run toward decreasing column/row). */
export function isReverse(direction: Direction): boolean {
  return direction === "HR" || direction === "VR" || direction === "DDR" || direction === "DUR";
}

/** True for the four diagonal Directions (the Find runs along both axes at once). */
export function isDiagonal(direction: Direction): boolean {
  const { dx, dy } = DIRECTIONS[direction];
  return dx !== 0 && dy !== 0;
}

export function isDirection(value: string): value is Direction {
  return Object.prototype.hasOwnProperty.call(DIRECTIONS, value);
}
