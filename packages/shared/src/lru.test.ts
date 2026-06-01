import { describe, it, expect } from "vitest";
import { LruCache } from "./lru";

describe("LruCache", () => {
  it("stores and retrieves values", () => {
    const c = new LruCache<string, number>(3);
    c.set("a", 1);
    expect(c.get("a")).toBe(1);
    expect(c.get("missing")).toBeUndefined();
    expect(c.size).toBe(1);
  });

  it("rejects a non-positive or non-integer limit", () => {
    expect(() => new LruCache<string, number>(0)).toThrow(RangeError);
    expect(() => new LruCache<string, number>(-1)).toThrow(RangeError);
    expect(() => new LruCache<string, number>(2.5)).toThrow(RangeError);
  });

  it("caps size at the limit", () => {
    const c = new LruCache<string, number>(2);
    c.set("a", 1);
    c.set("b", 2);
    c.set("c", 3);
    expect(c.size).toBe(2);
  });

  it("evicts the least-recently-used entry on overflow", () => {
    const c = new LruCache<string, number>(2);
    c.set("a", 1);
    c.set("b", 2);
    c.set("c", 3); // "a" is the oldest → evicted
    expect(c.has("a")).toBe(false);
    expect(c.has("b")).toBe(true);
    expect(c.has("c")).toBe(true);
  });

  it("a get refreshes recency, sparing a key from the next eviction", () => {
    const c = new LruCache<string, number>(2);
    c.set("a", 1);
    c.set("b", 2);
    expect(c.get("a")).toBe(1); // touch "a" → "b" is now the LRU
    c.set("c", 3); // evicts "b", not "a"
    expect(c.has("a")).toBe(true);
    expect(c.has("b")).toBe(false);
    expect(c.has("c")).toBe(true);
  });

  it("a set on an existing key updates the value and refreshes recency", () => {
    const c = new LruCache<string, number>(2);
    c.set("a", 1);
    c.set("b", 2);
    c.set("a", 11); // update + touch "a" → "b" is now the LRU
    expect(c.get("a")).toBe(11);
    c.set("c", 3); // evicts "b", not "a"
    expect(c.has("a")).toBe(true);
    expect(c.has("b")).toBe(false);
  });

  it("evicts in true LRU order across a longer access pattern", () => {
    const c = new LruCache<string, number>(3);
    c.set("a", 1);
    c.set("b", 2);
    c.set("c", 3);
    c.get("a"); // recency: b, c, a
    c.set("d", 4); // evicts b → {c, a, d}
    expect(c.has("b")).toBe(false);
    c.get("c"); // recency: a, d, c
    c.set("e", 5); // evicts a → {d, c, e}
    expect(c.has("a")).toBe(false);
    expect(c.has("c")).toBe(true);
    expect(c.has("d")).toBe(true);
    expect(c.has("e")).toBe(true);
    expect(c.size).toBe(3);
  });
});
