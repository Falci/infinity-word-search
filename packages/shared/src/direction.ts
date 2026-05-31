/**
 * The four forward Directions (CONTEXT / ADR: no reverse — the Generator is
 * directional, so words emerge reading toward increasing column). The canonical
 * start Cell of a Find is the left-most (top-most for vertical).
 */
export type Direction = "H" | "V" | "DD" | "DU";

export interface Step {
  readonly dx: number;
  readonly dy: number;
}

export const DIRECTIONS: Record<Direction, Step> = {
  H: { dx: 1, dy: 0 }, // horizontal →
  V: { dx: 0, dy: 1 }, // vertical ↓
  DD: { dx: 1, dy: 1 }, // diagonal-down ↘
  DU: { dx: 1, dy: -1 }, // diagonal-up ↗
};

export const ALL_DIRECTIONS: readonly Direction[] = ["H", "V", "DD", "DU"];

export function isDirection(value: string): value is Direction {
  return value === "H" || value === "V" || value === "DD" || value === "DU";
}
