import { Redis } from "ioredis";
import type { LeaderboardEntry, LeaderboardWindow } from "@iws/shared";
import type { Store, BountyState, BountyClaim } from "./store";
import { RATE_WINDOWS, MINT_THROTTLE } from "./limits";

/**
 * The production Store (ADR-0006): every method maps to a native Redis primitive.
 * The Node process holds no state, so restart/deploy is safe. The atomic Bounty
 * claim and the combined rate-limit check run as Lua scripts so they are race-free.
 */
const BOUNTY_KEY = "bounty:current";
const BOUNTY_SINCE = "bounty:since";
const BOUNTY_ELIGIBLE = "bounty:eligible";
const WORD_LB_ALL = "lb:word:all";
const WORD_LB_LONGEST = "lb:word:longest"; // distinct found Words scored by length
const PLAYER_LB_ALL = "lb:player:all";
const PLAYER_LB_24H = "lb:player:24h";
const PLAYER_LASTHOUR = "player:lasthour";
const HOUR_TTL_SEC = 25 * 3600; // hourly buckets live just over 24h
const FOUND_TTL_SEC = 24 * 3600; // per-Player found-Word set: sticky 24h, refreshed on add
const SCORE_TTL_SEC = 30 * 24 * 3600; // all-time Score counter fades after long inactivity

const playerFoundKey = (id: string) => `player:found:${id}`;
const playerScoreKey = (id: string) => `player:score:${id}`;
const playerHourKey = (id: string) => `player:h:${id}`;

// Seed the Bounty once: if none is set, load every secondary Word into the eligibility
// SET, pick one as the initial Bounty (removing it so it can't recur), and stamp it.
// KEYS = [current, since, eligible]; ARGV = [now, ...secondaryWords].
const SEED_BOUNTY = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
for i = 2, #ARGV do
  if redis.call('EXISTS', 'word:all:' .. ARGV[i]) == 0 then
    redis.call('SADD', KEYS[3], ARGV[i])
  end
end
local pick = redis.call('SRANDMEMBER', KEYS[3])
if pick then
  redis.call('SREM', KEYS[3], pick)
  redis.call('SET', KEYS[1], pick)
  redis.call('SET', KEYS[2], ARGV[1])
end
return 1`;

// Atomically claim the Bounty: if current == word, rotate to a random still-eligible
// Word (removing it so it never recurs) stamped at nextSince, and return the OLD
// since-stamp so the caller can price the wait; if the pool is empty, clear the Bounty.
// Non-matching word returns nil. KEYS = [current, since, eligible]; ARGV = [word, nextSince].
// Relies on Redis effects-replication (default since 5.0) for the SRANDMEMBER write.
const CLAIM_BOUNTY = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return false end
local since = redis.call('GET', KEYS[2])
local nextWord = redis.call('SRANDMEMBER', KEYS[3])
if nextWord then
  redis.call('SREM', KEYS[3], nextWord)
  redis.call('SET', KEYS[1], nextWord)
  redis.call('SET', KEYS[2], ARGV[2])
else
  redis.call('DEL', KEYS[1])
  redis.call('DEL', KEYS[2])
end
return since or '0'`;

// Combined rate limit: KEYS are fixed-window counters, ARGV = [...maxes, ...ttlMs].
// Phase 1 checks every window; only if all are within budget does phase 2 record.
const RATE_LIMIT = `
local n = #KEYS
for i = 1, n do
  local cur = tonumber(redis.call('GET', KEYS[i]) or '0')
  if cur >= tonumber(ARGV[i]) then return 0 end
end
for i = 1, n do
  redis.call('INCR', KEYS[i])
  redis.call('PEXPIRE', KEYS[i], tonumber(ARGV[n + i]))
end
return 1`;

export class RedisStore implements Store {
  constructor(private readonly redis: Redis) {}

  async incrOccurrence(occKey: string): Promise<number> {
    return this.redis.incr(`occ:${occKey}`);
  }

  async recordWordFind(word: string, hourEpoch: number): Promise<number> {
    const hourKey = `lb:word:h:${hourEpoch}`;
    const n = await this.redis.incr(`word:all:${word}`);
    await Promise.all([
      this.redis.zincrby(WORD_LB_ALL, 1, word),
      // Length-scored board for the "longest" leaderboard; idempotent re-adds of the
      // same Word keep its (constant) length score.
      this.redis.zadd(WORD_LB_LONGEST, word.length, word),
      this.redis.srem(BOUNTY_ELIGIBLE, word), // a found Word can never become the Bounty
      this.redis
        .multi()
        .zincrby(hourKey, 1, word)
        .expire(hourKey, HOUR_TTL_SEC)
        .exec(),
    ]);
    return n;
  }

  async hasFoundWord(playerId: string, word: string, _now: number): Promise<boolean> {
    // Key TTL handles the sticky window: an expired found-Word set simply doesn't exist,
    // so SISMEMBER returns 0. `now` is only needed by the in-memory store.
    return (await this.redis.sismember(playerFoundKey(playerId), word)) === 1;
  }

  async recordPlayerFind(
    playerId: string,
    word: string,
    points: number,
    hourEpoch: number,
    _now: number,
  ): Promise<{ allTimeScore: number; score24h: number }> {
    const foundKey = playerFoundKey(playerId);
    const hourKey = playerHourKey(playerId);

    // Found-Word set + all-time Score, each with a refreshed TTL so they fade with inactivity.
    const allTimeScore = await this.redis.incrby(playerScoreKey(playerId), points);
    await this.redis
      .multi()
      .sadd(foundKey, word)
      .pexpire(foundKey, FOUND_TTL_SEC * 1000)
      .expire(playerScoreKey(playerId), SCORE_TTL_SEC)
      .hincrby(hourKey, String(hourEpoch), points)
      .expire(hourKey, HOUR_TTL_SEC)
      .exec();

    // 24h Score: sum the live trailing-24 hourly buckets.
    const buckets = await this.redis.hgetall(hourKey);
    let score24h = 0;
    for (const [hour, p] of Object.entries(buckets)) {
      if (Number(hour) > hourEpoch - 24) score24h += Number(p);
    }

    await this.redis
      .multi()
      .zadd(PLAYER_LB_ALL, allTimeScore, playerId)
      .zadd(PLAYER_LB_24H, score24h, playerId)
      .zadd(PLAYER_LASTHOUR, hourEpoch, playerId)
      .exec();

    return { allTimeScore, score24h };
  }

  async topWords(window: LeaderboardWindow, n: number, nowHour: number): Promise<LeaderboardEntry[]> {
    if (window === "all") return this.zrev(WORD_LB_ALL, n);
    const keys: string[] = [];
    for (let h = nowHour; h > nowHour - 24; h--) keys.push(`lb:word:h:${h}`);
    const dest = `lb:word:24h:${nowHour}`;
    await this.redis.zunionstore(dest, keys.length, ...keys);
    await this.redis.expire(dest, 90);
    return this.zrev(dest, n);
  }

  async topPlayers(window: LeaderboardWindow, n: number, nowHour: number): Promise<LeaderboardEntry[]> {
    if (window === "all") return this.zrev(PLAYER_LB_ALL, n);
    // Over-fetch, then drop players idle beyond 24h (approximate 24h board, ADR-0003).
    const raw = await this.zrev(PLAYER_LB_24H, n * 3);
    const fresh: LeaderboardEntry[] = [];
    for (const entry of raw) {
      const lastHour = Number(await this.redis.zscore(PLAYER_LASTHOUR, entry.name));
      if (Number.isFinite(lastHour) && lastHour > nowHour - 24) fresh.push(entry);
      if (fresh.length >= n) break;
    }
    return fresh;
  }

  async topLongest(n: number): Promise<LeaderboardEntry[]> {
    return this.zrev(WORD_LB_LONGEST, n);
  }

  async rateLimitOk(scopes: readonly string[], now: number): Promise<boolean> {
    const keys: string[] = [];
    const maxes: string[] = [];
    const ttls: string[] = [];
    for (const scope of scopes) {
      for (const w of RATE_WINDOWS) {
        keys.push(`rl:${scope}:${w.ms}:${Math.floor(now / w.ms)}`);
        maxes.push(String(w.max));
        ttls.push(String(w.ms));
      }
    }
    const ok = await this.redis.eval(RATE_LIMIT, keys.length, ...keys, ...maxes, ...ttls);
    return ok === 1;
  }

  async mintThrottleOk(ip: string, now: number): Promise<boolean> {
    const key = `mint:${ip}:${Math.floor(now / MINT_THROTTLE.ms)}`;
    const ok = await this.redis.eval(
      RATE_LIMIT,
      1,
      key,
      String(MINT_THROTTLE.max),
      String(MINT_THROTTLE.ms),
    );
    return ok === 1;
  }

  async getBounty(): Promise<BountyState | null> {
    const [word, since] = await this.redis.mget(BOUNTY_KEY, BOUNTY_SINCE);
    if (!word) return null;
    return { word, since: Number(since) || 0 };
  }

  async seedBounty(secondary: readonly string[], now: number): Promise<void> {
    await this.redis.eval(
      SEED_BOUNTY,
      3,
      BOUNTY_KEY,
      BOUNTY_SINCE,
      BOUNTY_ELIGIBLE,
      String(now),
      ...secondary,
    );
  }

  async claimBountyIfMatch(word: string, nextSince: number): Promise<BountyClaim> {
    const result = await this.redis.eval(
      CLAIM_BOUNTY,
      3,
      BOUNTY_KEY,
      BOUNTY_SINCE,
      BOUNTY_ELIGIBLE,
      word,
      String(nextSince),
    );
    // Lua `false` (no match) → not claimed; otherwise the old since-stamp string.
    if (result === false || result === null) return { claimed: false, since: 0 };
    return { claimed: true, since: Number(result) || 0 };
  }

  private async zrev(key: string, n: number): Promise<LeaderboardEntry[]> {
    const flat = await this.redis.zrevrange(key, 0, Math.max(0, n - 1), "WITHSCORES");
    const out: LeaderboardEntry[] = [];
    for (let i = 0; i < flat.length; i += 2) {
      out.push({ name: flat[i]!, score: Number(flat[i + 1]) });
    }
    return out;
  }
}
