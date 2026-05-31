import { describe, it, expect } from "vitest";
import {
  readRun,
  DIRECTIONS,
  advanceCell,
  createWordList,
  type Cell,
  type FindRequest,
} from "@iws/shared";
import { createApp } from "./app";
import { InMemoryStore } from "./store-memory";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (res: Response): Promise<any> => res.json();

const secret = "test-secret";
const start: Cell = { chunkX: 0, chunkY: 0, localX: 1, localY: 1 };
const realWord = readRun(start, DIRECTIONS.DD, 5);

function makeApp(nowRef: { t: number }) {
  return createApp({
    store: new InMemoryStore(),
    jwtSecret: secret,
    wordList: createWordList([realWord]),
    featuredWords: ["RAVEN", "FALCON", "WILLOW"],
    now: () => nowRef.t,
  });
}

async function mint(app: ReturnType<typeof createApp>): Promise<string> {
  const res = await app.request("/session", { method: "POST" });
  expect(res.status).toBe(200);
  return (await json(res)).jwt as string;
}

function findReq(jwt: string, body: FindRequest): Request {
  return new Request("http://localhost/find", {
    method: "POST",
    headers: { authorization: `Bearer ${jwt}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("HTTP app", () => {
  it("POST /session mints a token", async () => {
    const app = makeApp({ t: 0 });
    const res = await app.request("/session", { method: "POST" });
    const body = await json(res);
    expect(body.jwt).toBeTypeOf("string");
    expect(body.playerId).toBeTypeOf("string");
  });

  it("POST /find accepts a valid Find and returns a re-signed JWT", async () => {
    const clock = { t: 1_700_000_000_000 };
    const app = makeApp(clock);
    const jwt = await mint(app);

    const res = await app.request(findReq(jwt, { word: realWord, direction: "DD", start }));
    const body = await json(res);
    expect(body.accepted).toBe(true);
    expect(body.points).toBeGreaterThan(0);
    expect(body.occurrenceCount).toBe(1);
    expect(body.jwt).toBeTypeOf("string");
    expect(body.jwt).not.toBe(jwt); // re-signed
  });

  it("POST /find accepts a reverse-direction Find at the request boundary (ADR-0009)", async () => {
    const clock = { t: 1_700_000_000_000 };
    // The same ↘ run, read back the other way (↖ from the far end), spells the reverse Word.
    const reversed = realWord.split("").reverse().join("");
    const revStart = advanceCell(start, DIRECTIONS.DD, realWord.length - 1);
    const app = createApp({
      store: new InMemoryStore(),
      jwtSecret: secret,
      wordList: createWordList([reversed]),
      featuredWords: ["RAVEN", "FALCON", "WILLOW"],
      now: () => clock.t,
    });
    const jwt = await mint(app);

    const res = await app.request(findReq(jwt, { word: reversed, direction: "DDR", start: revStart }));
    const body = await json(res);
    expect(body.accepted).toBe(true);
    expect(body.points).toBeGreaterThan(0);
  });

  it("POST /find rejects an invalid Find", async () => {
    const app = makeApp({ t: 1_700_000_000_000 });
    const jwt = await mint(app);
    const res = await app.request(findReq(jwt, { word: "ZZZZZ", direction: "DD", start }));
    const body = await json(res);
    expect(body.accepted).toBe(false);
    expect(body.reason).toBe("invalid");
  });

  it("POST /find requires a token", async () => {
    const app = makeApp({ t: 0 });
    const res = await app.request("http://localhost/find", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ word: realWord, direction: "DD", start }),
    });
    expect(res.status).toBe(401);
  });

  it("GET /daily returns today's words", async () => {
    const app = makeApp({ t: Date.parse("2026-05-31T00:00:00Z") });
    const res = await app.request("/daily");
    const body = await json(res);
    expect(body.date).toBe("2026-05-31");
    expect(body.words.length).toBeGreaterThan(0);
  });

  it("GET /leaderboard reflects a recorded Find", async () => {
    const clock = { t: 1_700_000_000_000 };
    const app = makeApp(clock);
    const jwt = await mint(app);
    await app.request(findReq(jwt, { word: realWord, direction: "DD", start }));

    const res = await app.request("/leaderboard?subject=word&window=all");
    const body = await json(res);
    expect(body.entries[0].name).toBe(realWord);
    expect(body.entries[0].score).toBe(1);
  });
});
