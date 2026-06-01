/**
 * The viewport's world Cell position as a shareable URL fragment (`#x,y`). Reading the
 * hash on load drops the Player back where they (or a friend) left off; every pan
 * rewrites it. The Grid is one eternal field (ADR-0008), so a coordinate is a permanent
 * address — a link to `#1234,-56` always shows the same letters.
 */

export interface Pos {
  readonly x: number;
  readonly y: number;
}

/** Parse a `#x,y` (or `x,y`) fragment into a Pos, or null if it isn't one. */
export function parsePos(hash: string): Pos | null {
  const m = /^#?\s*(-?\d+)\s*,\s*(-?\d+)\s*$/.exec(hash);
  if (!m) return null;
  return { x: parseInt(m[1]!, 10), y: parseInt(m[2]!, 10) };
}

export function formatPos(p: Pos): string {
  return `${p.x},${p.y}`;
}

/** How far from the origin a random jump may land, on each axis. */
export const RANDOM_RANGE = 1_000;

/** A random spot on the Grid — the "Random Spot" jump. `rand` injectable for tests. */
export function randomSpot(rand: () => number = Math.random): Pos {
  const pick = () => Math.round((rand() * 2 - 1) * RANDOM_RANGE);
  return { x: pick(), y: pick() };
}

/** Read the current position from the URL hash (browser glue). */
export function readPosFromUrl(): Pos | null {
  return typeof location !== "undefined" ? parsePos(location.hash) : null;
}

/**
 * Reflect a position into the URL hash without growing history (replaceState), so panning
 * doesn't flood the back button. replaceState fires no `hashchange`, so this never loops
 * with the app's own hashchange listener.
 */
export function writePosToUrl(p: Pos): void {
  if (typeof history !== "undefined") {
    history.replaceState(null, "", `#${formatPos(p)}`);
  }
}
