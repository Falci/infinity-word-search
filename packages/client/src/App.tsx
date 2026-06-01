import { useCallback, useEffect, useRef, useState } from "react";
import {
  bountyEstimate,
  validateFind,
  MIN_FIND_LENGTH,
  type BountyResponse,
  type Line,
  type WordList,
} from "@iws/shared";
import { GridView, type GridHandle, type Mode } from "./GridView";
import { CoordModal } from "./CoordModal";
import { mintSession, submitFind, fetchDaily, fetchBounty } from "./api";
import { loadWordList } from "./wordlist";
import {
  loadJwt,
  saveJwt,
  loadOwnFindCells,
  saveOwnFindCells,
} from "./storage";
import { lineCells } from "./selection";
import { readPosFromUrl, writePosToUrl, type Pos } from "./location";

interface Toast {
  text: string;
  kind: "good" | "bad";
}

export function App() {
  const jwt = useRef<string | null>(loadJwt());
  // The Word List for local pre-Validation — the same artifact the server uses (ADR-0005),
  // fetched once at startup. Null until it arrives; Finds defer to the server until then.
  const wordList = useRef<WordList | null>(null);
  const [ready, setReady] = useState(jwt.current !== null);
  const [mode, setMode] = useState<Mode>("scroll");
  const [score, setScore] = useState(0);
  const [daily, setDaily] = useState<string[]>([]);
  const [bounty, setBounty] = useState<BountyResponse | null>(null);
  // Re-renders on a slow tick so the wanted Bounty's value climbs visibly over time.
  const [, setTick] = useState(0);
  const [ownCells, setOwnCells] = useState<Set<string>>(() => loadOwnFindCells());
  const [toast, setToast] = useState<Toast | null>(null);

  const refreshBounty = useCallback(() => {
    fetchBounty()
      .then(setBounty)
      .catch(() => {});
  }, []);

  // Where the viewport is centred, mirrored to the URL hash and the coord readout.
  const grid = useRef<GridHandle>(null);
  const [position, setPosition] = useState<Pos>(() => readPosFromUrl() ?? { x: 0, y: 0 });
  const [coordOpen, setCoordOpen] = useState(false);

  // GridView reports its centre as the Player pans; reflect it into state + the URL.
  const handlePositionChange = useCallback((pos: Pos) => {
    setPosition(pos);
    writePosToUrl(pos);
  }, []);

  // Teleport the Grid (coord modal "Go", Random Spot, or a hash typed into the URL).
  const jumpTo = useCallback((pos: Pos) => {
    setPosition(pos);
    writePosToUrl(pos);
    grid.current?.goTo(pos.x, pos.y);
  }, []);

  // Honour the browser back/forward and manual hash edits.
  useEffect(() => {
    function onHash() {
      const p = readPosFromUrl();
      if (p) jumpTo(p);
    }
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [jumpTo]);

  // Ensure a session exists (mint one if there's no JWT yet).
  useEffect(() => {
    if (jwt.current) return;
    mintSession()
      .then((s) => {
        jwt.current = s.jwt;
        saveJwt(s.jwt);
        setReady(true);
      })
      .catch(() => setToast({ text: "Could not start a session", kind: "bad" }));
  }, []);

  useEffect(() => {
    fetchDaily()
      .then((d) => setDaily([...d.words]))
      .catch(() => {});
  }, []);

  // Fetch the Word List for local pre-Validation. Best-effort: on failure the local
  // lexical gate just stays off and the server remains the backstop.
  useEffect(() => {
    loadWordList()
      .then((wl) => {
        wordList.current = wl;
      })
      .catch(() => {});
  }, []);

  // The public "most wanted" Bounty: load it, poll for other Players' claims, and tick
  // a clock so its time-scaled value rises on screen between polls.
  useEffect(() => {
    refreshBounty();
    const poll = setInterval(refreshBounty, 30_000);
    const tick = setInterval(() => setTick((t) => t + 1), 5_000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refreshBounty]);

  function flash(t: Toast) {
    setToast(t);
    setTimeout(() => setToast(null), 2200);
  }

  async function handleSelect(line: Line, word: string) {
    if (!jwt.current) return;
    const claim = { word, direction: line.direction, start: line.start };
    // Validate locally before spending a network round-trip (and a rate-limit slot) on a
    // Find the server would only reject. The Word is read off the Grid, so the geometric
    // check is satisfied by construction; the real filter here is lexical (Word ∈ Word
    // List). The server re-validates regardless (ADR-0002) — this is a UX/efficiency
    // guard, never the source of truth, so until the Word List has loaded we defer to it.
    const wl = wordList.current;
    if (wl && !validateFind(claim, wl).valid) {
      flash({
        text:
          word.length < MIN_FIND_LENGTH
            ? "Too short — 3+ letters"
            : `Not a word: ${word}`,
        kind: "bad",
      });
      return;
    }
    try {
      const res = await submitFind(jwt.current, claim);
      // The JWT is an immutable bearer id (ADR-0012) — nothing to store back; the Score
      // comes back authoritatively from the server.

      if (res.accepted) {
        setScore(res.allTimeScore);
        const next = new Set(ownCells);
        for (const k of lineCells(line)) next.add(k);
        setOwnCells(next);
        saveOwnFindCells(next);
        const bits = [`${word} +${res.points}`];
        if (res.bountyHit) {
          bits.push("💰 BOUNTY!");
          refreshBounty(); // the wanted Word just rotated globally
        }
        if (res.dailyHit) bits.push("⭐ Daily");
        if (res.occurrenceCount === 1) bits.push("🥇 first here");
        else bits.push(`#${res.occurrenceCount} here`);
        flash({ text: bits.join("  ·  "), kind: "good" });
      } else {
        const why =
          res.reason === "duplicate"
            ? "Already found"
            : res.reason === "rate_limited"
              ? "Slow down a moment"
              : `Not a word: ${word}`;
        flash({ text: why, kind: "bad" });
      }
    } catch {
      flash({ text: "Network error", kind: "bad" });
    }
  }

  return (
    <div className="app">
      <header className="hud">
        <div className="brand">∞ Word Search</div>
        <button
          className="coord"
          onClick={() => setCoordOpen(true)}
          title="Jump to a location"
        >
          <span className="coord-axis">X</span>
          <span className="coord-val">{position.x}</span>
          <span className="coord-axis">Y</span>
          <span className="coord-val">{position.y}</span>
        </button>
        <div className="score">Score {score}</div>
        <button
          className={`mode-btn ${mode}`}
          onClick={() => setMode((m) => (m === "scroll" ? "select" : "scroll"))}
        >
          {mode === "scroll" ? "✋ Pan" : "✏️ Select"}
        </button>
      </header>

      {bounty?.word && (
        <div
          className="bounty"
          title="Find this Word anywhere on the Grid to claim the Bounty — the longer it goes unfound, the more it pays"
        >
          <span className="bounty-tag">💰 MOST WANTED</span>
          <span className="bounty-word">{bounty.word}</span>
          <span className="bounty-points">
            ≈ {bountyEstimate(bounty.word, Math.max(0, Date.now() - bounty.since) / 3_600_000)} pts
          </span>
        </div>
      )}

      {daily.length > 0 && (
        <div className="daily" title="Find these for a bonus today">
          ⭐ {daily.join(" · ")}
        </div>
      )}

      {ready ? (
        <GridView
          ref={grid}
          mode={mode}
          ownCells={ownCells}
          initialCenter={position}
          onToggleMode={() => setMode((m) => (m === "scroll" ? "select" : "scroll"))}
          onSelect={handleSelect}
          onPositionChange={handlePositionChange}
        />
      ) : (
        <div className="loading">Starting a session…</div>
      )}

      {coordOpen && (
        <CoordModal value={position} onJump={jumpTo} onClose={() => setCoordOpen(false)} />
      )}

      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}

      <div className="hint">
        {mode === "scroll"
          ? "Drag to pan · scroll to zoom · double-tap to start selecting"
          : "Drag along a line to claim a word · double-tap to pan"}
      </div>
    </div>
  );
}
