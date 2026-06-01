import { serve } from "@hono/node-server";
import { Redis } from "ioredis";
import { loadConfig } from "./config";
import { createApp } from "./app";
import { InMemoryStore } from "./store-memory";
import { RedisStore } from "./store-redis";
import type { Store } from "./store";
import { loadWordList } from "./wordlist-load";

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

const app = createApp({ store, jwtSecret: config.jwtSecret, wordList });

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`[iws] server listening on http://localhost:${info.port}`);
});
