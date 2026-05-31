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
});

describe("InMemoryStore — player leaderboards", () => {
  it("ranks players by all-time score using the latest reported value", async () => {
    const s = new InMemoryStore();
    await s.recordPlayerScore("p1", 50, 50, 0);
    await s.recordPlayerScore("p2", 80, 80, 0);
    await s.recordPlayerScore("p1", 120, 70, 0); // p1 climbs
    const top = await s.topPlayers("all", 10, 0);
    expect(top.map((e) => e.name)).toEqual(["p1", "p2"]);
    expect(top[0]!.score).toBe(120);
  });

  it("drops players idle beyond 24h from the 24h board", async () => {
    const s = new InMemoryStore();
    await s.recordPlayerScore("idle", 90, 90, 0);
    await s.recordPlayerScore("active", 40, 40, 30);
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
  it("seeds once and exposes the current bounty", async () => {
    const s = new InMemoryStore();
    await s.setBountyIfUnset("FALCON");
    await s.setBountyIfUnset("RAVEN"); // ignored
    expect(await s.getBounty()).toBe("FALCON");
  });

  it("claims atomically and rotates, and rejects a non-matching word", async () => {
    const s = new InMemoryStore();
    await s.setBountyIfUnset("FALCON");
    expect(await s.claimBountyIfMatch("RAVEN", "NEXT")).toBe(false);
    expect(await s.claimBountyIfMatch("FALCON", "NEXT")).toBe(true);
    expect(await s.getBounty()).toBe("NEXT");
    expect(await s.claimBountyIfMatch("FALCON", "OTHER")).toBe(false); // already rotated
  });

  it("throttles session mints per IP", async () => {
    const s = new InMemoryStore();
    expect(await s.mintThrottleOk("9.9.9.9", 0)).toBe(true);
    expect(await s.mintThrottleOk("9.9.9.9", 1000)).toBe(false);
    expect(await s.mintThrottleOk("9.9.9.9", 6 * 60_000)).toBe(true);
  });
});
