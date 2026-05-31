import { GRID_SEED } from "./seed";
import { hash32, unitFloat } from "./hash";
import { sampleLetter } from "./markov";

/** A Chunk is CHUNK_SIZE × CHUNK_SIZE Cells (ADR-0001 / CONTEXT). */
export const CHUNK_SIZE = 10;
export const CHUNK_AREA = CHUNK_SIZE * CHUNK_SIZE;

/** Index into a Chunk's 100-char string for a Local Offset. */
export function localIndex(localX: number, localY: number): number {
  return localY * CHUNK_SIZE + localX;
}

/**
 * The Generator (ADR-0008): pure, deterministic, no seed parameter. Returns the
 * Chunk at the given Chunk Coordinate as a 100-char A–Z string indexed
 * `localY*10 + localX`. Words span Chunk boundaries because adjacent Chunks are
 * generated from the same eternal seed.
 *
 * PLACEHOLDER: samples each Cell independently from the unigram model. The real
 * Generator (Markov-directional, orientation flipping every 2 Chunks) will replace
 * the body while keeping this exact signature and contract.
 */
function computeChunk(chunkX: number, chunkY: number): string {
  let out = "";
  for (let i = 0; i < CHUNK_AREA; i++) {
    const u = unitFloat(hash32(GRID_SEED, chunkX, chunkY, i));
    out += sampleLetter(u);
  }
  return out;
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
