import { describe, it, expect } from "vitest";
import { scoreFind, popularityDecay, bountyMultiplier, BOUNTY_TUNING } from "./scoring";

describe("popularityDecay", () => {
  it("is 1 for a never-found Word and strictly decreases with popularity", () => {
    expect(popularityDecay(0)).toBe(1);
    expect(popularityDecay(100)).toBeLessThan(popularityDecay(10));
    expect(popularityDecay(10)).toBeLessThan(popularityDecay(0));
  });
});

describe("scoreFind", () => {
  const base = { wordValue: 40, popularity: 0, firstFinder: false, daily: false, bounty: false };

  it("pays the full Word Value (rounded) at zero popularity with no bonuses", () => {
    expect(scoreFind(base)).toBe(40);
  });

  it("pays less as the Word becomes more popular", () => {
    expect(scoreFind({ ...base, popularity: 50 })).toBeLessThan(scoreFind(base));
  });

  it("multiplies in each bonus", () => {
    const plain = scoreFind(base);
    expect(scoreFind({ ...base, firstFinder: true })).toBeGreaterThan(plain);
    expect(scoreFind({ ...base, daily: true })).toBeGreaterThan(plain);
    expect(scoreFind({ ...base, bounty: true })).toBeGreaterThan(scoreFind({ ...base, daily: true }));
  });

  it("pays a Bounty more the longer it has been wanted, up to the cap", () => {
    const fresh = scoreFind({ ...base, bounty: true, bountyHoursWanted: 0 });
    const aged = scoreFind({ ...base, bounty: true, bountyHoursWanted: 5 });
    const ancient = scoreFind({ ...base, bounty: true, bountyHoursWanted: 10_000 });
    expect(aged).toBeGreaterThan(fresh);
    expect(ancient).toBe(Math.round(base.wordValue * BOUNTY_TUNING.max));
  });

  it("is an integer (points are frozen at find time)", () => {
    expect(Number.isInteger(scoreFind({ ...base, popularity: 7, firstFinder: true }))).toBe(true);
  });
});

describe("bountyMultiplier", () => {
  it("starts at base, rises per hour, and caps at max", () => {
    expect(bountyMultiplier(0)).toBe(BOUNTY_TUNING.base);
    expect(bountyMultiplier(1)).toBe(BOUNTY_TUNING.base + BOUNTY_TUNING.perHour);
    expect(bountyMultiplier(1e9)).toBe(BOUNTY_TUNING.max);
    expect(bountyMultiplier(-5)).toBe(BOUNTY_TUNING.base);
  });
});
