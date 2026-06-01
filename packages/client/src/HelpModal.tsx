import { useEffect } from "react";

interface HelpModalProps {
  onClose: () => void;
}

/**
 * The welcome / how-to-play dialog. Auto-opens on a Player's first visit and is
 * reopenable any time from the header "?" button. Covers the four things a newcomer
 * needs: what counts as a Word, the eight reading Directions, the two kinds of special
 * Words (Daily + Bounty), and a one-line model of how points are earned.
 */
export function HelpModal({ onClose }: HelpModalProps) {
  // Close on Escape, matching the other dialogs (CoordModal).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal help"
        role="dialog"
        aria-modal="true"
        aria-label="How to play"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="modal-title">∞ Welcome to Word Search</h2>
        <p className="modal-sub">
          One endless grid of letters, shared by everyone. Hunt for real words and claim
          them before anyone else does.
        </p>

        <ul className="help-facts">
          <li>
            <span className="help-icon">📖</span>
            <span>
              <strong>Any English word counts.</strong> If it's in the dictionary and
              3+ letters long, it scores — no list to memorise.
            </span>
          </li>
          <li>
            <span className="help-icon">🧭</span>
            <span>
              <strong>Words run in all eight directions</strong> — horizontal, vertical
              and both diagonals, read forwards <em>or</em> backwards.
            </span>
          </li>
          <li>
            <span className="help-icon">⭐</span>
            <span>
              <strong>Daily Words</strong> are a fresh set of ~10 special words each day,
              shown up top. Find any of them for a bonus.
            </span>
          </li>
          <li>
            <span className="help-icon">💰</span>
            <span>
              <strong>Most Wanted</strong> is one global bounty word. Its payout climbs
              the longer it goes unclaimed — the first finder anywhere takes it all, then
              a new one is posted.
            </span>
          </li>
          <li>
            <span className="help-icon">🏆</span>
            <span>
              <strong>Points</strong> grow with a word's length and rarity. Common words
              pay less the more they're found, and diagonals, first finds, Daily Words and
              the Bounty all pay extra.
            </span>
          </li>
        </ul>

        <div className="modal-actions">
          <span className="spacer" />
          <button className="btn primary" onClick={onClose}>
            Let's play
          </button>
        </div>
      </div>
    </div>
  );
}
