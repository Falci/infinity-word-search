import { useEffect, useState } from "react";
import { randomSpot, type Pos } from "./location";

interface CoordModalProps {
  /** The current position, pre-filled into the fields. */
  value: Pos;
  /** Jump the Grid to a position (also updates the readout + URL hash). */
  onJump: (p: Pos) => void;
  onClose: () => void;
}

/**
 * The "jump to a location" dialog: edit X/Y to teleport anywhere on the eternal Grid, or
 * hit Random Spot to be flung somewhere fresh. Closes after a jump.
 */
export function CoordModal({ value, onJump, onClose }: CoordModalProps) {
  const [x, setX] = useState(String(value.x));
  const [y, setY] = useState(String(value.y));

  // Re-sync the fields if the underlying position changes while open (e.g. a stray pan).
  useEffect(() => {
    setX(String(value.x));
    setY(String(value.y));
  }, [value.x, value.y]);

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function go() {
    const nx = parseInt(x, 10);
    const ny = parseInt(y, 10);
    if (Number.isFinite(nx) && Number.isFinite(ny)) {
      onJump({ x: nx, y: ny });
      onClose();
    }
  }

  function lucky() {
    onJump(randomSpot());
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Jump to a location"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="modal-title">Jump to a location</h2>
        <p className="modal-sub">Every coordinate is a permanent address on the one infinite Grid.</p>
        <div className="coord-fields">
          <label>
            X
            <input
              type="number"
              value={x}
              autoFocus
              onChange={(e) => setX(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && go()}
            />
          </label>
          <label>
            Y
            <input
              type="number"
              value={y}
              onChange={(e) => setY(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && go()}
            />
          </label>
        </div>
        <div className="modal-actions">
          <button className="btn ghost" onClick={lucky}>
            🎲 Random Spot
          </button>
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={go}>
            Go
          </button>
        </div>
      </div>
    </div>
  );
}
