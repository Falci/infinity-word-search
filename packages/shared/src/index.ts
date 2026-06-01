// @iws/shared — the determinism core imported by BOTH client and server, so the
// Generator, Word List, Find geometry, and Word-Value scoring agree by construction
// (ADR-0005). The real Generator + Markov tables + Word List are supplied later by
// the project owner and drop in behind these same contracts.

export { GRID_SEED } from "./seed";
export { hash32, unitFloat, makeRng } from "./hash";
export {
  type MarkovModel,
  gridModel,
  weightProb,
  ALPHABET,
  LETTERS,
  WEIGHTS,
  TOTAL_WEIGHT,
  NEXT_LETTER_HINTS,
  HINT_FOLLOW,
} from "./markov";
export {
  generateChunk,
  computeStageChunk,
  stageFor,
  type GenStage,
  GEN_STAGES,
  STAGE_BLOCK,
  localIndex,
  CHUNK_SIZE,
  CHUNK_AREA,
} from "./generator";
export {
  type Cell,
  normalizeCell,
  stepCell,
  advanceCell,
  cellKey,
  cellsEqual,
} from "./address";
export {
  type Direction,
  type Step,
  DIRECTIONS,
  ALL_DIRECTIONS,
  isDirection,
  isDiagonal,
} from "./direction";
export { readCell, readRun } from "./grid";
export { globalX, globalY, cellAt, lineBetween, type Line } from "./geometry";
export { surprisal, wordValue } from "./wordvalue";
export {
  type WordList,
  createWordList,
  placeholderWordList,
  PLACEHOLDER_WORDS,
  MIN_WORD_LENGTH,
} from "./wordlist";
export {
  type FindClaim,
  type ValidationResult,
  validateFind,
  occurrenceKey,
  MIN_FIND_LENGTH,
} from "./validate";
export {
  type ScoreInput,
  type ScoreBreakdown,
  scoreFind,
  popularityDecay,
  BONUS_MULTIPLIERS,
  BOUNTY_TUNING,
  bountyMultiplier,
  bountyEstimate,
} from "./scoring";
export type {
  FindRequest,
  FindResponse,
  SessionResponse,
  DailyResponse,
  BountyResponse,
  LeaderboardSubject,
  LeaderboardWindow,
  LeaderboardEntry,
  LeaderboardResponse,
} from "./protocol";
