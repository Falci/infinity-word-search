/**
 * The client's copy of the Word List for local pre-Validation. It fetches the SAME
 * dictionary artifact the server reads from disk (`@iws/shared/data/wordlist.txt`), so
 * the two agree by construction (ADR-0005) and the client never blocks a Word the server
 * would accept. Vite emits the file as a hashed static asset; we fetch and build it into
 * a {@link WordList} once at startup. Mirrors the server's `loadWordList` (split on
 * newlines, drop blanks, `createWordList` uppercases on load).
 */
import { createWordList, type WordList } from "@iws/shared";
import wordlistUrl from "@iws/shared/data/wordlist.txt?url";

export async function loadWordList(): Promise<WordList> {
  const res = await fetch(wordlistUrl);
  if (!res.ok) throw new Error(`word list fetch failed: ${res.status}`);
  const text = await res.text();
  return createWordList(text.split("\n").filter(Boolean));
}
