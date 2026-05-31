# Best-effort scoring; the client holds the Generator and Word List

The client runs the same Generator and holds the same Word List as the server,
because it needs both for windowed rendering and client-side pre-validation. A
consequence: the grid is trivially auto-solvable client-side (it's the classic
word-search-solver problem — ~10^4–10^5 finds/sec with a trie), so **no scheme can
make a score tamper-proof**. The "where" offers no protection, because an attacker
reads words off a self-generated box rather than searching for a target.

We therefore accept **best-effort** integrity:

- The server re-derives the Grid and validates **every** Find (geometric +
  lexical). This is required regardless, so the tallies (Occurrence Count, Word
  Popularity) are honest.
- Per-player dedup lives in the JWT (a rolling-24h found-set), not on the server, so
  there is no (Player, Occurrence) table. The server keeps only aggregate counters
  (Occurrence/Word) plus bounded top-N Player leaderboards. "Distinct players" counts
  are therefore approximate (deduped within each Player's 24h window).
- Strict combined rate limits (1/s, 10/min, ~300/h) per Player **and per IP** drag
  a bot down to fast-human speed. IP is the real backbone, since anonymous JWTs are
  free to mint.

We explicitly do **not** defend against a determined scripted solver. Rejected:
server-only generation (would stop offline solving but adds round-trips, chunk
caching, and server load — against "light on the server" and against client-side
windowing).
