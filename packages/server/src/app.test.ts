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

  it("POST /find accepts a valid Find and returns authoritative totals (ADR-0012)", async () => {
    const clock = { t: 1_700_000_000_000 };
    const app = makeApp(clock);
    const jwt = await mint(app);

    const res = await app.request(findReq(jwt, { word: realWord, direction: "DD", start }));
    const body = await json(res);
    expect(body.accepted).toBe(true);
    expect(body.points).toBeGreaterThan(0);
    expect(body.occurrenceCount).toBe(1);
    // The JWT is an immutable bearer id — no token is returned; the Score comes back.
    expect(body.jwt).toBeUndefined();
    expect(body.allTimeScore).toBe(body.points);
    expect(body.score24h).toBe(body.points);
  });

  it("POST /find dedups across requests with the same (unchanged) token", async () => {
    const clock = { t: 1_700_000_000_000 };
    const app = makeApp(clock);
    const jwt = await mint(app);

    const ok = await json(await app.request(findReq(jwt, { word: realWord, direction: "DD", start })));
    expect(ok.accepted).toBe(true);
    clock.t += 2000; // clear the 1/s rate window
    const dup = await json(await app.request(findReq(jwt, { word: realWord, direction: "DD", start })));
    expect(dup.accepted).toBe(false);
    expect(dup.reason).toBe("duplicate");
  });

  it("rate-limits by the proxy-appended IP, not a forged X-Forwarded-For claim (ADR-0013)", async () => {
    const app = makeApp({ t: 1_700_000_000_000 }); // default trustedProxyHops = 1
    const sess = (xff: string) =>
      app.request("http://localhost/session", {
        method: "POST",
        headers: { "x-forwarded-for": xff },
      });

    // The proxy appends the real peer (203.0.113.7) on the right; the client forges the left.
    expect((await sess("1.1.1.1, 203.0.113.7")).status).toBe(200);
    // Same real client, only the forged claim changed → still the same IP → mint throttled.
    expect((await sess("2.2.2.2, 203.0.113.7")).status).toBe(429);
    // A genuinely different real peer is allowed — proving we key on the right hop.
    expect((await sess("2.2.2.2, 198.51.100.9")).status).toBe(200);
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

  it("GET /bounty publishes the current wanted Word from the secondary list", async () => {
    const app = makeApp({ t: 1_700_000_000_000 });
    const res = await app.request("/bounty");
    const body = await json(res);
    expect(["RAVEN", "FALCON", "WILLOW"]).toContain(body.word);
    expect(body.since).toBe(1_700_000_000_000);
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

  it("GET /leaderboard?subject=longest ranks a found Word by its length", async () => {
    const clock = { t: 1_700_000_000_000 };
    const app = makeApp(clock);
    const jwt = await mint(app);
    await app.request(findReq(jwt, { word: realWord, direction: "DD", start }));

    const res = await app.request("/leaderboard?subject=longest&n=10");
    const body = await json(res);
    expect(body.subject).toBe("longest");
    expect(body.entries[0].name).toBe(realWord);
    expect(body.entries[0].score).toBe(realWord.length);
  });
});
