# The client IP comes from a trusted proxy hop, and the process binds to localhost

Rate limiting and the session-mint throttle key on the client IP (ADR-0002 calls IP
"the real backbone," since anonymous JWTs are free to mint). The IP must therefore be
something a client cannot forge — but `X-Forwarded-For` is a client-settable header.

The original `clientIp` read `X-Forwarded-For.split(",")[0]` — the **leftmost** entry.
That entry is the *client's own claim*: a client could send `X-Forwarded-For: <random>`
on every request, land in a fresh `ip:` bucket each time, and bypass both the per-IP
rate limit and the per-IP mint throttle (which in turn unlocks unlimited playerIds, each
with its own per-Player budget). The whole rate-limit backbone was porous.

**Decision.** Treat the IP as trustworthy only under an explicit proxy contract:

- **The process binds to `127.0.0.1` by default** (`HOST`), so the reverse proxy of
  ADR-0006 is the only ingress. An attacker cannot reach the process directly to forge
  the header; whatever the proxy appends is the real peer.
- **`clientIp` reads the entry `TRUSTED_PROXY_HOPS` from the *right*** of
  `X-Forwarded-For` (default 1 = the single local proxy), never the forgeable leftmost
  entry. It also accepts an `X-Real-IP` that a proxy overwrites with the real peer.
- The proxy MUST be configured to append/overwrite the real peer, e.g. nginx
  `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` (appends) or
  `proxy_set_header X-Real-IP $remote_addr;` (overwrites).

**Why count from the right.** `X-Forwarded-For` is `client, proxy1, …, proxyN`. Only the
rightmost hops are written by infrastructure you control; everything left of them is
attacker-supplied. The trusted client IP is the entry `N` hops from the end, where `N`
is the number of proxies you run — the same model as Express's `trust proxy` count.

**Accepted consequences and non-goals.**

- `TRUSTED_PROXY_HOPS` must match the deployment. Set it **too high** and a client can
  pad `X-Forwarded-For` with fake left hops to forge the IP again; **too low** and every
  real client collapses onto the proxy's own IP (one shared bucket). One local proxy → 1.
- The two mitigations are interdependent: hop-counting is only safe **because** the
  process is not directly reachable. A deploy that exposes the process publicly (e.g.
  `HOST=0.0.0.0` on an open port) re-opens the forgery and is unsupported.
- A truly proxy-less ("edge") deploy is out of scope here: with `TRUSTED_PROXY_HOPS=0`
  the forwarded headers are ignored and every client buckets as `0.0.0.0`. Running
  directly on the edge would need keying on the socket peer instead — not wired up,
  because ADR-0006's deployment always has the proxy.
- This is best-effort, consistent with ADR-0002: IP rate limiting drags a bot to
  human speed; it is not a defense against a distributed attacker with many real IPs.
