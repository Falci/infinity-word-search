# JWT is the session; the server keeps only aggregate + bounded state

> **Superseded by [ADR-0012](0012-session-state-server-side-jwt-is-bearer-id.md).**
> Putting the mutable session (Score, found-set) in the JWT made dedup live in a
> client-resent token, which is replayable, and let the found-set bloat the token.
> Mutable session state now lives server-side in Redis, keyed by `playerId`; the JWT
> is a bearer id only. The identity model below (ephemeral, anonymous, no recovery)
> still stands — only *where the mutable state lives* changed.


The game session lives in the JWT, not on the server. The token carries the
Player's anonymous id, an all-time Score (monotonic, incremented by the server only
on a validated Find), and a rolling-24h found-set from which the 24h Score derives.
The server re-signs the token on each accepted Find.

**Identity is ephemeral and anonymous.** A Player *is* their JWT in `localStorage` —
no accounts, no login, no recovery. Clearing storage yields a new Player; minting is
IP-rate-limited (≈1 per IP per 5 min). We chose this over an exportable recovery key
or real accounts because it's the only zero-surface option and this is a weekend
project.

**Server persistence is aggregate-only and bounded:**

- per-Occurrence lifetime counter (drives "Nth to find this here");
- per-Word lifetime counter + 24 rolling hourly buckets (drives Word leaderboards);
- bounded top-N Player leaderboards (all-time + approximate 24h), updated from the
  JWT-carried Scores on each Find.

There is **no per-player table** and no (Player, Occurrence) table — per-player dedup
lives in the JWT's rolling-24h found-set.

**Accepted consequences:** the all-time Player board is soft and resettable; the 24h
Player board is approximate (ranks score-as-of-last-find, drops idle Players); and
"distinct player" counts are 24h-window approximations. All acceptable under the
best-effort posture of ADR-0002. The alternative — per-player timestamped finds
server-side — would rebuild the heavy, stateful server we deliberately avoided.
