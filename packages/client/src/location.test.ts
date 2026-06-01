import { describe, it, expect } from "vitest";
import { parsePos, formatPos, randomSpot, RANDOM_RANGE } from "./location";

describe("parsePos", () => {
  it("reads a signed x,y fragment with or without the leading #", () => {
    expect(parsePos("#12,-7")).toEqual({ x: 12, y: -7 });
    expect(parsePos("12,-7")).toEqual({ x: 12, y: -7 });
    expect(parsePos("#-100, 0")).toEqual({ x: -100, y: 0 });
  });

  it("rejects anything that isn't a coordinate pair", () => {
    expect(parsePos("")).toBeNull();
    expect(parsePos("#")).toBeNull();
    expect(parsePos("#12")).toBeNull();
    expect(parsePos("#1.5,2")).toBeNull();
    expect(parsePos("#a,b")).toBeNull();
  });

  it("round-trips through formatPos", () => {
    const p = { x: -3, y: 9001 };
    expect(parsePos(`#${formatPos(p)}`)).toEqual(p);
  });
});

describe("randomSpot", () => {
  it("maps rand to the full ±RANDOM_RANGE band", () => {
    expect(randomSpot(() => 0)).toEqual({ x: -RANDOM_RANGE, y: -RANDOM_RANGE });
    expect(randomSpot(() => 0.5)).toEqual({ x: 0, y: 0 });
    expect(randomSpot(() => 0.999999)).toEqual({ x: RANDOM_RANGE, y: RANDOM_RANGE });
  });

  it("returns integers within range for real randomness", () => {
    for (let i = 0; i < 50; i++) {
      const { x, y } = randomSpot();
      expect(Number.isInteger(x)).toBe(true);
      expect(Number.isInteger(y)).toBe(true);
      expect(Math.abs(x)).toBeLessThanOrEqual(RANDOM_RANGE);
      expect(Math.abs(y)).toBeLessThanOrEqual(RANDOM_RANGE);
    }
  });
});
