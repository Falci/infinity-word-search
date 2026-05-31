/**
 * The one eternal Grid seed (ADR-0008). A single fixed constant baked into the
 * shared module: there is exactly one Grid, identical for every Player, for all
 * time. Never parameterize the Generator by seed — rotating it would destroy
 * Occurrence Counts and the all-time Leaderboards.
 */
export const GRID_SEED = "infinite-word-search-v1";
