import { DIRECTIONS, type Direction } from "./direction";
import { readRun } from "./grid";
import { cellKey, type Cell } from "./address";
import type { WordList } from "./wordlist";

/** A Find must span at least this many Cells (CONTEXT). */
export const MIN_FIND_LENGTH = 3;

/** What the client submits: a Word, the Direction it runs, and its canonical start Cell. */
export interface FindClaim {
  readonly word: string;
  readonly direction: Direction;
  readonly start: Cell;
}

export interface ValidationResult {
  readonly valid: boolean;
  /** The Grid actually spells the Word at start in direction. */
  readonly geometric: boolean;
  /** The Word is in the Word List. */
  readonly lexical: boolean;
}

const WELL_FORMED = /^[A-Z]+$/;

/**
 * Validate a Find two ways (CONTEXT / ADR-0002): geometric (re-derive the Cells and
 * confirm they spell the Word in that Direction) and lexical (the Word ∈ Word List).
 * Off-axis runs never reach here — a claim is always exactly one Direction line.
 */
export function validateFind(claim: FindClaim, wordList: WordList): ValidationResult {
  const word = claim.word.toUpperCase();

  if (word.length < MIN_FIND_LENGTH || !WELL_FORMED.test(word)) {
    return { valid: false, geometric: false, lexical: false };
  }

  const geometric = readRun(claim.start, DIRECTIONS[claim.direction], word.length) === word;
  const lexical = wordList.has(word);

  return { valid: geometric && lexical, geometric, lexical };
}

/**
 * The Occurrence key: a (Word, start Cell, Direction) identity. This is the unit of
 * the per-location tally ("Nth player to find TREE here").
 */
export function occurrenceKey(claim: FindClaim): string {
  return `${claim.word.toUpperCase()}|${claim.direction}|${cellKey(claim.start)}`;
}
