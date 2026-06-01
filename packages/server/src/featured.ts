/**
 * The Featured Word List (CONTEXT): the server-only secondary list from which the
 * Daily Words and the Bounty Word are drawn. A clean, curated, non-vulgar vocabulary
 * that ships with the server and never reaches the client.
 *
 * Loaded once at boot like the main Word List (`wordlist-load.ts`). Words are
 * uppercased and filtered to {@link MIN_WORD_LENGTH}, matching the floor the main Word
 * List enforces.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { MIN_WORD_LENGTH } from "@iws/shared";

/** Absolute path to the bundled secondary word list inside this package. */
export function featuredWordsPath(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../data/secondary-words.txt");
}

/** Read the secondary list into uppercased, length-filtered Words. */
export function loadFeaturedWords(path: string = featuredWordsPath()): string[] {
  return readFileSync(path, "utf8")
    .split("\n")
    .map((w) => w.trim().toUpperCase())
    .filter((w) => w.length >= MIN_WORD_LENGTH);
}

/**
 * A tiny static fallback so `createApp` and unit tests have a secondary list without
 * touching the filesystem. Production loads the real secondary list in `server.ts`.
 */
export const FEATURED_WORDS: readonly string[] = [
  "RIVER", "STONE", "FOREST", "GARDEN", "ANCHOR", "BRIDGE", "CASTLE",
  "DRAGON", "EMBER", "FROST", "GLACIER", "HARBOR", "ISLAND", "JUNGLE",
];
