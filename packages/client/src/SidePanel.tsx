import { CountUp } from "./CountUp";
import { sortFound, type FoundWord, type FoundSort } from "./found";

interface SidePanelProps {
  found: readonly FoundWord[];
  score: number;
  sort: FoundSort;
  onSortChange: (sort: FoundSort) => void;
  /** Recenter the Grid on this Find and pulse it. */
  onPin: (f: FoundWord) => void;
  /** Drawer open state (only meaningful on narrow screens; docked panels ignore it). */
  open: boolean;
  onClose: () => void;
}

const SORTS: { key: FoundSort; label: string }[] = [
  { key: "recent", label: "Recent" },
  { key: "length", label: "Length" },
  { key: "points", label: "Points" },
];

/** A stable key for a Find — its Occurrence (start cell + direction) is unique. */
function foundKey(f: FoundWord): string {
  return `${f.start.chunkX},${f.start.chunkY},${f.start.localX},${f.start.localY},${f.direction}`;
}

export function SidePanel({
  found,
  score,
  sort,
  onSortChange,
  onPin,
  open,
  onClose,
}: SidePanelProps) {
  const rows = sortFound(found, sort);

  return (
    <aside className={`panel ${open ? "open" : ""}`} aria-label="Found words">
      <div className="panel-head">
        <div className="panel-score">
          <span className="panel-score-label">Score</span>
          <span className="panel-score-val">
            <CountUp value={score} />
          </span>
        </div>
        <button className="panel-close" onClick={onClose} aria-label="Close panel">
          ✕
        </button>
      </div>

      <div className="panel-sorts" role="tablist" aria-label="Sort found words">
        {SORTS.map((s) => (
          <button
            key={s.key}
            role="tab"
            aria-selected={sort === s.key}
            className={`panel-sort ${sort === s.key ? "active" : ""}`}
            onClick={() => onSortChange(s.key)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="panel-list">
        {rows.length === 0 ? (
          <div className="panel-empty">
            No words yet. Switch to ✏️ Select and drag across a word to claim it.
          </div>
        ) : (
          rows.map((f) => (
            <div key={foundKey(f)} className="panel-row">
              <span className="panel-swatch" style={{ background: f.color }} />
              <span className="panel-word">{f.word}</span>
              <span className="panel-len">{f.length}</span>
              <span className="panel-pts">+{f.points}</span>
              <button
                className="panel-pin"
                onClick={() => onPin(f)}
                title={`Jump to ${f.word}`}
                aria-label={`Jump to ${f.word}`}
              >
                📍
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
