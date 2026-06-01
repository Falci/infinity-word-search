import { describe, it, expect } from "vitest";
import {
  readRun,
  DIRECTIONS,
  occurrenceKey,
  cellAt,
  createWordList,
  type Cell,
  type Direction,
} from "@iws/shared";
import { processFind, type FindDeps } from "./find";
import { InMemoryStore } from "./store-memory";

const start: Cell = { chunkX: 0, chunkY: 0, localX: 1, localY: 1 };
// A word the Grid genuinely spells at `start` going diagonal-down.
const realWord = readRun(start, DIRECTIONS.DD, 5);
const now = 1_700_000_000_000;

function deps(overrides: Partial<FindDeps> = {}): FindDeps {
  return {
    store: new InMemoryStore(),
    wordList: createWordList([realWord]),
    dailyWords: new Set<string>(),
    ...overrides,
  };
}

const request = { word: realWord, direction: "DD" as const, start };

describe("processFind", () => {
  it("accepts a valid Find, awards points, and returns server-side totals", async () => {
    const d = deps();
    const res = await processFind(d, "p1", request, ["ip:1", "player:p1"], now);
    expect(res.accepted).toBe(true);
    expect(res.points).toBeGreaterThan(0);
    expect(res.occurrenceCount).toBe(1);
    expect(res.wordTimesFound).toBe(1);
    expect(res.allTimeScore).toBe(res.points);
    expect(res.score24h).toBe(res.points);
  });

  it("rejects a Find the Grid does not spell", async () => {
    const d = deps({ wordList: createWordList(["ZZZZZ"]) });
    const res = await processFind(
      d,
      "p1",
      { word: "ZZZZZ", direction: "DD", start },
      ["ip:1", "player:p1"],
      now,
    );
    expect(res.accepted).toBe(false);
    expect(res.reason).toBe("invalid");
    expect(res.points).toBe(0);
  });

  it("rejects a duplicate Find by the same Player within 24h (server-side dedup)", async () => {
    const d = deps();
    await processFind(d, "p1", request, ["ip:1", "player:p1"], now);
    const second = await processFind(d, "p1", request, ["ip:1", "player:p1"], now + 2000);
    expect(second.accepted).toBe(false);
    expect(second.reason).toBe("duplicate");
  });

  it("rejects re-finding the same Word at a DIFFERENT location (per-Word, ADR-0014)", async () => {
    // Find a Word the Grid spells at two distinct Occurrences so the second is a genuine
    // re-find elsewhere, not a replay of the same located claim.
    const repeat = findRepeatedWord();
    expect(repeat).not.toBeNull();
    const { word, a, b } = repeat!;

    const d = deps({ wordList: createWordList([word]) });
    const first = await processFind(d, "p1", { word, ...a }, ["ip:1", "player:p1"], now);
    expect(first.accepted).toBe(true);

    // Same Player, same Word, a DIFFERENT Occurrence → rejected, no counter moves.
    const second = await processFind(d, "p1", { word, ...b }, ["ip:1", "player:p1"], now + 2000);
    expect(second.accepted).toBe(false);
    expect(second.reason).toBe("duplicate");

    // The repeat never reached Word Popularity: a fresh Player finding it reads count 2,
    // not 3 — proof the rejected re-find did not inflate the all-time tally.
    const other = await processFind(d, "p2", { word, ...a }, ["ip:2", "player:p2"], now + 4000);
    expect(other.wordTimesFound).toBe(2);
  });

  it("is replay-proof: re-submitting an old Find never re-scores or re-tallies", async () => {
    const d = deps();
    const first = await processFind(d, "p1", request, ["ip:1", "player:p1"], now);
    expect(first.occurrenceCount).toBe(1);
    // Replay the exact same Find later — there is no client token to roll back, so the
    // server-side dedup set rejects it before any counter moves (ADR-0012).
    const replay = await processFind(d, "p1", request, ["ip:1", "player:p1"], now + 5000);
    expect(replay.accepted).toBe(false);
    expect(replay.reason).toBe("duplicate");
    // A genuinely different Player on the same spot is only the 2nd finder — would read 3
    // if the replay had leaked into the tally.
    const p2 = await processFind(d, "p2", request, ["ip:2", "player:p2"], now + 10_000);
    expect(p2.occurrenceCount).toBe(2);
  });

  it("blocks a Find that exceeds the rate limit", async () => {
    const d = deps();
    await processFind(d, "p1", request, ["ip:1"], now);
    const res = await processFind(d, "p2", request, ["ip:1"], now + 100);
    expect(res.accepted).toBe(false);
    expect(res.reason).toBe("rate_limited");
  });

  it("pays a first-finder bonus to the first Player on an Occurrence", async () => {
    const d = deps();
    const p1 = await processFind(d, "p1", request, ["ip:1", "player:1"], now);
    // A different player, far enough apart to clear the rate window, same Occurrence.
    const p2 = await processFind(d, "p2", request, ["ip:2", "player:2"], now + 2000);
    expect(p1.points).toBeGreaterThan(p2.points); // first finder + zero popularity
    expect(p2.occurrenceCount).toBe(2);
  });

  it("claims the Bounty when the Word matches and rotates it away", async () => {
    const d = deps();
    await d.store.seedBounty([realWord], now); // realWord is the only eligible word
    const res = await processFind(d, "p1", request, ["ip:1", "player:p1"], now);
    expect(res.bountyHit).toBe(true);
    // Only realWord was eligible and it was just claimed → the pool is now empty.
    expect(await d.store.getBounty()).toBeNull();
  });

  it("pays a Bounty more the longer it had been wanted", async () => {
    const HOUR = 3_600_000;
    const fresh = deps();
    await fresh.store.seedBounty([realWord], now); // wanted as of `now`
    const soon = await processFind(fresh, "p1", request, ["ip:1", "player:a"], now);

    const aged = deps();
    await aged.store.seedBounty([realWord], now - 8 * HOUR); // wanted 8h earlier
    const later = await processFind(aged, "p2", request, ["ip:2", "player:b"], now);

    expect(soon.bountyHit && later.bountyHit).toBe(true);
    expect(later.points).toBeGreaterThan(soon.points);
  });
});

interface Occ {
  readonly start: Cell;
  readonly direction: Direction;
}

/**
 * Scan the Grid near the origin for a Word string the Generator spells at two distinct
 * Occurrences (different start cell and/or Direction). Deterministic — the Generator is a
 * pure function of position — so the test that uses it is stable.
 */
function findRepeatedWord(): { word: string; a: Occ; b: Occ } | null {
  const directions = Object.keys(DIRECTIONS) as Direction[];
  const seen = new Map<string, Occ>();
  for (let gx = 0; gx < 30; gx++) {
    for (let gy = 0; gy < 30; gy++) {
      const start = cellAt(gx, gy);
      for (const direction of directions) {
        for (let len = 3; len <= 5; len++) {
          const word = readRun(start, DIRECTIONS[direction], len);
          if (!/^[A-Z]+$/.test(word)) continue;
          const here: Occ = { start, direction };
          const prev = seen.get(word);
          if (prev && occurrenceKey({ word, ...prev }) !== occurrenceKey({ word, ...here })) {
            return { word, a: prev, b: here };
          }
          if (!prev) seen.set(word, here);
        }
      }
    }
  }
  return null;
}
