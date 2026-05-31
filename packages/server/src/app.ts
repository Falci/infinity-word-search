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

function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "0.0.0.0";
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
  const now = opts.now ?? Date.now;

  const pickBounty = (): string => featured[Math.floor(Math.random() * featured.length)]!;
  const todaysDaily = (): Set<string> =>
    new Set(dailyWords(new Date(now()), featured).map((w) => w.toUpperCase()));

  // Seed a Bounty on boot if none is set.
  void store.setBountyIfUnset(pickBounty());

  const app = new Hono();
  app.use("/*", cors());

  // Mint a fresh anonymous session (IP-throttled).
  app.post("/session", async (c) => {
    const ip = clientIp(c.req.raw.headers);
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

    const deps: FindDeps = { store, wordList, dailyWords: todaysDaily(), pickBounty };
    const ip = clientIp(c.req.raw.headers);
    const scopes = [`ip:${ip}`, `player:${claims.playerId}`];

    const result = await processFind(deps, claims, parsed.data, scopes, now());
    const jwt = await signSession(result.claims, opts.jwtSecret);
    const body: FindResponse = {
      accepted: result.accepted,
      reason: result.reason,
      points: result.points,
      occurrenceCount: result.occurrenceCount,
      wordTimesFound: result.wordTimesFound,
      bountyHit: result.bountyHit,
      dailyHit: result.dailyHit,
      jwt,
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

  // Leaderboards: {word|player} × {all|24h}.
  app.get("/leaderboard", async (c) => {
    const subject = (c.req.query("subject") ?? "word") as LeaderboardSubject;
    const window = (c.req.query("window") ?? "all") as LeaderboardWindow;
    const n = Math.min(Number(c.req.query("n") ?? 50), 100);
    const nowHour = Math.floor(now() / 3_600_000);

    const entries =
      subject === "player"
        ? await store.topPlayers(window, n, nowHour)
        : await store.topWords(window, n, nowHour);

    const body: LeaderboardResponse = { subject, window, entries };
    return c.json(body);
  });

  return app;
}
