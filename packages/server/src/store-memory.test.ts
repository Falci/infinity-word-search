import { describe, it, expect } from "vitest";
import { InMemoryStore } from "./store-memory";

const HOUR = 3_600_000;

describe("InMemoryStore — occurrence + word tallies", () => {
  it("counts distinct finds of an Occurrence", async () => {
    const s = new InMemoryStore();
    expect(await s.incrOccurrence("occ")).toBe(1);
    expect(await s.incrOccurrence("occ")).toBe(2);
  });

  it("accumulates a Word's all-time count", async () => {
    const s = new InMemoryStore();
    expect(await s.recordWordFind("TREE", 0)).toBe(1);
    expect(await s.recordWordFind("TREE", 0)).toBe(2);
  });

  it("ranks Words by all-time popularity", async () => {
    const s = new InMemoryStore();
    await s.recordWordFind("RARE", 0);
    await s.recordWordFind("COMMON", 0);
    await s.recordWordFind("COMMON", 0);
    const top = await s.topWords("all", 10, 0);
    expect(top.map((e) => e.name)).toEqual(["COMMON", "RARE"]);
    expect(top[0]!.score).toBe(2);
  });

  it("counts a Word's 24h popularity only within the trailing window", async () => {
    const s = new InMemoryStore();
    await s.recordWordFind("OLD", 0); // hour 0
    await s.recordWordFind("OLD", 30); // hour 30 (>24h later)
    const top = await s.topWords("24h", 10, 30);
    expect(top.find((e) => e.name === "OLD")!.score).toBe(1); // only the recent one
  });

  it("ranks distinct found Words by length (each scored by its length)", async () => {
    const s = new InMemoryStore();
    await s.recordWordFind("CAT", 0);
    await s.recordWordFind("ELEPHANT", 0);
    await s.recordWordFind("ELEPHANT", 0); // re-finding doesn't double-count it
    await s.recordWordFind("HORSE", 0);
    const top = await s.topLongest(10);
    expect(top.map((e) => e.name)).toEqual(["ELEPHANT", "HORSE", "CAT"]);
    expect(top[0]).toEqual({ name: "ELEPHANT", score: 8 });
  });

  it("caps the longest board at n entries", async () => {
    const s = new InMemoryStore();
    await s.recordWordFind("AAAA", 0);
    await s.recordWordFind("BBB", 0);
    await s.recordWordFind("CC", 0);
    expect(await s.topLongest(2)).toHaveLength(2);
  });
});

describe("InMemoryStore — player dedup + score (ADR-0014)", () => {
  const DAY = 24 * HOUR;

  it("records a found Word and dedups it within the sticky window", async () => {
    const s = new InMemoryStore();
    expect(await s.hasFoundWord("p", "TREE", 1000)).toBe(false);
    await s.recordPlayerFind("p", "TREE", 10, 0, 1000);
    expect(await s.hasFoundWord("p", "TREE", 2000)).toBe(true);
  });

  it("dedups a Word per Player, not per location — re-finding it anywhere is spent", async () => {
    const s = new InMemoryStore();
    await s.recordPlayerFind("p", "CAT", 10, 0, 1000);
    // Same Word, but the caller is keyed by Word, so a second spot reads as already found.
    expect(await s.hasFoundWord("p", "CAT", 2000)).toBe(true);
    // A different Player has not spent it.
    expect(await s.hasFoundWord("q", "CAT", 2000)).toBe(false);
  });

  it("lets the found-Word set lapse after ~24h of inactivity", async () => {
    const s = new InMemoryStore();
    await s.recordPlayerFind("p", "TREE", 10, 0, 1000);
    expect(await s.hasFoundWord("p", "TREE", 1000 + DAY + 1)).toBe(false);
  });

  it("accumulates the all-time Score and sums only the trailing-24 buckets for 24h", async () => {
    const s = new InMemoryStore();
    const r1 = await s.recordPlayerFind("p", "o1", 10, 0, 0);
    expect(r1.allTimeScore).toBe(10);
    expect(r1.score24h).toBe(10);
    // A second Find 30 epoch-hours later: all-time keeps both, 24h drops the old bucket.
    const r2 = await s.recordPlayerFind("p", "o2", 30, 30, 30 * HOUR);
    expect(r2.allTimeScore).toBe(40);
    expect(r2.score24h).toBe(30);
  });

  it("ranks players by accumulated all-time score", async () => {
    const s = new InMemoryStore();
    await s.recordPlayerFind("p1", "a", 50, 0, 0);
    await s.recordPlayerFind("p2", "b", 80, 0, 0);
    await s.recordPlayerFind("p1", "c", 70, 0, 0); // p1 climbs to 120
    const top = await s.topPlayers("all", 10, 0);
    expect(top.map((e) => e.name)).toEqual(["p1", "p2"]);
    expect(top[0]!.score).toBe(120);
  });

  it("drops players idle beyond 24h from the 24h board", async () => {
    const s = new InMemoryStore();
    await s.recordPlayerFind("idle", "a", 90, 0, 0);
    await s.recordPlayerFind("active", "b", 40, 30, 30 * HOUR);
    const top = await s.topPlayers("24h", 10, 30);
    expect(top.map((e) => e.name)).toEqual(["active"]);
  });
});

describe("InMemoryStore — rate limiting", () => {
  it("allows the first hit then blocks the 1/sec window", async () => {
    const s = new InMemoryStore();
    expect(await s.rateLimitOk(["ip:1.2.3.4"], 1000)).toBe(true);
    expect(await s.rateLimitOk(["ip:1.2.3.4"], 1100)).toBe(false); // same second
    expect(await s.rateLimitOk(["ip:1.2.3.4"], 2100)).toBe(true); // next second
  });

  it("does not record hits when any scope is over budget", async () => {
    const s = new InMemoryStore();
    await s.rateLimitOk(["ip:x"], 1000); // ip:x used its second
    // player:y is fresh but the combined check fails on ip:x, so player:y must NOT be charged
    expect(await s.rateLimitOk(["ip:x", "player:y"], 1100)).toBe(false);
    expect(await s.rateLimitOk(["player:y"], 1200)).toBe(true);
  });
});

describe("InMemoryStore — bounty", () => {
  it("seeds once from the secondary list and exposes the word + since-stamp", async () => {
    const s = new InMemoryStore();
    await s.seedBounty(["FALCON", "RAVEN", "HERON"], 1000);
    await s.seedBounty(["IGNORED"], 9999); // already seeded → no-op
    const b = await s.getBounty();
    expect(b).not.toBeNull();
    expect(["FALCON", "RAVEN", "HERON"]).toContain(b!.word);
    expect(b!.since).toBe(1000);
  });

  it("rejects a non-matching word and reports no claim", async () => {
    const s = new InMemoryStore();
    await s.seedBounty(["FALCON"], 1000);
    const miss = await s.claimBountyIfMatch("RAVEN", 5000);
    expect(miss.claimed).toBe(false);
    expect((await s.getBounty())!.word).toBe("FALCON");
  });

  it("claims atomically, rotates to a different eligible word, and prices the wait", async () => {
    const s = new InMemoryStore();
    await s.seedBounty(["FALCON", "RAVEN"], 1000);
    const word = (await s.getBounty())!.word;

    const claim = await s.claimBountyIfMatch(word, 5000);
    expect(claim.claimed).toBe(true);
    expect(claim.since).toBe(1000); // how long the claimed word had been wanted

    const next = await s.getBounty();
    expect(next!.word).not.toBe(word); // rotated to the other word
    expect(next!.since).toBe(5000);
    expect((await s.claimBountyIfMatch(word, 9000)).claimed).toBe(false); // old word gone
  });

  it("never picks a word that was found anywhere on the grid", async () => {
    const s = new InMemoryStore();
    await s.recordWordFind("RAVEN", 0); // found before seeding
    await s.seedBounty(["FALCON", "RAVEN"], 1000);
    expect((await s.getBounty())!.word).toBe("FALCON"); // RAVEN was retired

    await s.claimBountyIfMatch("FALCON", 2000); // only RAVEN left, but it's ineligible
    expect(await s.getBounty()).toBeNull(); // pool exhausted → no bounty
  });

  it("throttles session mints per IP", async () => {
    const s = new InMemoryStore();
    expect(await s.mintThrottleOk("9.9.9.9", 0)).toBe(true);
    expect(await s.mintThrottleOk("9.9.9.9", 1000)).toBe(false);
    expect(await s.mintThrottleOk("9.9.9.9", 6 * 60_000)).toBe(true);
  });
});
