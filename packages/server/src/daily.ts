import { hash32 } from "@iws/shared";

/**
 * Daily Words (CONTEXT): ~10 Words the server selects deterministically from the
 * Featured Word List each day and reveals to clients. A single word was too rare to
 * bump into; the set keeps the goal reachable. Selection is pure (date + list), so
 * the response is day-cacheable.
 */
export const DAILY_COUNT = 10;

/** UTC calendar date as YYYY-MM-DD — the selection key. */
export function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** A small integer seed derived from the date string. */
function dateSeed(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = hash32(h, key.charCodeAt(i));
  return h;
}

/**
 * Deterministically pick DAILY_COUNT distinct words from `featured` for the given
 * date via a seeded partial Fisher–Yates shuffle.
 */
export function dailyWords(date: Date, featured: readonly string[]): string[] {
  const seed = dateSeed(dateKey(date));
  const pool = [...featured];
  const count = Math.min(DAILY_COUNT, pool.length);

  for (let i = 0; i < count; i++) {
    const j = i + (hash32(seed, i) % (pool.length - i));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, count);
}
