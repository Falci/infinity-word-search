# Per-Player Word uniqueness for scoring (amends ADR-0012's dedup unit)

A Player scores each **Word** at most once: once a Player has found a Word, finding the
same Word anywhere else on the Grid earns nothing and moves no shared counter. This
amends ADR-0012, whose per-Player dedup set prevented re-scoring an *Occurrence*
(Word + start cell + Direction); the scoring guard is now keyed by *Word* per Player, so
a Player can't farm a common Word (CAT, TREE) across many locations.

## Horizon — where "spent" lives

- **Server (authoritative backstop):** reuse ADR-0012's per-Player found-set, rekeyed
  from occurrence → word, keeping its **sticky ~24h TTL** (refreshed on each Find). An
  actively-playing Player effectively never resets; 24h of inactivity clears it. This
  keeps Redis aggregate-and-bounded — there is still no permanent per-(Player, Word)
  table (ADR-0006). A *lifetime* server set was rejected for that reason.
- **Client (product-facing "spent" set):** the browser-lifetime `localStorage` found-words
  list (which also drives the side panel and grid highlights) is the Player-visible record
  of spent Words. The client pre-blocks re-submitting a spent Word — a UX guard, never the
  source of truth, mirroring the client-side Word List check. Reset only by clearing
  storage, which yields a new Player anyway.

The soft divergence (client remembers forever, server forgets after 24h idle) is
acceptable under the same "identities are inherently soft" stance as ADR-0012: the client
is stricter, never looser, and the server backstop covers the active-play window.

## Consequences

- **Word Popularity** now counts at most one find per (Player, Word) within the window
  (was per Occurrence), so a single Player can no longer inflate a Word's Popularity by
  re-finding it across spots.
- A rejected repeat-word Find returns reason `duplicate` and touches **no** counter
  (rejected before Word Popularity / Occurrence Count move), consistent with how the old
  per-Occurrence duplicate was handled.
- The per-Word guard subsumes the per-Occurrence one: being unable to re-score a Word at
  all also blocks re-scoring the same Occurrence.
