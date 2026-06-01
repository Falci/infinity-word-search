import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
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

const api = createApp({
  store,
  jwtSecret: config.jwtSecret,
  wordList,
  featuredWords,
  trustedProxyHops: config.trustedProxyHops,
});

// In a single-origin deploy (the Docker image) the same process serves the built
// client and the API: mount the API under /api so the client's `/api/*` calls resolve,
// and serve the static SPA for everything else. The grid lives in the URL hash, so the
// only HTML path the browser ever requests from the server is `/` — static serving of
// the dist directory (which returns index.html for `/`) is enough; no SPA path fallback
// is needed. Without CLIENT_DIR the process stays API-only at the root (local dev).
let app: Hono = api;
if (config.clientDir) {
  const root = new Hono();
  root.route("/api", api);
  root.use("/*", serveStatic({ root: config.clientDir }));
  app = root;
  console.log(`[iws] serving client from ${config.clientDir}; API mounted under /api`);
}

serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  console.log(`[iws] server listening on http://${config.host}:${info.port}`);
});
