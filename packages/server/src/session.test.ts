import { describe, it, expect } from "vitest";
import {
  mintClaims,
  pruneFound,
  score24h,
  hasFound,
  recordFind,
  WINDOW_MS,
} from "./session";

const now = 1_700_000_000_000;

describe("mintClaims", () => {
  it("creates a player with a unique id, zero score, empty found-set", () => {
    const a = mintClaims();
    const b = mintClaims();
    expect(a.playerId).not.toBe(b.playerId);
    expect(a.allTimeScore).toBe(0);
    expect(a.found).toEqual([]);
  });
});

describe("pruneFound", () => {
  it("drops finds older than the 24h window and keeps recent ones", () => {
    const found = [
      { o: "old", t: now - WINDOW_MS - 1, p: 10 },
      { o: "fresh", t: now - 1000, p: 20 },
    ];
    expect(pruneFound(found, now)).toEqual([{ o: "fresh", t: now - 1000, p: 20 }]);
  });
});

describe("score24h", () => {
  it("sums only points inside the rolling window", () => {
    const found = [
      { o: "old", t: now - WINDOW_MS - 1, p: 10 },
      { o: "a", t: now - 5000, p: 20 },
      { o: "b", t: now - 1000, p: 30 },
    ];
    expect(score24h(found, now)).toBe(50);
  });
});

describe("hasFound", () => {
  it("is true only for an Occurrence found within the window", () => {
    const found = [
      { o: "recent", t: now - 1000, p: 5 },
      { o: "expired", t: now - WINDOW_MS - 1, p: 5 },
    ];
    expect(hasFound(found, "recent", now)).toBe(true);
    expect(hasFound(found, "expired", now)).toBe(false);
    expect(hasFound(found, "never", now)).toBe(false);
  });
});

describe("recordFind", () => {
  it("adds the find, bumps all-time score, and prunes stale entries", () => {
    const claims = {
      playerId: "p1",
      allTimeScore: 100,
      found: [{ o: "stale", t: now - WINDOW_MS - 1, p: 7 }],
    };
    const next = recordFind(claims, "occ-1", 40, now);
    expect(next.allTimeScore).toBe(140);
    expect(next.found.map((f) => f.o)).toEqual(["occ-1"]); // stale pruned
    expect(score24h(next.found, now)).toBe(40);
  });
});
