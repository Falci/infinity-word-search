import { useEffect, useRef, useState } from "react";
import type { Line } from "@iws/shared";
import { GridView, type Mode } from "./GridView";
import { mintSession, submitFind, fetchDaily } from "./api";
import {
  loadJwt,
  saveJwt,
  loadOwnFindCells,
  saveOwnFindCells,
} from "./storage";
import { lineCells } from "./selection";

interface Toast {
  text: string;
  kind: "good" | "bad";
}

export function App() {
  const jwt = useRef<string | null>(loadJwt());
  const [ready, setReady] = useState(jwt.current !== null);
  const [mode, setMode] = useState<Mode>("scroll");
  const [score, setScore] = useState(0);
  const [daily, setDaily] = useState<string[]>([]);
  const [ownCells, setOwnCells] = useState<Set<string>>(() => loadOwnFindCells());
  const [toast, setToast] = useState<Toast | null>(null);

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

  function flash(t: Toast) {
    setToast(t);
    setTimeout(() => setToast(null), 2200);
  }

  async function handleSelect(line: Line, word: string) {
    if (!jwt.current) return;
    if (word.length < 3) {
      flash({ text: "Too short — 3+ letters", kind: "bad" });
      return;
    }
    try {
      const res = await submitFind(jwt.current, {
        word,
        direction: line.direction,
        start: line.start,
      });
      jwt.current = res.jwt;
      saveJwt(res.jwt);

      if (res.accepted) {
        setScore((s) => s + res.points);
        const next = new Set(ownCells);
        for (const k of lineCells(line)) next.add(k);
        setOwnCells(next);
        saveOwnFindCells(next);
        const bits = [`${word} +${res.points}`];
        if (res.bountyHit) bits.push("💰 BOUNTY!");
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
        <div className="score">Score {score}</div>
        <button
          className={`mode-btn ${mode}`}
          onClick={() => setMode((m) => (m === "scroll" ? "select" : "scroll"))}
        >
          {mode === "scroll" ? "✋ Pan" : "✏️ Select"}
        </button>
      </header>

      {daily.length > 0 && (
        <div className="daily" title="Find these for a bonus today">
          ⭐ {daily.join(" · ")}
        </div>
      )}

      {ready ? (
        <GridView
          mode={mode}
          ownCells={ownCells}
          onToggleMode={() => setMode((m) => (m === "scroll" ? "select" : "scroll"))}
          onSelect={handleSelect}
        />
      ) : (
        <div className="loading">Starting a session…</div>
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
