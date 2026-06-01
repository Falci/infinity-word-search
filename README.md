# Infinity Word Search

An infinite, procedurally-generated word-search game. A deterministic Markov
Generator produces one eternal letter Grid in 10×10 Chunks; players scan it for real
words and submit Finds; the server re-derives the Grid to validate each Find and
tallies popularity.

Start with **[`CONTEXT.md`](./CONTEXT.md)** (the ubiquitous language) and the eight
**[ADRs](./docs/adr)** (every load-bearing decision). This README covers only how the
code is laid out and run.

## Monorepo layout

```
packages/
  shared/   The determinism core, imported by BOTH client and server (ADR-0005):
            Generator, Word List, Find geometry, Word-Value scoring, the wire
            protocol. Parity is guaranteed by there being one implementation.
  server/   Thin Node (Hono) + Redis backend: validates Finds, tallies aggregates,
            holds per-Player Score + dedup in Redis, mints the bearer JWT.
  client/   React + Vite. Hand-rolled chunk virtualization (ADR-0004).
```

### `@iws/shared` — the contract both sides share

`generateChunk(cx, cy) → 100-char A–Z string` · `readRun` · `validateFind`
(geometric + lexical) · `wordValue` (Markov surprisal) · `scoreFind` · `lineBetween`
(drag endpoints → canonical Direction + start) · `createWordList`.

> **Placeholders, by design.** The Generator samples an order-0 English-unigram model
> and the Word List is a tiny stub. The project owner supplies the real
> `generateChunk` body + Markov transition tables + Word List file later; they drop in
> behind these exact interfaces (`MarkovModel`, `WordList`) and nothing else changes.
> The static Grid seed lives in `seed.ts` (ADR-0008 — never parameterize it).

## HTTP surface

The JWT (in `localStorage`) is an **immutable bearer id** carrying only the playerId
(ADR-0012, superseding ADR-0003); it travels in the `Authorization: Bearer` header and
is minted once — never re-signed. All mutable state (Score, dedup) lives server-side in
Redis. There is **no grid endpoint** — the client generates the Grid itself.

| Method & path | Body / query | Returns |
| --- | --- | --- |
| `POST /session` | — (IP-throttled, ~1/IP/5min) | `{ jwt, playerId }` |
| `POST /find` | `{ word, direction, start:{chunkX,chunkY,localX,localY} }` + Bearer JWT | `{ accepted, reason?, points, occurrenceCount, wordTimesFound, bountyHit, dailyHit, allTimeScore, score24h }` |
| `GET /daily` | — | `{ date, words[] }` (day-cacheable) |
| `GET /bounty` | — | `{ word, since }` (client prices it live) |
| `GET /leaderboard` | `?subject=word\|player&window=all\|24h&n=` | `{ subject, window, entries[] }` |

`/find` flow (`server/src/find.ts`): per-IP **and** per-Player combined rate check
(1/s · 10/min · 300/h) → geometric + lexical Validation → **server-side dedup** (the
replay guard, ADR-0012) → `points = WordValue × decay(Popularity) × bonuses` → update
Redis (Occurrence + Word tallies, per-Player Score + 24h buckets + leaderboards) →
**atomic** Bounty claim+rotate (Lua) → return the Player's new totals. The JWT is never
touched.

## Running it

Prereqs: Node ≥ 22, pnpm. Redis optional for dev (falls back to an in-memory store).

```bash
pnpm install
pnpm test            # 75 tests across the three packages
pnpm typecheck

# Dev — two terminals:
JWT_SECRET=dev pnpm dev:server      # Hono on :8787 (set REDIS_URL to use Redis)
pnpm dev:client                     # Vite on :5173, proxies /api → :8787
```

Open <http://localhost:5173>: **drag** to pan, **scroll/pinch** to zoom, the **✋/✏️
button** or a **double-tap** toggles to select mode, then drag along a line to claim a
word. Only your own Finds are highlighted (revealing others' would leak answers).

The HUD shows your **X/Y** position; it lives in the URL hash (`#x,y`), so the address bar
is always a shareable, permanent link to that spot on the eternal Grid — open one to land
there. Click the readout to type exact coordinates or hit **Random Spot** to be flung
somewhere fresh.

### Production notes (ADR-0006)

Single long-lived Node process with Redis on the same box, behind a reverse proxy for
TLS + static serving. Set `REDIS_URL`, a strong `JWT_SECRET`, and `PORT`. State is
aggregate + bounded Redis primitives plus per-Player keys that TTL out (~24h) — the
process holds none, so restart/deploy is safe.

**Client-IP trust (ADR-0013).** Rate limiting and the mint throttle key on the client
IP, so it must not be forgeable. The process binds to `127.0.0.1` by default (`HOST`) so
the proxy is the only ingress, and reads the real IP from `X-Forwarded-For` counting
`TRUSTED_PROXY_HOPS` (default 1) from the **right** — never the forgeable leftmost entry.
Point that count at however many proxies you actually run, and have the proxy set the
header (nginx: `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`). Do **not**
expose the process directly (`HOST=0.0.0.0` on an open port re-opens IP forgery).

## Status

Design complete; this is the first implementation pass. The shared determinism core,
the full server logic + HTTP surface, and a working client are all built and tested.
Open knobs left to tune: bonus/decay multipliers (`shared/src/scoring.ts`), and the
real Generator + Markov tables + Word List (owner-supplied).
