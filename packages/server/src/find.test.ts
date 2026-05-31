import { describe, it, expect } from "vitest";
import { readRun, DIRECTIONS, createWordList, type Cell } from "@iws/shared";
import { processFind, type FindDeps } from "./find";
import { InMemoryStore } from "./store-memory";
import { mintClaims, score24h } from "./session";

const start: Cell = { chunkX: 0, chunkY: 0, localX: 1, localY: 1 };
// A word the Grid genuinely spells at `start` going diagonal-down.
const realWord = readRun(start, DIRECTIONS.DD, 5);
const now = 1_700_000_000_000;

function deps(overrides: Partial<FindDeps> = {}): FindDeps {
  return {
    store: new InMemoryStore(),
    wordList: createWordList([realWord]),
    dailyWords: new Set<string>(),
    pickBounty: () => "NEXTBOUNTY",
    ...overrides,
  };
}

const request = { word: realWord, direction: "DD" as const, start };

describe("processFind", () => {
  it("accepts a valid Find, awards points, and tallies it", async () => {
    const d = deps();
    const res = await processFind(d, mintClaims(), request, ["ip:1", "player:p"], now);
    expect(res.accepted).toBe(true);
    expect(res.points).toBeGreaterThan(0);
    expect(res.occurrenceCount).toBe(1);
    expect(res.wordTimesFound).toBe(1);
    expect(res.claims.allTimeScore).toBe(res.points);
    expect(score24h(res.claims.found, now)).toBe(res.points);
  });

  it("rejects a Find the Grid does not spell", async () => {
    const d = deps({ wordList: createWordList(["ZZZZZ"]) });
    const res = await processFind(
      d,
      mintClaims(),
      { word: "ZZZZZ", direction: "DD", start },
      ["ip:1", "player:p"],
      now,
    );
    expect(res.accepted).toBe(false);
    expect(res.reason).toBe("invalid");
    expect(res.points).toBe(0);
  });

  it("rejects a duplicate Find by the same Player within 24h", async () => {
    const d = deps();
    const first = await processFind(d, mintClaims(), request, ["ip:1", "player:p"], now);
    const second = await processFind(d, first.claims, request, ["ip:1", "player:p"], now + 2000);
    expect(second.accepted).toBe(false);
    expect(second.reason).toBe("duplicate");
  });

  it("blocks a Find that exceeds the rate limit", async () => {
    const d = deps();
    await processFind(d, mintClaims(), request, ["ip:1"], now);
    const res = await processFind(d, mintClaims(), request, ["ip:1"], now + 100);
    expect(res.accepted).toBe(false);
    expect(res.reason).toBe("rate_limited");
  });

  it("pays a first-finder bonus to the first Player on an Occurrence", async () => {
    const d = deps();
    const p1 = await processFind(d, mintClaims(), request, ["ip:1", "player:1"], now);
    // A different player, far enough apart to clear the rate window, same Occurrence.
    const p2 = await processFind(d, mintClaims(), request, ["ip:2", "player:2"], now + 2000);
    expect(p1.points).toBeGreaterThan(p2.points); // first finder + zero popularity
    expect(p2.occurrenceCount).toBe(2);
  });

  it("claims and rotates the Bounty when the Word matches", async () => {
    const d = deps();
    await d.store.setBountyIfUnset(realWord);
    const res = await processFind(d, mintClaims(), request, ["ip:1", "player:p"], now);
    expect(res.bountyHit).toBe(true);
    expect(await d.store.getBounty()).toBe("NEXTBOUNTY");
  });
});
