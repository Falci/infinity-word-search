# Cell addressing: explicit (chunkX, chunkY, localX, localY) tuple

A Cell is addressed by an explicit 4-tuple of integers — chunk coordinate plus
local offset (each local component 0–9) — rather than a single packed coordinate.

We considered four strategies for naming the cell left of the origin (chunk -1,
local 9):

- **Packed scalar per axis** (`-19`): non-monotonic across zero, with integers
  `-1…-9` invalid (they collide with chunk 0's positives). Any `coord ± 1` or
  comparison silently corrupts the address.
- **Decimal per axis** (`-1.9`): same semantics but on floats — not exactly
  representable, comparisons rot. Coordinates must be exact integers.
- **Chunk + flat 0–99 index** (`-1,2,90`): compact, but forces decomposition to
  (row, col) for every direction step and multi-chunk span.
- **Explicit 4-tuple** (`chunkX, chunkY, localX, localY`): chosen.

The explicit tuple is the only arithmetic-safe option: direction stepping is a
clean `(dx, dy)` on the local pair with a chunk borrow at the 0/9 edge, and an
Occurrence key is just the tuple plus direction. The Generator stays keyed by
`(chunkX, chunkY)` and emits a 100-char string per Chunk indexed by
`localY*10 + localX` — so the flat-string idea survives as the Chunk's *contents*,
just not as the *address*.

The grid is infinite in all directions including negatives; chunk coordinates are
signed and unbounded.
