/**
 * A bounded least-recently-used cache. Once it exceeds `limit` entries, only the
 * least-recently-used entry (the one untouched longest) is evicted — not the whole cache,
 * so a hot working set survives. Built on the insertion-order guarantee of `Map`: every
 * `get`/`set` re-inserts the key at the most-recently-used end, so the oldest key is
 * always the first one `keys()` yields.
 *
 * Values must not be `undefined` — a missing key and a stored `undefined` are
 * indistinguishable through `get` (it returns `undefined` for both). Use `has` if you
 * need to store falsy values without that ambiguity.
 */
export class LruCache<K, V> {
  private readonly map = new Map<K, V>();

  constructor(private readonly limit: number) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError(`LruCache limit must be a positive integer, got ${limit}`);
    }
  }

  get size(): number {
    return this.map.size;
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value === undefined) return undefined;
    // Touch: move to the most-recently-used end so it's evicted last.
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    // Delete first so an existing key MOVES to the MRU end rather than updating in place.
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.limit) {
      // Evict the least-recently-used: the oldest (first-inserted) surviving key.
      const oldest = this.map.keys().next().value as K;
      this.map.delete(oldest);
    }
  }
}
