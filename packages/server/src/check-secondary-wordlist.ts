import { readFileSync } from "node:fs";
import { featuredWordsPath } from "./featured";
import { wordListPath } from "./wordlist-load";

function readWords(path: string): string[] {
  return readFileSync(path, "utf8")
    .split("\n")
    .map((word) => word.trim())
    .filter(Boolean);
}

function normalize(word: string): string {
  return word.trim().toLowerCase();
}

export function findMissingSecondaryWords(
  secondaryWords: readonly string[],
  dictionaryWords: readonly string[],
): string[] {
  const dictionary = new Set(dictionaryWords.map(normalize));
  const missing = new Set<string>();

  for (const word of secondaryWords) {
    const normalized = normalize(word);
    if (!dictionary.has(normalized)) {
      missing.add(normalized);
    }
  }

  return [...missing].sort();
}

export function main(argv: readonly string[] = process.argv.slice(2)): number {
  const [secondaryPath = featuredWordsPath(), dictionaryPath = wordListPath()] = argv;
  const secondaryWords = readWords(secondaryPath);
  const dictionaryWords = readWords(dictionaryPath);
  const missing = findMissingSecondaryWords(secondaryWords, dictionaryWords);

  if (missing.length === 0) {
    console.log(
      `OK: ${secondaryWords.length} secondary words are present in ${dictionaryWords.length} dictionary entries.`,
    );
    return 0;
  }

  console.error(
    `Missing ${missing.length} secondary words from ${secondaryPath} in ${dictionaryPath}:`,
  );
  for (const word of missing) {
    console.error(word);
  }
  return 1;
}

if (import.meta.url === new URL(process.argv[1] ?? "", "file:").href) {
  process.exitCode = main();
}