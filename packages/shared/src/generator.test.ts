import { describe, it, expect } from "vitest";
import {
  generateChunk,
  computeStageChunk,
  stageFor,
  localIndex,
  GEN_STAGES,
  STAGE_BLOCK,
  CHUNK_AREA,
  CHUNK_SIZE,
  type GenStage,
} from "./generator";

describe("generateChunk", () => {
  it("returns a 100-character string of A-Z only", () => {
    const chunk = generateChunk(0, 0);
    expect(chunk).toHaveLength(CHUNK_AREA);
    expect(chunk).toMatch(/^[A-Z]{100}$/);
  });

  it("is deterministic: same coordinate yields the same chunk", () => {
    expect(generateChunk(3, -7)).toBe(generateChunk(3, -7));
  });

  it("produces different content for different coordinates", () => {
    // Not a guarantee in theory, but overwhelmingly true for the placeholder.
    expect(generateChunk(0, 0)).not.toBe(generateChunk(1, 0));
    expect(generateChunk(0, 0)).not.toBe(generateChunk(0, 1));
  });

  it("works for large and negative coordinates", () => {
    expect(generateChunk(-1000, 999999)).toMatch(/^[A-Z]{100}$/);
  });

  it("uses the stage selected by stageFor for the coordinate", () => {
    for (const [cx, cy] of [
      [0, 0],
      [2, 0],
      [2, 2],
      [-1, 0],
    ] as const) {
      expect(generateChunk(cx, cy)).toBe(computeStageChunk(cx, cy, stageFor(cx, cy)));
    }
  });
});

describe("stageFor — the Pivot pattern (blocks of 2, all four stages)", () => {
  it("names the four stages in regular → pivot → reverse → pivot-reverse order", () => {
    expect(GEN_STAGES).toEqual(["regular", "pivot", "reverse", "pivot-reverse"]);
    expect(STAGE_BLOCK).toBe(2);
  });

  it("places the origin block in the regular stage", () => {
    expect(stageFor(0, 0)).toBe("regular");
  });

  it("holds one orientation across a 2-chunk block, then flips", () => {
    // cx 0 and 1 share a block; the flip happens at cx 2.
    expect(stageFor(0, 0)).toBe(stageFor(1, 0));
    expect(stageFor(2, 0)).not.toBe(stageFor(1, 0));
    // Same along y.
    expect(stageFor(0, 0)).toBe(stageFor(0, 1));
    expect(stageFor(0, 2)).not.toBe(stageFor(0, 1));
  });

  it("blocks negatives in pairs too: {-2,-1} share a block distinct from {0,1}", () => {
    expect(stageFor(-2, 0)).toBe(stageFor(-1, 0));
    expect(stageFor(-1, 0)).not.toBe(stageFor(0, 0));
  });

  it("cycles through every stage as you walk across blocks", () => {
    const seen = new Set<GenStage>();
    for (let cx = 0; cx < 8; cx += 2) seen.add(stageFor(cx, 0));
    expect(seen).toEqual(new Set(GEN_STAGES));
  });

  it("is balanced: each stage covers a quarter of a large region of blocks", () => {
    const counts: Record<GenStage, number> = {
      regular: 0,
      pivot: 0,
      reverse: 0,
      "pivot-reverse": 0,
    };
    for (let cx = -20; cx < 20; cx += 2) {
      for (let cy = -20; cy < 20; cy += 2) counts[stageFor(cx, cy)]++;
    }
    // 20 blocks per axis = 400 blocks, evenly split four ways.
    for (const stage of GEN_STAGES) expect(counts[stage]).toBe(100);
  });
});

describe("computeStageChunk — orientation transforms of one canonical fill", () => {
  const cx = 5;
  const cy = -3;
  const at = (chunk: string, x: number, y: number) => chunk[localIndex(x, y)]!;

  it("produces a valid chunk for every stage", () => {
    for (const stage of GEN_STAGES) {
      expect(computeStageChunk(cx, cy, stage)).toMatch(/^[A-Z]{100}$/);
    }
  });

  it("pivot is the transpose of regular (same seed, vertical run instead of horizontal)", () => {
    const reg = computeStageChunk(cx, cy, "regular");
    const piv = computeStageChunk(cx, cy, "pivot");
    for (let x = 0; x < CHUNK_SIZE; x++) {
      for (let y = 0; y < CHUNK_SIZE; y++) {
        expect(at(piv, x, y)).toBe(at(reg, y, x));
      }
    }
  });

  it("reverse is the horizontal mirror of regular (bias runs right→left)", () => {
    const reg = computeStageChunk(cx, cy, "regular");
    const rev = computeStageChunk(cx, cy, "reverse");
    for (let x = 0; x < CHUNK_SIZE; x++) {
      for (let y = 0; y < CHUNK_SIZE; y++) {
        expect(at(rev, x, y)).toBe(at(reg, CHUNK_SIZE - 1 - x, y));
      }
    }
  });

  it("pivot-reverse is the vertical mirror of pivot (bias runs bottom→top)", () => {
    const piv = computeStageChunk(cx, cy, "pivot");
    const pr = computeStageChunk(cx, cy, "pivot-reverse");
    for (let x = 0; x < CHUNK_SIZE; x++) {
      for (let y = 0; y < CHUNK_SIZE; y++) {
        expect(at(pr, x, y)).toBe(at(piv, x, CHUNK_SIZE - 1 - y));
      }
    }
  });

  it("the four stages are genuinely different arrangements", () => {
    const chunks = GEN_STAGES.map((s) => computeStageChunk(cx, cy, s));
    expect(new Set(chunks).size).toBe(GEN_STAGES.length);
  });
});
