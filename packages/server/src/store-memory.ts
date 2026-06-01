import type { LeaderboardEntry, LeaderboardWindow } from "@iws/shared";
import type { Store, BountyState, BountyClaim } from "./store";
import { RATE_WINDOWS, MINT_THROTTLE, FOUND_TTL_MS, type RateWindow } from "./limits";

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
  /** playerId -> (hourEpoch -> points), the per-Player buckets the 24h Score sums. */
  private playerHourly = new Map<string, Map<number, number>>();
  /**
   * playerId -> { words, expiresAt }: the per-Word dedup set (ADR-0014). The whole set's
   * expiry is pushed out on each add (sticky 24h TTL), mirroring the Redis key's
   * refreshed PEXPIRE.
   */
  private playerFound = new Map<string, { words: Set<string>; expiresAt: number }>();
  /** scope -> (windowStart -> count) fixed-window counters. */
  private rate = new Map<string, Map<number, number>>();
  private bounty: BountyState | null = null;
  /** Secondary Words still eligible to become the Bounty (never found, not current). */
  private eligible = new Set<string>();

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
    this.eligible.delete(word); // a found Word can never become the Bounty
    return n;
  }

  async hasFoundWord(playerId: string, word: string, now: number): Promise<boolean> {
    const entry = this.playerFound.get(playerId);
    if (!entry || entry.expiresAt <= now) return false; // expired set reads as empty
    return entry.words.has(word);
  }

  async recordPlayerFind(
    playerId: string,
    word: string,
    points: number,
    hourEpoch: number,
    now: number,
  ): Promise<{ allTimeScore: number; score24h: number }> {
    // Dedup set: reset if the sticky window had lapsed, then add and push the expiry out.
    let found = this.playerFound.get(playerId);
    if (!found || found.expiresAt <= now) {
      this.playerFound.set(playerId, (found = { words: new Set(), expiresAt: 0 }));
    }
    found.words.add(word);
    found.expiresAt = now + FOUND_TTL_MS;

    // All-time Score: the server-side counter is now the source of truth.
    const allTimeScore = (this.playerAll.get(playerId) ?? 0) + points;
    this.playerAll.set(playerId, allTimeScore);

    // 24h Score: add to the current hourly bucket, then sum the trailing-24 buckets.
    let buckets = this.playerHourly.get(playerId);
    if (!buckets) this.playerHourly.set(playerId, (buckets = new Map()));
    buckets.set(hourEpoch, (buckets.get(hourEpoch) ?? 0) + points);
    let score24h = 0;
    for (const [hour, p] of buckets) if (hour > hourEpoch - 24) score24h += p;

    this.player24h.set(playerId, { score: score24h, lastHour: hourEpoch });
    return { allTimeScore, score24h };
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

  async topLongest(n: number): Promise<LeaderboardEntry[]> {
    // Every found Word is a key in wordAll, so rank those keys by length directly —
    // no extra structure needed (the Redis store keeps a length-scored ZSET instead).
    const byLength = new Map<string, number>();
    for (const word of this.wordAll.keys()) byLength.set(word, word.length);
    return rank(byLength, n);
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

  async getBounty(): Promise<BountyState | null> {
    return this.bounty;
  }

  async seedBounty(secondary: readonly string[], now: number): Promise<void> {
    if (this.bounty !== null) return;
    // Exclude any Word already found before this seeding (the single-use rule still
    // holds across a restart that re-seeds onto existing find history).
    for (const w of secondary) if (!this.wordAll.has(w)) this.eligible.add(w);
    const first = this.takeRandomEligible();
    if (first !== null) this.bounty = { word: first, since: now };
  }

  async claimBountyIfMatch(word: string, nextSince: number): Promise<BountyClaim> {
    if (this.bounty === null || this.bounty.word !== word) {
      return { claimed: false, since: 0 };
    }
    const since = this.bounty.since;
    const next = this.takeRandomEligible();
    this.bounty = next === null ? null : { word: next, since: nextSince };
    return { claimed: true, since };
  }

  /** Remove and return a uniformly-random eligible Word, or null if the pool is empty. */
  private takeRandomEligible(): string | null {
    if (this.eligible.size === 0) return null;
    const pool = [...this.eligible];
    const pick = pool[Math.floor(Math.random() * pool.length)]!;
    this.eligible.delete(pick);
    return pick;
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
