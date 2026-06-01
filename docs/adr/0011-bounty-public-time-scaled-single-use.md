# The Bounty Word is public, time-scaled, and single-use

The **Bounty Word** changes from a *secret* one-shot target into a **public "most
wanted" Word** whose reward **grows the longer it goes unclaimed** and whose word is
**never reused** once found. This reverses the secrecy recorded in CONTEXT and the flat
`bounty: 10×` multiplier in `scoring.ts`, and moves Bounty-Word *selection* out of the
HTTP layer and into the Store. The secondary list it draws from is a curated ~2048-word
list, intersected with the Word List so every Bounty is findable.

## Why change it

A secret bounty a Player only learns about *after* hitting it gives nobody anything to
chase — it is a pleasant surprise, not a goal. Making it **public** turns it into a
shared, visible objective: one Word the whole player base is hunting at once. Pricing the
reward by **how long the Word has been wanted** gives the target natural drama — an
untouched bounty becomes more valuable every hour until someone finally lands it — and
rewards the patience/skill of finding a rarer Word that has resisted the crowd. Making it
**single-use** ("never pick a Word found before") guarantees the chase is always for a
genuinely fresh Word and that a just-claimed bounty can't immediately re-appear.

## How it is modelled

- **Eligibility pool in the Store.** The Store holds `bounty:eligible`, a set seeded
  from the secondary list with already-found Words excluded. `recordWordFind` removes a
  Word from it on the first Find anywhere, so a found Word is permanently ineligible.
  Selection therefore lives in the Store (which knows what's been found), not in `app.ts`.
- **Atomic claim + rotate.** `claimBountyIfMatch(word, nextSince)` is the single source of
  truth: if the current Bounty equals `word`, it pops a random still-eligible Word as the
  next Bounty (or clears the Bounty if the pool is empty) and returns the *previous*
  word's wanted-since stamp. In Redis this is one Lua `EVAL` over `bounty:current`,
  `bounty:since`, and `bounty:eligible`, preserving the race-free "exactly one claimer"
  guarantee from ADR-0006 (it relies on Redis effects-replication, default since 5.0, for
  the `SRANDMEMBER` write).
- **Time-scaled scoring.** `scoreFind` replaces the flat bounty multiplier with
  `bountyMultiplier(hoursWanted) = min(max, base + perHour · hoursWanted)`
  (`BOUNTY_TUNING` defaults `{base 10, perHour 2, max 100}`; a freshly-set Bounty pays
  exactly the old 10×). The Find flow computes `hoursWanted` from the returned stamp.
- **Public surface.** A new `GET /bounty` returns `{ word, since }`. The client recomputes
  the live value from `since` via `bountyEstimate`, so the wanted poster's points climb on
  screen between polls without the server pushing updates.

## Consequences

- **The Bounty is no longer secret.** The current Word ships to every client. This is the
  point — knowing the target is what makes it a goal.
- **The pool drains.** Because *any* found Word leaves eligibility and the secondary list
  is common English, the eligible pool shrinks over time; when it empties there is simply
  no active Bounty (`word: null`). Acceptable, and the natural end state of "single-use".
- **Selection moved layers.** `app.ts` no longer picks the next bounty word; it only seeds
  on boot (`seedBounty`) and exposes `/bounty`. Picking is a Store concern now.
- **Daily Words ride the same secondary list**, unchanged in mechanism.
