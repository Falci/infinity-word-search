import type { ScoreBreakdown } from "@iws/shared";

/** A scoring receipt anchored to a found Word's start Cell (global coords). */
export interface ReceiptData {
  readonly word: string;
  readonly color: string;
  readonly points: number;
  readonly breakdown: ScoreBreakdown;
  /** Global cell the receipt floats beside (the Word's first letter). */
  readonly cellX: number;
  readonly cellY: number;
  /** Bumped each Find so a back-to-back find restarts the pop-in animation. */
  readonly id: number;
}

interface Row {
  label: string;
  value: string;
  kind?: "penalty" | "bonus";
}

/** The itemized factor stack, shown only for factors that actually moved the points. */
function rows(b: ScoreBreakdown): Row[] {
  const out: Row[] = [{ label: "Word value", value: String(Math.round(b.base)) }];
  if (b.popularityDecay < 0.999) {
    out.push({ label: "Popularity", value: `×${b.popularityDecay.toFixed(2)}`, kind: "penalty" });
  }
  if (b.firstFinderMult > 1) {
    out.push({ label: "🥇 First here", value: `×${b.firstFinderMult}`, kind: "bonus" });
  }
  if (b.dailyMult > 1) {
    out.push({ label: "⭐ Daily", value: `×${b.dailyMult}`, kind: "bonus" });
  }
  if (b.diagonalMult > 1) {
    out.push({ label: "◇ Diagonal", value: `×${b.diagonalMult}`, kind: "bonus" });
  }
  if (b.bountyMult > 1) {
    out.push({ label: "💰 Bounty", value: `×${b.bountyMult}`, kind: "bonus" });
  }
  return out;
}

/** The floating receipt card. Positioning is owned by the caller (it tracks the camera). */
export function Receipt({ data }: { data: ReceiptData }) {
  return (
    <div className="receipt" style={{ ["--word-color" as string]: data.color }}>
      <div className="receipt-word">{data.word}</div>
      <div className="receipt-rows">
        {rows(data.breakdown).map((r) => (
          <div key={r.label} className={`receipt-row ${r.kind ?? ""}`}>
            <span className="receipt-label">{r.label}</span>
            <span className="receipt-value">{r.value}</span>
          </div>
        ))}
      </div>
      <div className="receipt-total">
        <span>Total</span>
        <span className="receipt-points">+{data.points}</span>
      </div>
    </div>
  );
}
