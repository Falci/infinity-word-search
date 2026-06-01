# Session state moves server-side; the JWT is a bearer id (supersedes ADR-0003)

> **Amended by ADR-0014:** the per-Player dedup set described here is keyed by
> *Occurrence*; ADR-0014 rekeys the scoring guard to *Word* (a Player scores each Word
> once). The sticky-24h TTL and server-side-state shape below are unchanged.


ADR-0003 put the mutable session — all-time Score and the rolling-24h found-set — in
the JWT, re-signed on every accepted Find. Two problems followed from putting mutable
state in a client-held, client-resent token:

- **Replay.** Dedup lived in the JWT's found-set, but the client chooses which token
  it sends. An attacker captures one valid `POST /find` paired with its *pre-Find* JWT
  (whose found-set does not yet contain that Occurrence) and resends the pair. The
  token "proves" the Occurrence is unfound, so the server re-accepts and re-scores it
  every time. The server held no record of "Player X found Occurrence Y," so it could
  not reject the replay — throttled only by rate limits. This silently defeated the one
  integrity guarantee ADR-0002 promised: that the shared tallies (Occurrence Count,
  Word Popularity) stay honest. "No per-player server state" is fundamentally
  incompatible with server-enforced dedup.
- **Header bloat.** The 24h found-set grows toward the rate cap (~7,200 entries/24h),
  so the JWT — re-signed and sent in every `Authorization` header — bloats to six
  figures of bytes.

**Decision.** Move the mutable session into Redis, keyed by `playerId`. The JWT
collapses to an immutable, signed `{ playerId }`, minted once at `POST /session` and
never re-signed.

- **Dedup:** a per-Player Redis set of found Occurrences (`SADD`/`SISMEMBER`), key TTL
  24h refreshed on each add. It is therefore *sticky* — an Occurrence becomes
  re-findable only after the Player goes ~24h fully idle — which only ever prevents
  farming, never enables it.
- **All-time Score:** a per-Player counter (`INCR`).
- **Trailing-24h Score:** 24 per-Player hourly buckets (hash fields), summed on read —
  the same coarse, native-Redis structure ADR-0006 already uses for Word popularity.
- **Player leaderboards:** bounded top-N sorted sets, updated from the server-side
  Score on each Find. The 24h board keeps ADR-0003's approximation (ranks
  score-as-of-last-find, drops Players idle over 24h).

Replay is now closed at the source: a replayed Find hits `SISMEMBER` → already a member
→ rejected before any counter moves. **No nonce or per-request token rotation is
needed.**

**Why not the lighter middles.** Two alternatives keep state on the client and add
machinery to protect it. A *rotating-nonce chain* already concedes per-Player server
state (one nonce key) yet keeps the fragility: a lost `/find` response leaves the client
holding a dead token *and* a lost score, needing a recovery path. *Hashing the
found-set* (set in `localStorage`, hash in the JWT) is only a size optimization, not
replay protection — an old `(JWT, set)` pair still validates — and is unsafe without the
nonce. Spending the same per-Player-state budget on authoritative server-side dedup
closes both replay and header-bloat in one move, with less code.

**Accepted consequences and non-goals.**

- Per-Player server state now exists (dedup set, Score counter, 24h buckets, plus the
  rate-limit keys that already existed) — all in Redis, all TTL'd to ≤~24h, bounded by
  active-Players-per-24h. ADR-0006 still holds: the Node process keeps no in-memory
  state and is restart-safe.
- This is **not** the permanent `(Player, Occurrence)` table ADR-0003 feared. The dedup
  set is 24h-TTL'd and only stops a Player re-scoring an Occurrence. Occurrence Count
  stays an aggregate counter and remains exactly as approximate as before —
  distinct-players is still not truly deduped.
- Identity is unchanged: ephemeral, anonymous, no recovery. Clearing storage yields a
  new `playerId` and orphans the old server-side state, which TTLs out.
- `POST /find` returns the updated totals read back from Redis instead of a re-signed
  JWT; the JWT is never touched on a Find.
