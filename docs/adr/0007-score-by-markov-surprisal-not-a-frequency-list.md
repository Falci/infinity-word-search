# Score words by Markov surprisal, not a word-frequency list

A Word's intrinsic value (Word Value) is its **total surprisal under the Generator's
own Markov model** — `−Σ log₂ P(letter | context)` — not a lookup in an external
word-frequency dataset.

The Generator is already a Markov chain, and a word's probability under that model
*is* a measure of how rare it is in the Grid. So the same transition table that
generates the letters also scores them: one number that grows with both length and
letter-sequence improbability. This needs no extra data, can't drift from the
Generator, and lives in the shared module so client and server compute identical
values (see ADR-0005).

Rejected: shipping a word-frequency list. It's extra static data, it measures rarity
*in English* rather than *in this Grid*, and it would be a second source of truth to
keep aligned. A future contributor tempted to add one should know this was a
deliberate omission.

The intrinsic Word Value is then decayed by live Word Popularity ("the more it's
found, the less it pays") and multiplied by bonuses (first finder, Daily Word,
Bounty) — those parts are tunable knobs, not recorded here.
