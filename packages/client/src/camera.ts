import { CHUNK_SIZE } from "@iws/shared";

/**
 * The camera for hand-rolled chunk virtualization (ADR-0004). `camX`/`camY` are the
 * world cell-coordinate at the viewport's top-left (floats, may be negative);
 * `cellPx` is the on-screen size of one Cell. We render only the Chunks that
 * intersect the viewport, each as positioned DOM.
 */
export interface Camera {
  readonly camX: number;
  readonly camY: number;
  readonly cellPx: number;
}

export interface ChunkCoord {
  readonly cx: number;
  readonly cy: number;
}

const MARGIN_CHUNKS = 1; // render one extra ring so panning never shows blank edges

export function cellToScreen(gx: number, gy: number, cam: Camera): { x: number; y: number } {
  return { x: (gx - cam.camX) * cam.cellPx, y: (gy - cam.camY) * cam.cellPx };
}

export function screenToCell(px: number, py: number, cam: Camera): { gx: number; gy: number } {
  return {
    gx: Math.floor(cam.camX + px / cam.cellPx),
    gy: Math.floor(cam.camY + py / cam.cellPx),
  };
}

/** The Chunk Coordinates intersecting the viewport, plus a one-chunk margin. */
export function visibleChunks(cam: Camera, viewportW: number, viewportH: number): ChunkCoord[] {
  const leftCell = cam.camX;
  const topCell = cam.camY;
  const rightCell = cam.camX + viewportW / cam.cellPx;
  const bottomCell = cam.camY + viewportH / cam.cellPx;

  const cxMin = Math.floor(leftCell / CHUNK_SIZE) - MARGIN_CHUNKS;
  const cxMax = Math.floor(rightCell / CHUNK_SIZE) + MARGIN_CHUNKS;
  const cyMin = Math.floor(topCell / CHUNK_SIZE) - MARGIN_CHUNKS;
  const cyMax = Math.floor(bottomCell / CHUNK_SIZE) + MARGIN_CHUNKS;

  const out: ChunkCoord[] = [];
  for (let cy = cyMin; cy <= cyMax; cy++) {
    for (let cx = cxMin; cx <= cxMax; cx++) out.push({ cx, cy });
  }
  return out;
}

/** The integer world Cell at the centre of the viewport — the Player's "you are here". */
export function centerCell(cam: Camera, viewportW: number, viewportH: number): { x: number; y: number } {
  const { gx, gy } = screenToCell(viewportW / 2, viewportH / 2, cam);
  return { x: gx, y: gy };
}

/** A camera (same zoom) whose viewport centre sits on world Cell `(x, y)`. */
export function centerOn(
  cam: Camera,
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
): Camera {
  return {
    ...cam,
    camX: x + 0.5 - viewportW / cam.cellPx / 2,
    camY: y + 0.5 - viewportH / cam.cellPx / 2,
  };
}

/** Pan by a pixel drag delta (camera moves opposite the drag). */
export function pan(cam: Camera, dxPx: number, dyPx: number): Camera {
  return { ...cam, camX: cam.camX - dxPx / cam.cellPx, camY: cam.camY - dyPx / cam.cellPx };
}

export const MIN_CELL_PX = 18;
export const MAX_CELL_PX = 64;

/** Discrete zoom centred on a screen anchor, keeping that point stationary. */
export function zoomAt(cam: Camera, factor: number, anchorPx: number, anchorPy: number): Camera {
  const nextPx = Math.max(MIN_CELL_PX, Math.min(MAX_CELL_PX, cam.cellPx * factor));
  if (nextPx === cam.cellPx) return cam;
  // Keep the world cell under the anchor fixed on screen.
  const worldX = cam.camX + anchorPx / cam.cellPx;
  const worldY = cam.camY + anchorPy / cam.cellPx;
  return {
    cellPx: nextPx,
    camX: worldX - anchorPx / nextPx,
    camY: worldY - anchorPy / nextPx,
  };
}
