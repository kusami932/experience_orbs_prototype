/**
 * Experience Orbs — bowl geometry (D05 §10, §12.2).
 *
 * One normalized coordinate system is shared by rendering and collision:
 *   - x: 0 … 656 (bowl width), y grows downward, rim at y = 0, bowl bottom at y = 246.
 *   - The stage adds 118 units of headroom above the rim for spawning (y = -118 … 246).
 * Pure module: no React, no DOM.
 */

export const BOWL_WIDTH = 656;
export const BOWL_DEPTH = 246;
export const HEADROOM = 118;
/** Exact SVG centerline of the bowl (open U, no closing segment, no fill). */
export const BOWL_PATH = 'M 0 0 C 20 328, 636 328, 656 0';
/** Cubic control points matching BOWL_PATH. */
export const BOWL_CONTROL_POINTS = [
  { x: 0, y: 0 },
  { x: 20, y: 328 },
  { x: 636, y: 328 },
  { x: 656, y: 0 },
] as const;

export const WALL_SEGMENTS = 128;
/** Extra clearance (beyond the radius) between an orb center and the bowl/rim, in logical units. */
export const WALL_CLEARANCE = 3;
/** Extra gap between two orbs (center distance = 2r + ORB_GAP). */
export const ORB_GAP = 1;
/** Spawn height: an orb appears with its center at y = -r - SPAWN_GAP (fully above the rim). */
export const SPAWN_GAP = 12;

/** Normalized stage bounds (bowl + headroom). */
export const STAGE = {
  minY: -HEADROOM,
  maxY: BOWL_DEPTH,
  width: BOWL_WIDTH,
  height: HEADROOM + BOWL_DEPTH,
} as const;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Wall half-plane y <= m·x + b; k = sqrt(1 + m²) converts vertical gap to Euclidean distance. */
export interface WallLine {
  readonly m: number;
  readonly b: number;
  readonly k: number;
}

/** Point on the bowl cubic for t ∈ [0, 1]. */
export function bowlPoint(t: number): Point {
  const u = 1 - t;
  const [p0, p1, p2, p3] = BOWL_CONTROL_POINTS;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

let wallCache: readonly WallLine[] | null = null;
let vertexCache: readonly Point[] | null = null;

/** The 129 sampled vertices (128 segments) of the conservative inscribed polygon. */
export function wallVertices(): readonly Point[] {
  if (!vertexCache) {
    vertexCache = Object.freeze(
      Array.from({ length: WALL_SEGMENTS + 1 }, (_, i) => bowlPoint(i / WALL_SEGMENTS)),
    );
  }
  return vertexCache;
}

/** 128 wall half-planes. Their intersection is a conservative polygon inside the curved bowl. */
export function makeWalls(): readonly WallLine[] {
  if (!wallCache) {
    const p = wallVertices();
    wallCache = Object.freeze(
      p.slice(1).map((q, i) => {
        const a = p[i]!;
        const m = (q.y - a.y) / (q.x - a.x);
        return { m, b: a.y - m * a.x, k: Math.hypot(1, m) };
      }),
    );
  }
  return wallCache;
}

/** Minimum signed distance from a point to the wall lines (positive = inside the bowl). */
export function wallDistance(p: Point): number {
  let min = Infinity;
  for (const l of makeWalls()) {
    const d = (l.m * p.x + l.b - p.y) / l.k;
    if (d < min) min = d;
  }
  return min;
}

/** Spawn center y for an orb of radius r (logical units). */
export function spawnY(r: number): number {
  return -r - SPAWN_GAP;
}

/** CSS px per logical unit for a rendered bowl width in px. */
export function stageScale(bowlWidthPx: number): number {
  return bowlWidthPx / BOWL_WIDTH;
}

/** Position as a fraction of the stage box (0…1), for percentage-based CSS positioning. */
export function toStageFraction(p: Point): { fx: number; fy: number } {
  return { fx: p.x / STAGE.width, fy: (p.y - STAGE.minY) / STAGE.height };
}
