import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import {
  placeholderWordList,
  isDirection,
  type Direction,
  type WordList,
  type FindResponse,
  type SessionResponse,
  type DailyResponse,
  type BountyResponse,
  type LeaderboardResponse,
  type LeaderboardSubject,
  type LeaderboardWindow,
} from "@iws/shared";
import type { Store } from "./store";
import { processFind, type FindDeps } from "./find";
import { mintClaims } from "./session";
import { signSession, verifySession } from "./jwt";
import { dailyWords, dateKey } from "./daily";
import { FEATURED_WORDS } from "./featured";

export interface AppOptions {
  readonly store: Store;
  readonly jwtSecret: string;
  /** The Word List (defaults to the placeholder until the real one is supplied). */
  readonly wordList?: WordList;
  /** The server-only Featured Word List (Daily Words + Bounty source). */
  readonly featuredWords?: readonly string[];
  /**
   * How many trusted reverse proxies sit in front of this process (ADR-0013). The real
   * client IP is the X-Forwarded-For entry this many hops from the right; the default 1
   * matches the single local proxy of ADR-0006. MUST match the deployment — too high and
   * a client can forge the IP and bypass the per-IP rate limit + mint throttle.
   */
  readonly trustedProxyHops?: number;
  /** Injectable clock for tests. */
  readonly now?: () => number;
}

const findBody = z.object({
  word: z.string().min(1),
  // All eight Directions, forward and reverse (ADR-0009); guarded by the shared
  // predicate so the wire contract can never drift from the Direction type.
  direction: z.string().refine(isDirection) as z.ZodType<Direction>,
  start: z.object({
    chunkX: z.number().int(),
    chunkY: z.number().int(),
    localX: z.number().int().min(0).max(9),
    localY: z.number().int().min(0).max(9),
  }),
});

/**
 * The trustworthy client IP for rate limiting (ADR-0013). X-Forwarded-For is
 * `client, proxy1, proxy2, …` where the LEFTMOST entry is the client's own claim and is
 * forgeable — so we never read it. Our reverse proxy appends the real peer on the right,
 * making the real client the entry `trustedHops` from the end (the last entry for the
 * single proxy of ADR-0006). This is sound only because the process binds to localhost,
 * so the proxy is the only ingress and an attacker can't skip it to forge the chain.
 */
function clientIp(headers: Headers, trustedHops: number): string {
  if (trustedHops > 0) {
    const xff = headers.get("x-forwarded-for");
    if (xff) {
      const hops = xff.split(",").map((s) => s.trim()).filter(Boolean);
      const real = hops[hops.length - trustedHops];
      if (real) return real;
    }
    // A proxy that overwrites X-Real-IP with the real peer is trusted too.
    const realIp = headers.get("x-real-ip");
    if (realIp) return realIp.trim();
  }
  return "0.0.0.0";
}

function bearer(headers: Headers): string | null {
  const auth = headers.get("authorization");
  if (!auth?.toLowerCase().startsWith("bearer ")) return null;
  return auth.slice(7).trim();
}

export function createApp(opts: AppOptions) {
  const store = opts.store;
  const wordList = opts.wordList ?? placeholderWordList;
  const featured = opts.featuredWords ?? FEATURED_WORDS;
  const trustedHops = opts.trustedProxyHops ?? 1;
  const now = opts.now ?? Date.now;

  const todaysDaily = (): Set<string> =>
    new Set(dailyWords(new Date(now()), featured).map((w) => w.toUpperCase()));

  // Seed the Bounty + eligibility pool from the secondary list on boot if none is set.
  void store.seedBounty(featured, now());

  const app = new Hono();
  app.use("/*", cors());

  // Mint a fresh anonymous session (IP-throttled).
  app.post("/session", async (c) => {
    const ip = clientIp(c.req.raw.headers, trustedHops);
    if (!(await store.mintThrottleOk(ip, now()))) {
      return c.json({ error: "mint_throttled" }, 429);
    }
    const claims = mintClaims();
    const jwt = await signSession(claims, opts.jwtSecret);
    const body: SessionResponse = { jwt, playerId: claims.playerId };
    return c.json(body);
  });

  // Submit a Find.
  app.post("/find", async (c) => {
    const token = bearer(c.req.raw.headers);
    if (!token) return c.json({ error: "missing_token" }, 401);

    let claims;
    try {
      claims = await verifySession(token, opts.jwtSecret);
    } catch {
      return c.json({ error: "invalid_token" }, 401);
    }

    const parsed = findBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "bad_request" }, 400);

    const deps: FindDeps = { store, wordList, dailyWords: todaysDaily() };
    const ip = clientIp(c.req.raw.headers, trustedHops);
    const scopes = [`ip:${ip}`, `player:${claims.playerId}`];

    const result = await processFind(deps, claims.playerId, parsed.data, scopes, now());
    const body: FindResponse = {
      accepted: result.accepted,
      reason: result.reason,
      points: result.points,
      occurrenceCount: result.occurrenceCount,
      wordTimesFound: result.wordTimesFound,
      bountyHit: result.bountyHit,
      dailyHit: result.dailyHit,
      breakdown: result.breakdown,
      allTimeScore: result.allTimeScore,
      score24h: result.score24h,
    };
    return c.json(body);
  });

  // Today's revealed Daily Words.
  app.get("/daily", async (c) => {
    const date = new Date(now());
    const body: DailyResponse = {
      date: dateKey(date),
      words: dailyWords(date, featured),
    };
    return c.json(body);
  });

  // The public "most wanted" Bounty Word + when it became wanted (clients price it live).
  app.get("/bounty", async (c) => {
    const bounty = await store.getBounty();
    const body: BountyResponse = {
      word: bounty?.word ?? null,
      since: bounty?.since ?? 0,
    };
    return c.json(body);
  });

  // Leaderboards: {word|player} × {all|24h}, plus {longest} (all-time, window ignored).
  app.get("/leaderboard", async (c) => {
    const subject = (c.req.query("subject") ?? "word") as LeaderboardSubject;
    const window = (c.req.query("window") ?? "all") as LeaderboardWindow;
    const n = Math.min(Number(c.req.query("n") ?? 50), 100);
    const nowHour = Math.floor(now() / 3_600_000);

    const entries =
      subject === "player"
        ? await store.topPlayers(window, n, nowHour)
        : subject === "longest"
          ? await store.topLongest(n)
          : await store.topWords(window, n, nowHour);

    const body: LeaderboardResponse = { subject, window, entries };
    return c.json(body);
  });

  return app;
}
