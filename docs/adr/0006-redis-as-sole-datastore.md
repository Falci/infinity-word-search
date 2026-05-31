# Redis is the sole datastore

All server state is Redis: integer counters (`INCR`) for per-Occurrence and per-Word
lifetime tallies; sorted sets (`ZINCRBY`/`ZREVRANGE`) for Word popularity and the
top-N Player leaderboards; and TTL keys for the 24 rolling hourly Word buckets and
the per-IP and per-Player rate-limit windows. Every piece of state maps to a native
Redis primitive, so leaderboards, rolling windows, and rate limiting are near
code-free, and the Node process holds no in-memory state (restart/deploy safe).

Rejected SQLite: zero-infra and weekend-friendly in spirit, but it forces hand-rolled
leaderboard queries, rolling-window aggregation, and a rate-limit table with a
cleanup job — more code for a worse fit to these access patterns.

Deployment is a single long-lived Node process on the owner's own server with Redis
running locally on the same box, deployed manually (build + restart). No serverless,
no managed datastore, and no CDN/edge — TLS and static serving are handled by a plain
reverse proxy on the same box, and both per-IP and per-Player rate limiting are
enforced in-app via Redis.
