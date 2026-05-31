import { describe, it, expect } from "vitest";
import { dateKey, dailyWords, DAILY_COUNT } from "./daily";

const featured = [
  "RIVER", "STONE", "FOREST", "GARDEN", "ANCHOR", "BRIDGE", "CASTLE",
  "DRAGON", "EMBER", "FROST", "GLACIER", "HARBOR", "ISLAND", "JUNGLE",
  "KETTLE", "LANTERN", "MEADOW", "NEBULA", "ORCHARD", "PRISM",
];

const day = new Date("2026-05-31T12:00:00Z");

describe("dateKey", () => {
  it("formats a UTC date as YYYY-MM-DD", () => {
    expect(dateKey(day)).toBe("2026-05-31");
  });
});

describe("dailyWords", () => {
  it("returns DAILY_COUNT distinct words drawn from the featured list", () => {
    const words = dailyWords(day, featured);
    expect(words).toHaveLength(DAILY_COUNT);
    expect(new Set(words).size).toBe(DAILY_COUNT);
    for (const w of words) expect(featured).toContain(w);
  });

  it("is deterministic for the same date", () => {
    expect(dailyWords(day, featured)).toEqual(dailyWords(day, featured));
  });

  it("differs across days", () => {
    const other = new Date("2026-06-01T12:00:00Z");
    expect(dailyWords(day, featured)).not.toEqual(dailyWords(other, featured));
  });
});
