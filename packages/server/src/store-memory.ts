import type { LeaderboardEntry, LeaderboardWindow } from "@iws/shared";
import type { Store } from "./store";
import { RATE_WINDOWS, MINT_THROTTLE, type RateWindow } from "./limits";

/**
 * In-memory Store for tests and local dev. Mirrors the semantics of the Redis
 * implementation (ADR-0006) without the infra. Not for production: a single process
 * with no persistence (the whole point of Redis is restart-safety).
 */
export class InMemoryStore implements Store {
  private occ = new Map<string, number>();
  private wordAll = new Map<string, number>();
  /** word -> (hourEpoch -> count), for the rolling 24h window. */
  private wordHourly = new Map<string, Map<number, number>>();
  private playerAll = new Map<string, number>();
  /** playerId -> { score24h, lastHour } for the approximate 24h board. */
  private player24h = new Map<string, { score: number; lastHour: number }>();
  /** scope -> (windowStart -> count) fixed-window counters. */
  private rate = new Map<string, Map<number, number>>();
  private bounty: string | null = null;

  async incrOccurrence(occKey: string): Promise<number> {
    const n = (this.occ.get(occKey) ?? 0) + 1;
    this.occ.set(occKey, n);
    return n;
  }

  async recordWordFind(word: string, hourEpoch: number): Promise<number> {
    const n = (this.wordAll.get(word) ?? 0) + 1;
    this.wordAll.set(word, n);
    let buckets = this.wordHourly.get(word);
    if (!buckets) this.wordHourly.set(word, (buckets = new Map()));
    buckets.set(hourEpoch, (buckets.get(hourEpoch) ?? 0) + 1);
    return n;
  }

  async recordPlayerScore(
    playerId: string,
    allTimeScore: number,
    score24h: number,
    hourEpoch: number,
  ): Promise<void> {
    this.playerAll.set(playerId, allTimeScore);
    this.player24h.set(playerId, { score: score24h, lastHour: hourEpoch });
  }

  async topWords(window: LeaderboardWindow, n: number, nowHour: number): Promise<LeaderboardEntry[]> {
    if (window === "all") return rank(this.wordAll, n);
    const counts = new Map<string, number>();
    for (const [word, buckets] of this.wordHourly) {
      let sum = 0;
      for (const [hour, c] of buckets) if (hour > nowHour - 24) sum += c;
      if (sum > 0) counts.set(word, sum);
    }
    return rank(counts, n);
  }

  async topPlayers(window: LeaderboardWindow, n: number, nowHour: number): Promise<LeaderboardEntry[]> {
    if (window === "all") return rank(this.playerAll, n);
    const counts = new Map<string, number>();
    for (const [id, { score, lastHour }] of this.player24h) {
      if (lastHour > nowHour - 24) counts.set(id, score);
    }
    return rank(counts, n);
  }

  async rateLimitOk(scopes: readonly string[], now: number): Promise<boolean> {
    // Two-phase: peek every window for every scope; only commit if all are within budget.
    for (const scope of scopes) {
      for (const w of RATE_WINDOWS) {
        if (this.windowCount(scope, w, now) >= w.max) return false;
      }
    }
    for (const scope of scopes) {
      for (const w of RATE_WINDOWS) this.bumpWindow(scope, w, now);
    }
    return true;
  }

  async mintThrottleOk(ip: string, now: number): Promise<boolean> {
    const scope = `mint:${ip}`;
    if (this.windowCount(scope, MINT_THROTTLE, now) >= MINT_THROTTLE.max) return false;
    this.bumpWindow(scope, MINT_THROTTLE, now);
    return true;
  }

  async getBounty(): Promise<string | null> {
    return this.bounty;
  }

  async setBountyIfUnset(word: string): Promise<void> {
    if (this.bounty === null) this.bounty = word;
  }

  async claimBountyIfMatch(word: string, next: string): Promise<boolean> {
    if (this.bounty !== word) return false;
    this.bounty = next;
    return true;
  }

  // --- fixed-window rate-limit helpers ---

  private windowKey(scope: string, w: RateWindow, now: number): number {
    return Math.floor(now / w.ms);
  }

  private windowCount(scope: string, w: RateWindow, now: number): number {
    const key = `${scope}|${w.ms}`;
    return this.rate.get(key)?.get(this.windowKey(scope, w, now)) ?? 0;
  }

  private bumpWindow(scope: string, w: RateWindow, now: number): void {
    const key = `${scope}|${w.ms}`;
    let buckets = this.rate.get(key);
    if (!buckets) this.rate.set(key, (buckets = new Map()));
    const wk = this.windowKey(scope, w, now);
    buckets.set(wk, (buckets.get(wk) ?? 0) + 1);
  }
}

function rank(counts: Map<string, number>, n: number): LeaderboardEntry[] {
  return [...counts.entries()]
    .map(([name, score]) => ({ name, score }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, n);
}
