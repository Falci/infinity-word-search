/**
 * Combined rate limits, enforced together and per-Player AND per-IP (ADR-0002).
 * A bot is dragged down to fast-human speed; IP is the real backbone since
 * anonymous JWTs are free to mint.
 */
export interface RateWindow {
  readonly ms: number;
  readonly max: number;
}

export const RATE_WINDOWS: readonly RateWindow[] = [
  { ms: 1_000, max: 1 }, // 1 / second
  { ms: 60_000, max: 10 }, // 10 / minute
  { ms: 3_600_000, max: 300 }, // 300 / hour
];

/** Session mint throttle: ~1 new Player per IP per 5 minutes (ADR-0003). */
export const MINT_THROTTLE: RateWindow = { ms: 5 * 60_000, max: 1 };

/**
 * Sticky 24h dedup window (ADR-0012): a Player's found-set lives this long, refreshed
 * on each Find, so an Occurrence becomes re-findable only after ~24h of full inactivity.
 */
export const FOUND_TTL_MS = 24 * 3_600_000;
