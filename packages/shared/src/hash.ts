/**
 * Deterministic, integer-only hashing for the Generator. No floats in the mixing
 * path (ADR-0005: parity by construction). Inputs are coerced to int32; this is
 * fine for the placeholder Generator. The real Generator + Markov tables (supplied
 * later by the project owner) plug in behind the same module contract.
 */

function mix(h: number, n: number): number {
  h = Math.imul(h ^ (n | 0), 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

/** A 32-bit unsigned hash of the seed plus an arbitrary tuple of integers. */
export function hash32(seed: number, ...nums: number[]): number {
  let h = seed >>> 0;
  for (const n of nums) h = mix(h, n);
  // Final avalanche (fmix32).
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Map a 32-bit hash to a uniform float in [0, 1). */
export function unitFloat(h: number): number {
  return (h >>> 0) / 0x1_0000_0000;
}

/**
 * Seeded streaming PRNG used by the Generator: xmur3 to derive a 32-bit seed from a
 * string, then mulberry32 for the per-Cell stream. Same string ⇒ same sequence, so
 * a Chunk is fully deterministic from its Chunk Coordinate (ADR-0008).
 */
function xmur3(str: string): () => number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function mulberry32(a: number): () => number {
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A deterministic `() => [0, 1)` stream seeded by an arbitrary string. */
export function makeRng(seedString: string): () => number {
  return mulberry32(xmur3(seedString)());
}
