/**
 * Loads the real Word List from disk and builds it into a {@link WordList} for the
 * server's lexical Validation. The dictionary file lives in the shared package
 * (`@iws/shared/data/wordlist.txt`) so client and server draw from one artifact; this
 * Node-only loader is the server's way to consume it. The client fetches the same file
 * as a static asset instead (it cannot read the filesystem).
 *
 * Synchronous on purpose: it runs once at boot, before the server accepts traffic.
 * `createWordList` uppercases on load, so the file stays lowercase, newline-delimited.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { createWordList, type WordList } from "@iws/shared";

/** Absolute path to the canonical dictionary file inside the shared package. */
export function wordListPath(): string {
  // Resolve the shared package's entry to an absolute file path, then walk to its
  // bundled data file. This locates the package rather than a build output, so it
  // survives src-vs-dist layouts.
  const sharedEntry = createRequire(import.meta.url).resolve("@iws/shared");
  return resolve(dirname(sharedEntry), "../data/wordlist.txt");
}

/** Read the dictionary file and build the server's {@link WordList}. */
export function loadWordList(path: string = wordListPath()): WordList {
  const words = readFileSync(path, "utf8").split("\n").filter(Boolean);
  return createWordList(words);
}
