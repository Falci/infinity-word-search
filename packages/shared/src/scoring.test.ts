import { describe, it, expect } from "vitest";
import {
  scoreFind,
  popularityDecay,
  bountyMultiplier,
  BONUS_MULTIPLIERS,
  BOUNTY_TUNING,
} from "./scoring";

describe("popularityDecay", () => {
  it("is 1 for a never-found Word and strictly decreases with popularity", () => {
    expect(popularityDecay(0)).toBe(1);
    expect(popularityDecay(100)).toBeLessThan(popularityDecay(10));
    expect(popularityDecay(10)).toBeLessThan(popularityDecay(0));
  });
});

describe("scoreFind", () => {
  const base = {
    wordValue: 40,
    popularity: 0,
    firstFinder: false,
    daily: false,
    bounty: false,
    diagonal: false,
  };

  it("pays the full Word Value (rounded) at zero popularity with no bonuses", () => {
    expect(scoreFind(base).total).toBe(40);
  });

  it("pays less as the Word becomes more popular", () => {
    expect(scoreFind({ ...base, popularity: 50 }).total).toBeLessThan(scoreFind(base).total);
  });

  it("multiplies in each bonus", () => {
    const plain = scoreFind(base).total;
    expect(scoreFind({ ...base, firstFinder: true }).total).toBeGreaterThan(plain);
    expect(scoreFind({ ...base, daily: true }).total).toBeGreaterThan(plain);
    expect(scoreFind({ ...base, bounty: true }).total).toBeGreaterThan(
      scoreFind({ ...base, daily: true }).total,
    );
  });

  it("pays a Bounty more the longer it has been wanted, up to the cap", () => {
    const fresh = scoreFind({ ...base, bounty: true, bountyHoursWanted: 0 }).total;
    const aged = scoreFind({ ...base, bounty: true, bountyHoursWanted: 5 }).total;
    const ancient = scoreFind({ ...base, bounty: true, bountyHoursWanted: 10_000 }).total;
    expect(aged).toBeGreaterThan(fresh);
    expect(ancient).toBe(Math.round(base.wordValue * BOUNTY_TUNING.max));
  });

  it("is an integer (points are frozen at find time)", () => {
    expect(Number.isInteger(scoreFind({ ...base, popularity: 7, firstFinder: true }).total)).toBe(true);
  });

  it("returns the full factor stack, with 1 for each absent bonus", () => {
    const b = scoreFind(base);
    expect(b).toEqual({
      base: 40,
      popularityDecay: 1,
      firstFinderMult: 1,
      dailyMult: 1,
      diagonalMult: 1,
      bountyMult: 1,
      total: 40,
    });
  });

  it("pays a diagonal bonus for Finds on a diagonal axis", () => {
    const straight = scoreFind(base);
    const diagonal = scoreFind({ ...base, diagonal: true });
    expect(diagonal.diagonalMult).toBe(BONUS_MULTIPLIERS.diagonal);
    expect(diagonal.total).toBeGreaterThan(straight.total);
  });

  it("reports the multipliers it applied so the receipt can itemize them", () => {
    const b = scoreFind({ ...base, firstFinder: true, daily: true });
    expect(b.firstFinderMult).toBe(BONUS_MULTIPLIERS.firstFinder);
    expect(b.dailyMult).toBe(BONUS_MULTIPLIERS.daily);
    expect(b.bountyMult).toBe(1);
    // total is the product of base × every factor, rounded — one source of truth.
    expect(b.total).toBe(
      Math.round(b.base * b.popularityDecay * b.firstFinderMult * b.dailyMult * b.bountyMult),
    );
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
