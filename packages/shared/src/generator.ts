import { GRID_SEED } from "./seed";
import { makeRng } from "./hash";
import { LETTERS, WEIGHTS, TOTAL_WEIGHT, NEXT_LETTER_HINTS, HINT_FOLLOW } from "./markov";
import { LruCache } from "./lru";

/** A Chunk is CHUNK_SIZE × CHUNK_SIZE Cells (ADR-0001 / CONTEXT). */
export const CHUNK_SIZE = 10;
export const CHUNK_AREA = CHUNK_SIZE * CHUNK_SIZE;

/** Index into a Chunk's 100-char string for a Local Offset. */
export function localIndex(localX: number, localY: number): number {
  return localY * CHUNK_SIZE + localX;
}

/**
 * The Pivot pattern (ADR-0010). The Generator's letter bias is *directional* — it
 * leans on the previously generated Cell — so left-as-is it would only thicken
 * horizontal-forward Words while vertical and reversed readings (which ADR-0009 lets
 * Players Find) stay pure noise. Each Chunk therefore generates in one of four Stages
 * that rotate / mirror the generation walk, so every reading axis gets its turn at
 * being dense:
 *
 *  - `regular`        walk left→right (+x)   → favours H  (→)
 *  - `pivot`          walk top→bottom (+y)   → favours V  (↓)
 *  - `reverse`        walk right→left (−x)   → favours HR (←)
 *  - `pivot-reverse`  walk bottom→top (−y)   → favours VR (↑)
 *
 * A Stage holds across a *block of STAGE_BLOCK Chunks* before flipping, so a biased
 * run can carry the full ~20 Cells of two adjacent same-Stage Chunks — long enough for
 * 10+ letter Words to fall out of the noise.
 */
export type GenStage = "regular" | "pivot" | "reverse" | "pivot-reverse";

export const GEN_STAGES: readonly GenStage[] = ["regular", "pivot", "reverse", "pivot-reverse"];

/** Chunks per block before the Stage flips (the ~20-Cell run reach). */
export const STAGE_BLOCK = 2;

/**
 * Which Stage a Chunk generates in. Deterministic from the Chunk Coordinate: blocks of
 * STAGE_BLOCK Chunks (on both axes) share a Stage, and successive blocks cycle through
 * GEN_STAGES so all four are evenly tiled across the infinite Grid.
 */
export function stageFor(chunkX: number, chunkY: number): GenStage {
  const blockX = Math.floor(chunkX / STAGE_BLOCK);
  const blockY = Math.floor(chunkY / STAGE_BLOCK);
  const phase = ((((blockX + blockY) % 4) + 4) % 4);
  return GEN_STAGES[phase]!;
}

/** Weighted English letter draw from the shared tables. */
function weightedLetter(rng: () => number): string {
  let r = rng() * TOTAL_WEIGHT;
  for (let i = 0; i < LETTERS.length; i++) {
    r -= WEIGHTS[i]!;
    if (r <= 0) return LETTERS[i]!;
  }
  return "E";
}

/** Next letter given the previous one: a digraph hint or a weighted draw. */
function nextLetter(previous: string, rng: () => number): string {
  const hints = NEXT_LETTER_HINTS[previous];
  if (hints && rng() < HINT_FOLLOW) {
    return hints[Math.floor(rng() * hints.length)]!;
  }
  return weightedLetter(rng);
}

/**
 * Fill a Chunk in *walk space*: row by row (`v` outer, `u` inner), each Cell biasing off
 * the previous Cell in the walk (the `u−1` neighbour, or the row above at a row start).
 * Returned as `canon[v][u]`. Every Stage is a relabelling of these same letters, so a
 * Chunk's content is one canonical biased fill seen from one of four orientations.
 */
function canonicalFill(rng: () => number): string[][] {
  const canon: string[][] = [];
  for (let v = 0; v < CHUNK_SIZE; v++) {
    const row: string[] = [];
    for (let u = 0; u < CHUNK_SIZE; u++) {
      let previous: string | null = null;
      if (u > 0) previous = row[u - 1]!;
      else if (v > 0) previous = canon[v - 1]![u]!;
      row[u] = previous ? nextLetter(previous, rng) : weightedLetter(rng);
    }
    canon[v] = row;
  }
  return canon;
}

/**
 * Place a walk-space Cell `(u, v)` into the Chunk's Local Offset `(x, y)` for a Stage.
 * `regular` is the identity; the others rotate (`pivot`, the transpose) and/or mirror
 * the walk so its directional bias points along a different reading axis.
 */
function placeForStage(stage: GenStage, u: number, v: number): { x: number; y: number } {
  const last = CHUNK_SIZE - 1;
  switch (stage) {
    case "regular":
      return { x: u, y: v };
    case "pivot":
      return { x: v, y: u };
    case "reverse":
      return { x: last - u, y: v };
    case "pivot-reverse":
      return { x: v, y: last - u };
  }
}

/**
 * Compute the Chunk at `(chunkX, chunkY)` *as if* it used the given Stage. The real
 * Generator picks the Stage via `stageFor`; this explicit form exists so the orientation
 * behaviour is exact and testable, and for tooling. Pure and deterministic.
 */
export function computeStageChunk(chunkX: number, chunkY: number, stage: GenStage): string {
  const rng = makeRng(`${GRID_SEED}:${chunkX}:${chunkY}`);
  const canon = canonicalFill(rng);
  const cells = new Array<string>(CHUNK_AREA);
  for (let v = 0; v < CHUNK_SIZE; v++) {
    for (let u = 0; u < CHUNK_SIZE; u++) {
      const { x, y } = placeForStage(stage, u, v);
      cells[localIndex(x, y)] = canon[v]![u]!;
    }
  }
  return cells.join("");
}

/**
 * The Generator (ADR-0008): pure, deterministic, no seed parameter. Returns the Chunk at
 * the given Chunk Coordinate as a 100-char A–Z string indexed `localY*10 + localX`. The
 * Chunk's Stage (ADR-0010) is fixed by its coordinate, so generation stays a pure
 * function of position.
 */
function computeChunk(chunkX: number, chunkY: number): string {
  return computeStageChunk(chunkX, chunkY, stageFor(chunkX, chunkY));
}

// Pure-function memoization: the Generator is referentially transparent, so caching is
// always safe. An LRU bounds memory while keeping the working set hot — the Chunks the
// viewport is actively rendering (and multi-chunk Find spans) survive eviction, instead
// of the whole cache being dropped the moment it fills.
const cache = new LruCache<string, string>(4096);

export function generateChunk(chunkX: number, chunkY: number): string {
  const key = `${chunkX},${chunkY}`;
  let chunk = cache.get(key);
  if (chunk === undefined) {
    chunk = computeChunk(chunkX, chunkY);
    cache.set(key, chunk);
  }
  return chunk;
}
