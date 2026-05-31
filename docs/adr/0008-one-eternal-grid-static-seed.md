# One eternal Grid — the seed is static, forever

The Generator's seed is a single fixed constant baked into the shared module. There
is exactly one Grid, the same for every Player, for all time. The signature stays
`generateChunk(chunkX, chunkY)` with no seed parameter.

This is the load-bearing premise of the design. An Occurrence is
`(Word + cell + Direction)`, and "Nth player to find it here", all-time Occurrence
Counts, and the all-time leaderboards only mean anything if a cell's letter never
changes. Rotating the seed destroys that:

- **per user** — no shared grid, so "how many players found this Occurrence" is
  undefined; it guts the core social hook.
- **per session** — nothing accumulates; tallies reset constantly.
- **daily** — Occurrences evaporate at midnight, so all-time tallies die and it
  fights the 24h *rolling* windows we chose over daily resets.

Rotation also buys **no security**: the client holds the seed (it must, to render),
so a bot reseeds and re-solves instantly regardless. The only thing rotation offers
is freshness — and freshness already comes from Daily Words, the rotating Bounty, and
popularity decay, all layered on a static world. The Grid is fixed; the game on top
of it changes.
