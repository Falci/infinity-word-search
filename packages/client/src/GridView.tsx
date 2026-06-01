import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  generateChunk,
  localIndex,
  lineBetween,
  readRun,
  globalX,
  globalY,
  DIRECTIONS,
  type Cell,
  type Line,
} from "@iws/shared";
import {
  type Camera,
  visibleChunks,
  screenToCell,
  cellToScreen,
  pan,
  zoomAt,
  centerCell,
  centerOn,
} from "./camera";
import { cellKeyXY, lineCells } from "./selection";

export type Mode = "scroll" | "select";

/** Imperative jump exposed to the parent (URL hash / coord modal / Random Spot). */
export interface GridHandle {
  goTo: (x: number, y: number) => void;
}

interface GridViewProps {
  mode: Mode;
  /** Global cell keys of the Player's own Finds, highlighted locally. */
  ownCells: Set<string>;
  /** World Cell to centre on at first mount (from the URL hash). */
  initialCenter: { x: number; y: number };
  onToggleMode: () => void;
  /** A completed, on-axis selection: the Line plus the Word it spells. */
  onSelect: (line: Line, word: string) => void;
  /** Fired when the integer centre Cell changes (drives the HUD readout + URL hash). */
  onPositionChange: (pos: { x: number; y: number }) => void;
}

const DOUBLE_TAP_MS = 280;
const DEFAULT_CELL_PX = 34;

export const GridView = forwardRef<GridHandle, GridViewProps>(function GridView(
  { mode, ownCells, initialCenter, onToggleMode, onSelect, onPositionChange },
  ref,
) {
  const el = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // Null until the viewport is measured, so the camera's first state is already centred
  // on `initialCenter` — no flash at a placeholder origin, no spurious position report.
  const [cam, setCam] = useState<Camera | null>(null);

  // Latest values for the imperative goTo (avoids a stale closure between renders).
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const initial = useRef(initialCenter);

  // Selection-drag endpoints (in select mode).
  const [sel, setSel] = useState<{ start: Cell; current: Cell } | null>(null);
  // Pan / gesture bookkeeping.
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const ro = new ResizeObserver(() => setSize({ w: node.clientWidth, h: node.clientHeight }));
    ro.observe(node);
    setSize({ w: node.clientWidth, h: node.clientHeight });
    return () => ro.disconnect();
  }, []);

  // Once the viewport has a size, place the camera on the initial position.
  useEffect(() => {
    if (cam || size.w === 0 || size.h === 0) return;
    const base: Camera = { camX: 0, camY: 0, cellPx: DEFAULT_CELL_PX };
    setCam(centerOn(base, initial.current.x, initial.current.y, size.w, size.h));
  }, [cam, size]);

  // Report the centre Cell upward whenever it changes.
  const lastReported = useRef("");
  useEffect(() => {
    if (!cam || size.w === 0 || size.h === 0) return;
    const pos = centerCell(cam, size.w, size.h);
    const key = `${pos.x},${pos.y}`;
    if (key !== lastReported.current) {
      lastReported.current = key;
      onPositionChange(pos);
    }
  }, [cam, size, onPositionChange]);

  useImperativeHandle(ref, () => ({
    goTo(x, y) {
      const s = sizeRef.current;
      setCam((c) => centerOn(c ?? { camX: 0, camY: 0, cellPx: DEFAULT_CELL_PX }, x, y, s.w || 1, s.h || 1));
    },
  }), []);

  function localPoint(e: React.PointerEvent): { x: number; y: number } {
    const r = el.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onPointerDown(e: React.PointerEvent) {
    if (!cam) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = localPoint(e);
    drag.current = { x: p.x, y: p.y, moved: false };
    if (mode === "select") {
      const { gx, gy } = screenToCell(p.x, p.y, cam);
      const c = { chunkX: 0, chunkY: 0, localX: gx, localY: gy } as Cell;
      setSel({ start: c, current: c });
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || !cam) return;
    const p = localPoint(e);
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;

    if (mode === "scroll") {
      setCam((c) => (c ? pan(c, dx, dy) : c));
      drag.current = { x: p.x, y: p.y, moved: d.moved };
    } else if (sel) {
      const { gx, gy } = screenToCell(p.x, p.y, cam);
      setSel({ start: sel.start, current: { chunkX: 0, chunkY: 0, localX: gx, localY: gy } as Cell });
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;

    // Double-tap toggles mode (works in either mode for discoverability).
    if (d && !d.moved) {
      const now = Date.now();
      if (now - lastTap.current < DOUBLE_TAP_MS) {
        onToggleMode();
        lastTap.current = 0;
        setSel(null);
        return;
      }
      lastTap.current = now;
    }

    if (mode === "select" && sel) {
      const line = lineBetween(sel.start, sel.current);
      if (line) {
        const word = readRun(line.start, DIRECTIONS[line.direction], line.length);
        onSelect(line, word);
      }
      setSel(null);
    }
  }

  function onWheel(e: React.WheelEvent) {
    const p = localPoint(e as unknown as React.PointerEvent);
    setCam((c) => (c ? zoomAt(c, e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y) : c));
  }

  // Highlighted cells for the in-progress selection.
  const selKeys = new Set<string>();
  if (sel) {
    const line = lineBetween(sel.start, sel.current);
    if (line) for (const k of lineCells(line)) selKeys.add(k);
    else {
      selKeys.add(cellKeyXY(globalX(sel.start), globalY(sel.start)));
      selKeys.add(cellKeyXY(globalX(sel.current), globalY(sel.current)));
    }
  }

  const chunks = cam && size.w > 0 ? visibleChunks(cam, size.w, size.h) : [];

  return (
    <div
      ref={el}
      className={`grid-view ${mode}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
    >
      {cam &&
        chunks.map(({ cx, cy }) => {
          const origin = cellToScreen(cx * 10, cy * 10, cam);
          const data = generateChunk(cx, cy);
          return (
            <div
              key={`${cx},${cy}`}
              className="chunk"
              style={{
                transform: `translate(${origin.x}px, ${origin.y}px)`,
                width: 10 * cam.cellPx,
                height: 10 * cam.cellPx,
                fontSize: Math.floor(cam.cellPx * 0.52),
              }}
            >
              {Array.from({ length: 100 }, (_, i) => {
                const lx = i % 10;
                const ly = Math.floor(i / 10);
                const gx = cx * 10 + lx;
                const gy = cy * 10 + ly;
                const key = cellKeyXY(gx, gy);
                const cls = selKeys.has(key)
                  ? "cell sel"
                  : ownCells.has(key)
                    ? "cell own"
                    : "cell";
                return (
                  <span key={i} className={cls} style={{ width: cam.cellPx, height: cam.cellPx }}>
                    {data[localIndex(lx, ly)]}
                  </span>
                );
              })}
            </div>
          );
        })}
    </div>
  );
});
