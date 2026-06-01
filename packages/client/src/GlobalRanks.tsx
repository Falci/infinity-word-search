import { useState } from "react";
import type { LeaderboardEntry } from "@iws/shared";

export interface Ranks {
  /** Most-found Words across the whole Grid (Word Popularity), all-time. */
  readonly common: readonly LeaderboardEntry[];
  /** The longest distinct Words anyone has found, ranked by length. */
  readonly longest: readonly LeaderboardEntry[];
}

interface GlobalRanksProps {
  ranks: Ranks | null;
}

type View = "common" | "longest";

/**
 * Global, cross-Player leaderboards shown in the side panel: the most-found Words and
 * the longest Words found anywhere on the Grid (top 10 each). A small toggle switches
 * between the two; the right-hand figure is a find count for "common" and a letter
 * count for "longest".
 */
export function GlobalRanks({ ranks }: GlobalRanksProps) {
  const [view, setView] = useState<View>("common");
  const entries = ranks ? (view === "common" ? ranks.common : ranks.longest) : [];

  return (
    <section className="ranks" aria-label="Global rankings">
      <div className="ranks-head">
        <span className="ranks-title">Global ranks</span>
        <div className="ranks-tabs" role="tablist" aria-label="Ranking">
          <button
            role="tab"
            aria-selected={view === "common"}
            className={`ranks-tab ${view === "common" ? "active" : ""}`}
            onClick={() => setView("common")}
          >
            Most found
          </button>
          <button
            role="tab"
            aria-selected={view === "longest"}
            className={`ranks-tab ${view === "longest" ? "active" : ""}`}
            onClick={() => setView("longest")}
          >
            Longest
          </button>
        </div>
      </div>

      <ol className="ranks-list">
        {entries.length === 0 ? (
          <li className="ranks-empty">
            {ranks ? "No words found yet." : "Loading…"}
          </li>
        ) : (
          entries.map((e, i) => (
            <li key={`${e.name}|${i}`} className="ranks-row">
              <span className="ranks-pos">{i + 1}</span>
              <span className="ranks-word">{e.name}</span>
              <span className="ranks-metric">
                {view === "common" ? `${e.score}×` : `${e.score} letters`}
              </span>
            </li>
          ))
        )}
      </ol>
    </section>
  );
}
