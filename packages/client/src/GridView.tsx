import { useEffect, useRef, useState } from "react";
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
} from "./camera";
import { cellKeyXY, lineCells } from "./selection";

export type Mode = "scroll" | "select";

interface GridViewProps {
  mode: Mode;
  /** Global cell keys of the Player's own Finds, highlighted locally. */
  ownCells: Set<string>;
  onToggleMode: () => void;
  /** A completed, on-axis selection: the Line plus the Word it spells. */
  onSelect: (line: Line, word: string) => void;
}

const DOUBLE_TAP_MS = 280;

export function GridView({ mode, ownCells, onToggleMode, onSelect }: GridViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cam, setCam] = useState<Camera>({ camX: -5, camY: -5, cellPx: 34 });

  // Selection-drag endpoints (in select mode).
  const [sel, setSel] = useState<{ start: Cell; current: Cell } | null>(null);
  // Pan / gesture bookkeeping.
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  function localPoint(e: React.PointerEvent): { x: number; y: number } {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onPointerDown(e: React.PointerEvent) {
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
    if (!d) return;
    const p = localPoint(e);
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;

    if (mode === "scroll") {
      setCam((c) => pan(c, dx, dy));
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
    setCam((c) => zoomAt(c, e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y));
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

  const chunks = size.w > 0 ? visibleChunks(cam, size.w, size.h) : [];

  return (
    <div
      ref={ref}
      className={`grid-view ${mode}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
    >
      {chunks.map(({ cx, cy }) => {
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
}
