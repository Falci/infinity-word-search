# Infinity Word Search

An infinite, procedurally-generated word-search game. Players scan a deterministic
letter grid for real words and submit their finds; the server re-derives the same
grid to validate each find and tallies how many players have found it.

## Language

**Grid**:
The boundless field of letters the game is played on — conceptually infinite,
materialized on demand. There is exactly one Grid, identical for every Player and
fixed for all time (a static Generator seed); words can span Chunk boundaries.
_Avoid_: board, map

**Chunk**:
A 10×10 block of cells; the unit in which the Grid is generated. Identified by a
Chunk Coordinate and produced by the Generator as a 100-char string (indexed
`localY*10 + localX`).
_Avoid_: tile, block, page, region

**Chunk Coordinate**:
A signed integer pair `(chunkX, chunkY)` naming a Chunk. The Generator's key.
Extends infinitely in every direction, including negatives.

**Cell**:
A single Grid position, addressed canonically by the explicit 4-tuple
`(chunkX, chunkY, localX, localY)`.
_Avoid_: square, tile

**Local Offset**:
`(localX, localY)`, each `0–9`, a Cell's position within its Chunk; localX runs
left→right, localY runs top→bottom.

**Generator**:
The deterministic procedural function that produces the Grid's letters from a
position. Weighted toward English (Markov chain) so real words emerge naturally.
Each Chunk generates in one of four Stages (the Pivot pattern) so the bias points a
different way in different regions. Client and server run the identical Generator.
_Avoid_: seeder, noise function

**Stage** (the Pivot pattern):
The orientation a Chunk's Generator bias runs in — one of four: `regular` (→),
`pivot` (↓), `reverse` (←), `pivot-reverse` (↑). Because the bias is directional, a
single orientation would make only horizontal-forward Words dense; rotating and
mirroring it per region spreads dense Words across every reading axis (ADR-0010). A
Stage holds across a block of two Chunks before flipping, so a run can span ~20 Cells
— long enough for 10+ letter Words. The Stage is a pure function of the Chunk
Coordinate.
_Avoid_: rotation, mode, phase, flip

**Word List**:
The static, finite dictionary a string must appear in to count as a valid Word.
Held by both client and server.
_Avoid_: dictionary, vocabulary

**Word**:
A string that appears in the Word List.

**Find**:
A player's validated claim that a Word occupies specific Grid cells in a specific
Direction — an event. The thing the client submits and the server records. Must
span at least 3 Cells and lie exactly on one Direction line (off-axis runs are
rejected, not snapped).
_Avoid_: match, hit, guess, discovery

**Occurrence**:
A specific located word-slot — a (Word, start cell, Direction) — that has been
found at least once. The unit of the per-location tally.
_Avoid_: placement, instance, slot

**Direction**:
The orientation a Find runs in. Eight: each of the four axes — horizontal, vertical,
diagonal-down (↘), diagonal-up (↗) — is readable both ways, so a Word counts whether it
runs forward (→ ↓ ↘ ↗) or reversed (← ↑ ↖ ↙). The canonical start cell is the Cell
holding the Word's first letter, so the cells re-derive the Word reading in that
Direction. Reversed readings count: they roughly double how often a real Word turns up
in the procedural noise (ADR-0009). A palindrome reads the same both ways and so is a
single Occurrence, not two.

**Occurrence Count**:
How many distinct players have found a given Occurrence. ("7th to find TREE here.")

**Word Popularity**:
How many times a given Word string has been found across the whole Grid, ignoring
location. Tracked two ways: an all-time counter (cumulative finds, deduped per Player —
a Player adds at most one find per Word within their active ~24h window, since a Player
scores each Word only once; ADR-0014) and a trailing-24h count (hourly buckets) used for
the rolling Leaderboard.

**Score**:
A Player's personal points from their Finds. Each Find earns its Word Value, decayed
by the Word's current Popularity (the more a Word has been found, the less it pays),
times bonuses (first finder of an Occurrence, a Daily Word, a diagonal Find — harder
to spot, so it pays more — and the Bounty Word, whose bonus grows with how long it has
been wanted); the amount is frozen at find time. A
Player scores each **Word** at most once — re-finding a Word already found, at any
location, earns nothing and moves no counter (ADR-0014). The
server keeps each active Player's Score in two forms — an all-time total (monotonic)
and a trailing-24h total — both held server-side and keyed by the Player's id; they
fade out after the Player goes inactive. The JWT carries only the Player's id, not
their Score.

**Leaderboard**:
Four ranked views: by Word (Word Popularity) and by Player (Score), each over all-time
and a trailing 24h window. Word views come from the server's aggregate counters;
Player views from bounded top-N structures the server updates from each Player's
server-side Score on each Find. All-time Player ranking rests on disposable per-browser identities, so
it is inherently soft; the 24h Player view is approximate — it ranks each Player's
Score as of their last Find and drops Players idle over 24h.
_Avoid_: ranking, high scores

**Validation**:
Confirming a Find is both *geometric* (those cells really spell the Word in that
Direction) and *lexical* (the Word is in the Word List).

**Player**:
A participant identified by an anonymous id carried in a JWT — no account or login.
The JWT in browser storage *is* the identity: ephemeral, no recovery; clearing
storage yields a new Player. The unit of dedup, of the "distinct players" in
Occurrence Count, and of rate limiting (alongside IP).
_Avoid_: user, account, login

**Featured Word List** (the secondary list):
The pool from which the Daily Words and the Bounty Word are drawn — a curated, clean,
non-vulgar list of ~2048 words, intersected with the Word List at boot so every drawn
Word is findable. Lives server-side only and is never shipped to the client, so the
day's Daily Words can't be looked up ahead of time.
_Avoid_: secret list, daily list

**Daily Words**:
A set of ~10 Words the server selects deterministically from the Featured Word List
each day and reveals to clients. Finding any of them carries a daily bonus. (A single
daily word was too rare to bump into; the set keeps the goal reachable.)
_Avoid_: word of the day (it is a set, not one word), daily word, target word

**Bounty Word** (the "most wanted" Word):
A single, global, **public** Word drawn from the Featured Word List and announced to
clients — shown as a wanted poster with its current, climbing value. The first Player
whose Find lands on it claims the reward, which atomically rotates the Bounty to a fresh
Word. One shared target at a time across all Players. Two rules shape it (ADR-0011):
its reward grows with how long it has gone unclaimed (the longer **wanted**, the larger
the payout), and it is **single-use** — a Word that has ever been found anywhere on the
Grid is never chosen, so a claimed Bounty can never recur. When the eligibility pool is
exhausted there is simply no active Bounty.
_Avoid_: featured word (overloaded with Featured Word List); secret/bounty hunt

**Word Value**:
The intrinsic points a Word is worth before popularity decay and bonuses — its total
surprisal under the Generator's Markov model (`−Σ log₂ P(letter | context)`). Grows
with both length and letter-sequence improbability. Static per Word; computed from
the shared module, so client (preview) and server (authoritative) agree.
_Avoid_: rarity score, difficulty

## Relationships

- The **Grid** is composed of **Chunks**; each **Chunk** holds 100 **Cells**
- A **Cell** is addressed by its **Chunk Coordinate** plus its **Local Offset**
- The **Generator** produces every **Chunk** deterministically from its
  **Chunk Coordinate**
- A **Find** references a **Word**, a run of **Grid** cells, and a **Direction**
- A **Find** lands on exactly one **Occurrence** (its Word + start cell + Direction)
- **Occurrence Count** aggregates **Finds** by **Occurrence**; **Word Popularity**
  aggregates **Finds** by **Word**
- A **Player** scores each **Word** at most once within their active window — finding
  the same Word again, at any location, does not count and moves no counter (ADR-0014,
  amending the earlier per-Occurrence scoring guard of ADR-0012). **Occurrence Count**
  remains the distinct Players who scored a given Occurrence — a Player is counted at the
  first Occurrence where they found the Word; later same-Word Finds are rejected
- A **Word** must appear in the **Word List**
- The **Featured Word List** is the secondary list intersected with the **Word List**;
  both the **Daily Words** and the **Bounty Word** are drawn from it, so they are always
  findable and lexically valid
- A **Word** found anywhere on the Grid is permanently removed from **Bounty Word**
  eligibility — the Bounty is single-use and never recurs

## Example dialogue

> **Dev:** "When the player submits a **Find**, does the server look up where the
> word was placed?"
> **Domain expert:** "There is no placement — the **Generator** just makes
> English-like letters. The server re-runs the **Generator** over those cells and
> checks they spell the **Word**, then checks the **Word** is in the **Word List**."

## Flagged ambiguities

- "word" was used to mean both the string and the act of finding it — split into
  **Word** (the string) and **Find** (the located claim).
- "word of the day" implied one word but is a set of ~10 — renamed **Daily Words**.
- "featured word" was overloaded — split into the **Featured Word List** (the curated
  server-only list) and the **Bounty Word** (the single rotating global target).
- "game session" (used in a feature request for per-Word uniqueness) implied a resettable
  Game, but no such concept exists — resolved to the **Player** (the JWT bearer-id
  lifetime). Uniqueness is per Player, reset only by clearing browser storage (a new
  Player); the server backstop is sticky-24h, not permanent (ADR-0014).
