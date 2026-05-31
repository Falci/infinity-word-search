import { Redis } from "ioredis";
import type { LeaderboardEntry, LeaderboardWindow } from "@iws/shared";
import type { Store } from "./store";
import { RATE_WINDOWS, MINT_THROTTLE } from "./limits";

/**
 * The production Store (ADR-0006): every method maps to a native Redis primitive.
 * The Node process holds no state, so restart/deploy is safe. The atomic Bounty
 * claim and the combined rate-limit check run as Lua scripts so they are race-free.
 */
const BOUNTY_KEY = "bounty:current";
const WORD_LB_ALL = "lb:word:all";
const PLAYER_LB_ALL = "lb:player:all";
const PLAYER_LB_24H = "lb:player:24h";
const PLAYER_LASTHOUR = "player:lasthour";
const HOUR_TTL_SEC = 25 * 3600; // hourly buckets live just over 24h

// Atomically claim the Bounty: if current == word, rotate to next and return 1.
const CLAIM_BOUNTY = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
end
return 0`;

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
      this.redis
        .multi()
        .zincrby(hourKey, 1, word)
        .expire(hourKey, HOUR_TTL_SEC)
        .exec(),
    ]);
    return n;
  }

  async recordPlayerScore(
    playerId: string,
    allTimeScore: number,
    score24h: number,
    hourEpoch: number,
  ): Promise<void> {
    await this.redis
      .multi()
      .zadd(PLAYER_LB_ALL, allTimeScore, playerId)
      .zadd(PLAYER_LB_24H, score24h, playerId)
      .zadd(PLAYER_LASTHOUR, hourEpoch, playerId)
      .exec();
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

  async getBounty(): Promise<string | null> {
    return this.redis.get(BOUNTY_KEY);
  }

  async setBountyIfUnset(word: string): Promise<void> {
    await this.redis.set(BOUNTY_KEY, word, "NX");
  }

  async claimBountyIfMatch(word: string, next: string): Promise<boolean> {
    const claimed = await this.redis.eval(CLAIM_BOUNTY, 1, BOUNTY_KEY, word, next);
    return claimed === 1;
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
