import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  bountyEstimate,
  validateFind,
  globalX,
  globalY,
  MIN_FIND_LENGTH,
  type BountyResponse,
  type Line,
  type WordList,
} from "@iws/shared";
import { GridView, type GridHandle, type Mode, type Pulse } from "./GridView";
import { CoordModal } from "./CoordModal";
import { HelpModal } from "./HelpModal";
import { SidePanel } from "./SidePanel";
import type { Ranks } from "./GlobalRanks";
import { CountUp } from "./CountUp";
import type { ReceiptData } from "./Receipt";
import {
  mintSession,
  submitFind,
  fetchDaily,
  fetchBounty,
  fetchLeaderboard,
} from "./api";
import { loadWordList } from "./wordlist";
import {
  loadJwt,
  saveJwt,
  loadFoundWords,
  saveFoundWords,
  loadHelpSeen,
  saveHelpSeen,
} from "./storage";
import {
  cellColorsFrom,
  colorForIndex,
  foundWordSet,
  type FoundWord,
  type FoundSort,
} from "./found";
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

  // The Player's own Finds — the one model behind the highlights, the panel, and the
  // client-side per-Word guard (ADR-0014). Persisted browser-side; reset on storage clear.
  const [found, setFound] = useState<FoundWord[]>(() => loadFoundWords());
  const cellColors = useMemo(() => cellColorsFrom(found), [found]);
  const foundSet = useMemo(() => foundWordSet(found), [found]);

  // The server is the source of truth for Score, but there is no /me endpoint, so on reload
  // we seed the readout from the sum of our own stored Finds until the next Find refreshes it.
  const [score, setScore] = useState(() => found.reduce((s, f) => s + f.points, 0));

  const [daily, setDaily] = useState<string[]>([]);
  const [bounty, setBounty] = useState<BountyResponse | null>(null);
  // Re-renders on a slow tick so the wanted Bounty's value climbs visibly over time.
  const [, setTick] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);

  // Scoring receipt floated beside the last Find, and a "look here" pulse from a panel pin.
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const receiptTimer = useRef<number | undefined>(undefined);
  const pulseTimer = useRef<number | undefined>(undefined);

  // Side panel: sort order, and the drawer's open state on narrow screens.
  const [sort, setSort] = useState<FoundSort>("recent");
  const [panelOpen, setPanelOpen] = useState(false);

  // The welcome/help dialog: auto-opens on a first-ever visit, reopenable from the header.
  const [helpOpen, setHelpOpen] = useState(() => !loadHelpSeen());

  // Global, cross-Player leaderboards (most-found + longest Words), top 10 each.
  const [ranks, setRanks] = useState<Ranks | null>(null);

  const refreshBounty = useCallback(() => {
    fetchBounty()
      .then(setBounty)
      .catch(() => {});
  }, []);

  const refreshRanks = useCallback(() => {
    Promise.all([
      fetchLeaderboard("word", "all", 10),
      fetchLeaderboard("longest", "all", 10),
    ])
      .then(([common, longest]) =>
        setRanks({ common: common.entries, longest: longest.entries }),
      )
      .catch(() => {});
  }, []);

  const closeHelp = useCallback(() => {
    setHelpOpen(false);
    saveHelpSeen();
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

  // Recenter on a pinned Find and pulse it, so a tapped panel row is easy to spot.
  const pinFind = useCallback(
    (f: FoundWord) => {
      const x = globalX(f.start);
      const y = globalY(f.start);
      jumpTo({ x, y });
      setPulse({ x, y, key: Date.now() });
      window.clearTimeout(pulseTimer.current);
      pulseTimer.current = window.setTimeout(() => setPulse(null), 1100);
      setPanelOpen(false); // close the drawer after a jump on narrow screens
    },
    [jumpTo],
  );

  // Honour the browser back/forward and manual hash edits.
  useEffect(() => {
    function onHash() {
      const p = readPosFromUrl();
      if (p) jumpTo(p);
    }
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [jumpTo]);

  useEffect(
    () => () => {
      window.clearTimeout(receiptTimer.current);
      window.clearTimeout(pulseTimer.current);
    },
    [],
  );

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

  // Load the global leaderboards once at startup; each accepted Find refreshes them.
  useEffect(() => {
    refreshRanks();
  }, [refreshRanks]);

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

  function showReceipt(data: ReceiptData) {
    setReceipt(data);
    window.clearTimeout(receiptTimer.current);
    receiptTimer.current = window.setTimeout(() => setReceipt(null), 4000);
  }

  async function handleSelect(line: Line, word: string) {
    if (!jwt.current) return;
    const claim = { word, direction: line.direction, start: line.start };

    // Client-side per-Word guard (ADR-0014): a Word already in our own found-set is spent —
    // block the re-submit before a round-trip, mirroring the local Word List check. A UX
    // guard only; the server's found-Word set is the authoritative backstop.
    if (foundSet.has(word.toUpperCase())) {
      flash({ text: `Already found: ${word}`, kind: "bad" });
      return;
    }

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
        const fw: FoundWord = {
          word: word.toUpperCase(),
          start: line.start,
          direction: line.direction,
          length: line.length,
          color: colorForIndex(found.length),
          points: res.points,
          foundAt: Date.now(),
        };
        const next = [...found, fw];
        setFound(next);
        saveFoundWords(next);
        refreshRanks(); // this Find shifts the global tallies



        if (res.breakdown) {
          showReceipt({
            word: fw.word,
            color: fw.color,
            points: res.points,
            breakdown: res.breakdown,
            cellX: globalX(line.start),
            cellY: globalY(line.start),
            id: fw.foundAt,
          });
        }

        // A claimed Bounty rotates the global target — surface it and refresh the poster.
        if (res.bountyHit) {
          flash({ text: `💰 BOUNTY claimed!  ${word} +${res.points}`, kind: "good" });
          refreshBounty();
        } else if (res.dailyHit) {
          flash({ text: `⭐ Daily word!  ${word} +${res.points}`, kind: "good" });
        }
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
        <div className="score">
          Score <CountUp value={score} />
        </div>
        <button
          className="help-btn"
          onClick={() => setHelpOpen(true)}
          title="How to play"
          aria-label="How to play"
        >
          ?
        </button>
        <button
          className={`mode-btn ${mode}`}
          onClick={() => setMode((m) => (m === "scroll" ? "select" : "scroll"))}
        >
          {mode === "scroll" ? "✋ Pan" : "✏️ Select"}
        </button>
        <button
          className="panel-toggle"
          onClick={() => setPanelOpen((o) => !o)}
          title="Found words"
          aria-label="Toggle found-words panel"
        >
          ☰ {found.length}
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
          cellColors={cellColors}
          initialCenter={position}
          receipt={receipt}
          pulse={pulse}
          onToggleMode={() => setMode((m) => (m === "scroll" ? "select" : "scroll"))}
          onSelect={handleSelect}
          onPositionChange={handlePositionChange}
        />
      ) : (
        <div className="loading">Starting a session…</div>
      )}

      <SidePanel
        found={found}
        score={score}
        sort={sort}
        onSortChange={setSort}
        onPin={pinFind}
        ranks={ranks}
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
      />

      {coordOpen && (
        <CoordModal value={position} onJump={jumpTo} onClose={() => setCoordOpen(false)} />
      )}

      {helpOpen && <HelpModal onClose={closeHelp} />}

      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}

      <div className="hint">
        {mode === "scroll"
          ? "Drag to pan · scroll to zoom · double-tap to start selecting"
          : "Drag along a line to claim a word · right-drag to pan · double-tap to pan"}
      </div>
    </div>
  );
}
