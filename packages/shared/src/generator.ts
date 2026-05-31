import { GRID_SEED } from "./seed";
import { makeRng } from "./hash";
import { LETTERS, WEIGHTS, TOTAL_WEIGHT, NEXT_LETTER_HINTS, HINT_FOLLOW } from "./markov";

/** A Chunk is CHUNK_SIZE × CHUNK_SIZE Cells (ADR-0001 / CONTEXT). */
export const CHUNK_SIZE = 10;
export const CHUNK_AREA = CHUNK_SIZE * CHUNK_SIZE;

/** Index into a Chunk's 100-char string for a Local Offset. */
export function localIndex(localX: number, localY: number): number {
  return localY * CHUNK_SIZE + localX;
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
 * The Generator (ADR-0008): pure, deterministic, no seed parameter. Returns the
 * Chunk at the given Chunk Coordinate as a 100-char A–Z string indexed
 * `localY*10 + localX`. Each Cell biases off its left neighbour (or the top neighbour
 * for the left column), so short English-like runs emerge; the per-Chunk RNG stream
 * is seeded from the one eternal GRID_SEED plus the coordinate.
 */
function computeChunk(chunkX: number, chunkY: number): string {
  const rng = makeRng(`${GRID_SEED}:${chunkX}:${chunkY}`);
  const cells = new Array<string>(CHUNK_AREA);

  for (let y = 0; y < CHUNK_SIZE; y++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      let previous: string | null = null;
      if (x > 0) previous = cells[localIndex(x - 1, y)]!;
      else if (y > 0) previous = cells[localIndex(x, y - 1)]!;

      cells[localIndex(x, y)] = previous ? nextLetter(previous, rng) : weightedLetter(rng);
    }
  }
  return cells.join("");
}

// Pure-function memoization: the Generator is referentially transparent, so caching
// is always safe and keeps repeated reads (rendering, multi-chunk Find spans) cheap.
const cache = new Map<string, string>();
const CACHE_LIMIT = 4096;

export function generateChunk(chunkX: number, chunkY: number): string {
  const key = `${chunkX},${chunkY}`;
  let chunk = cache.get(key);
  if (chunk === undefined) {
    chunk = computeChunk(chunkX, chunkY);
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(key, chunk);
  }
  return chunk;
}
