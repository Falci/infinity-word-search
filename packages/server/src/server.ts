import { serve } from "@hono/node-server";
import { Redis } from "ioredis";
import { loadConfig } from "./config";
import { createApp } from "./app";
import { InMemoryStore } from "./store-memory";
import { RedisStore } from "./store-redis";
import type { Store } from "./store";
import { loadWordList } from "./wordlist-load";
import { loadFeaturedWords } from "./featured";

const config = loadConfig();

let store: Store;
if (config.redisUrl) {
  store = new RedisStore(new Redis(config.redisUrl));
  console.log(`[iws] using Redis at ${config.redisUrl}`);
} else {
  store = new InMemoryStore();
  console.warn("[iws] REDIS_URL unset — using in-memory store (dev only, not persistent)");
}

if (config.jwtSecret === "dev-insecure-secret-change-me") {
  console.warn("[iws] JWT_SECRET unset — using an insecure dev secret");
}

const wordList = loadWordList();
console.log(`[iws] Word List loaded: ${wordList.size} words`);

// Keep only secondary Words that are also in the main Word List, so every Daily Word
// and Bounty is actually findable on the Grid (CONTEXT: the Featured list is a subset).
const featuredWords = loadFeaturedWords().filter((w) => wordList.has(w));
console.log(`[iws] Secondary word list loaded: ${featuredWords.length} findable words`);

const app = createApp({
  store,
  jwtSecret: config.jwtSecret,
  wordList,
  featuredWords,
  trustedProxyHops: config.trustedProxyHops,
});

serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  console.log(`[iws] server listening on http://${config.host}:${info.port}`);
});
