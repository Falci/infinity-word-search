# Reverse readings count — eight Directions, not four

A Find may now run in any of **eight** Directions: each of the four axes (horizontal,
vertical, diagonal-down ↘, diagonal-up ↗) is readable both ways. This reverses the
earlier decision — recorded in CONTEXT and `direction.ts` — that only the four forward
readings counted because "the Generator is directional, so words emerge forward."

## Why reverse

The forward-only rule rested on a wrong intuition. The Generator's directionality
biases which *letter sequences* are likely, but a real Word is just as able to fall out
of the noise read backwards as forwards — the Markov chain has no idea which end a
player will start dragging from. Forbidding reverse readings therefore threw away half
the Words the Grid already contains. Counting both readings **roughly doubles how often
a real Word turns up in the noise**, which is the density the whole game lives or dies
on: more to find per screen, without touching the seed, the Word List, or scoring.

## How it is modelled

We keep `Direction` as the single key dimension and add four reverse steps
(`HR`, `VR`, `DDR`, `DUR`) with negated `(dx, dy)`. The canonical start Cell is
redefined from "left-most (top-most for vertical)" to **the Cell holding the Word's
first letter**. That keeps the core invariant intact: `readRun(start, step, len)` still
spells the Word exactly, so `validateFind` and the geometric check are unchanged — they
just see four more steps. `lineBetween` stops canonicalising to the left-most endpoint
and instead preserves the drag's own order (start = where the drag began).

## The palindrome wrinkle

A palindrome (`LEVEL`, `RADAR`, three-letter `EYE`/`POP`…) reads identically both ways,
so its forward and reverse Finds cover the *same* Cells and spell the *same* Word. Left
alone, those would be two distinct Occurrence keys and a Player could score the one
physical run twice. `occurrenceKey` therefore collapses a reverse-direction palindrome
onto its forward reading (walk to the far endpoint, flip the Direction) so the two
readings share one key. Non-palindromes need no such treatment: a run read the other way
spells a *different* Word, which is a legitimately different Occurrence.

## Consequences

- **No data migration.** The seed and Grid are fixed (ADR-0008); existing forward
  Occurrence keys are unchanged. Reverse Finds simply begin to accumulate alongside them.
- **Wire contract unchanged in shape.** `POST /find` still carries `{ word, direction,
  start }`; `direction` now accepts eight values. The server's `isDirection` guard covers
  all eight.
- **Word Popularity roughly doubles in rate**, which feeds popularity decay and the
  leaderboards — intended, since findable density is the point. Word Values, the Markov
  model, and the Featured/Daily/Bounty machinery are untouched.
