import { describe, it, expect } from "vitest";
import { validateFind, MIN_FIND_LENGTH } from "./validate";
import { readRun } from "./grid";
import { DIRECTIONS } from "./direction";
import { createWordList } from "./wordlist";
import type { Cell } from "./address";

const at = (chunkX: number, chunkY: number, localX: number, localY: number): Cell => ({
  chunkX,
  chunkY,
  localX,
  localY,
});

describe("validateFind", () => {
  it("accepts a run that the Grid really spells and that is in the Word List", () => {
    const start = at(0, 0, 1, 1);
    const word = readRun(start, DIRECTIONS.DD, 5); // whatever the Grid spells here
    const list = createWordList([word]);

    const result = validateFind({ word, direction: "DD", start }, list);
    expect(result).toEqual({ valid: true, geometric: true, lexical: true });
  });

  it("rejects a word the Grid does not spell at that location (geometry fails)", () => {
    const start = at(0, 0, 1, 1);
    const real = readRun(start, DIRECTIONS.H, 4);
    const wrong = real.split("").reverse().join("") + "X"; // almost certainly not the run
    const list = createWordList([wrong]);

    const result = validateFind({ word: wrong, direction: "H", start }, list);
    expect(result.geometric).toBe(false);
    expect(result.valid).toBe(false);
  });

  it("rejects a geometrically-correct run that is not in the Word List (lexical fails)", () => {
    const start = at(2, 2, 0, 0);
    const word = readRun(start, DIRECTIONS.H, 4);
    const empty = createWordList([]);

    const result = validateFind({ word, direction: "H", start }, empty);
    expect(result.geometric).toBe(true);
    expect(result.lexical).toBe(false);
    expect(result.valid).toBe(false);
  });

  it("rejects Finds shorter than the minimum length", () => {
    const start = at(0, 0, 0, 0);
    const word = readRun(start, DIRECTIONS.H, MIN_FIND_LENGTH - 1);
    const list = createWordList([word]);
    expect(validateFind({ word, direction: "H", start }, list).valid).toBe(false);
  });

  it("rejects words containing non-A-Z characters", () => {
    const list = createWordList(["CA7"]);
    expect(validateFind({ word: "CA7", direction: "H", start: at(0, 0, 0, 0) }, list).valid).toBe(
      false,
    );
  });
});
