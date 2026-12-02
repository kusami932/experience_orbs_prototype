/**
 * Experience Orbs — deterministic "deepest accessible placement" packing (D05 §12).
 *
 * Orbs are inserted one at a time in collection order. Each falls vertically at a
 * candidate integer x; its landing y is the first contact with either the bowl wall
 * (half-plane approximation) or a previously placed orb (upper contact root). The
 * deepest landing wins; ties prefer the x closest to the center, then the smaller x.
 * No randomness. Pure module.
 */
import {
  BOWL_WIDTH,
  ORB_GAP,
  WALL_CLEARANCE,
  makeWalls,
  spawnY,
  wallDistance,
  type Point,
} from './bowlGeometry';

/** Radius tiers in logical units, tried from largest to smallest (D05 §12.1). */
export const RADII = [47, 44, 42, 40, 38, 36, 34, 32, 30] as const;
export type RadiusTier = (typeof RADII)[number];

const CENTER_X = BOWL_WIDTH / 2;

interface FloorSlot {
  readonly x: number;
  readonly y: number;
}

interface RadiusCache {
  readonly floor: readonly FloorSlot[];
  /** Greedy placements computed so far; a prefix of every longer sequence. */
  readonly placed: Point[];
  /** Set once a placement failed: no sequence at this radius can exceed this length. */
  capacity: number | null;
}

const caches = new Map<number, RadiusCache>();

function getCache(r: number): RadiusCache {
  let c = caches.get(r);
  if (!c) {
    const walls = makeWalls();
    const clearance = r + WALL_CLEARANCE;
    const floor: FloorSlot[] = [];
    for (let x = Math.ceil(clearance); x <= Math.floor(BOWL_WIDTH - clearance); x++) {
      let y = Infinity;
      for (const l of walls) {
        const v = l.m * x + l.b - clearance * l.k;
        if (v < y) y = v;
      }
      floor.push({ x, y });
    }
    c = { floor, placed: [], capacity: null };
    caches.set(r, c);
  }
  return c;
}

/** Choose the next placement given already-placed orbs (D05 reference algorithm). */
function placeNext(floor: readonly FloorSlot[], placed: readonly Point[], r: number): Point | undefined {
  const clearance = r + WALL_CLEARANCE;
  const separation = 2 * r + ORB_GAP;
  const sep2 = separation * separation;
  let best: Point | undefined;
  let bestScore = -Infinity;
  for (const slot of floor) {
    const x = slot.x;
    let y = slot.y;
    for (const p of placed) {
      const dx = Math.abs(x - p.x);
      if (dx < separation) {
        const contact = p.y - Math.sqrt(Math.max(0, sep2 - dx * dx));
        if (contact < y) y = contact;
      }
    }
    if (y < clearance) continue; // center must stay fully below the rim
    const score = Math.round(y * 1e6);
    if (
      !best ||
      score > bestScore ||
      (score === bestScore &&
        (Math.abs(x - CENTER_X) < Math.abs(best.x - CENTER_X) ||
          (Math.abs(x - CENTER_X) === Math.abs(best.x - CENTER_X) && x < best.x)))
    ) {
      best = { x, y };
      bestScore = score;
    }
  }
  return best;
}

/**
 * Place `count` orbs of radius r. Returns fewer points than requested when the bowl is full
 * at this radius. Results are cached as a growing greedy prefix (placement i never depends
 * on later orbs), so repeated calls are O(1) after the first.
 */
export function packAtRadius(count: number, r: number): readonly Point[] {
  const c = getCache(r);
  while (c.placed.length < count && c.capacity === null) {
    const next = placeNext(c.floor, c.placed, r);
    if (!next) {
      c.capacity = c.placed.length;
      break;
    }
    c.placed.push(next);
  }
  return c.placed.slice(0, count);
}

/** Largest radius tier at which `count` orbs fit, or null if none (D05 §12.1). */
export function chooseRadius(count: number): { radius: RadiusTier; points: readonly Point[] } | null {
  for (const radius of RADII) {
    const points = packAtRadius(count, radius);
    if (points.length === count) return { radius, points };
  }
  return null;
}

/** Clears all memoized packing (used by performance measurements and tests). */
export function clearPackingCache(): void {
  caches.clear();
}

export interface LayoutCheck {
  readonly ok: boolean;
  /** min over pairs of (center distance − (2r + gap)); ≥ 0 required. */
  readonly minPairSlack: number;
  /** min over orbs of (wall distance − (r + clearance)); ≥ 0 required. */
  readonly minWallSlack: number;
  /** min over orbs of (y − (r + clearance)); ≥ 0 required (center below rim). */
  readonly minRimSlack: number;
  /** min over (later, earlier) pairs of the closest approach along the vertical fall path from spawn. */
  readonly minSweepSlack: number;
  readonly violations: readonly string[];
}

export const GEOMETRY_TOLERANCE = 1e-6;

/**
 * Independent invariant check of a placement sequence. Order matters for the sweep test:
 * orb i falls from its spawn point while orbs 0…i-1 are already settled.
 */
export function verifyPlacement(points: readonly Point[], r: number, tol = GEOMETRY_TOLERANCE): LayoutCheck {
  const separation = 2 * r + ORB_GAP;
  const clearance = r + WALL_CLEARANCE;
  const spawn = spawnY(r);
  let minPairSlack = Infinity;
  let minWallSlack = Infinity;
  let minRimSlack = Infinity;
  let minSweepSlack = Infinity;
  const violations: string[] = [];
  points.forEach((p, i) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) violations.push(`orb ${i}: non-finite position`);
    const wall = wallDistance(p) - clearance;
    const rim = p.y - clearance;
    minWallSlack = Math.min(minWallSlack, wall);
    minRimSlack = Math.min(minRimSlack, rim);
    if (wall < -tol) violations.push(`orb ${i}: wall clearance ${wall.toFixed(4)}`);
    if (rim < -tol) violations.push(`orb ${i}: rim clearance ${rim.toFixed(4)}`);
    // Distance to each wall line is linear in y at fixed x, so checking the spawn and the
    // landing point covers the whole vertical fall path against the bowl.
    const spawnWall = wallDistance({ x: p.x, y: spawn }) - clearance;
    if (spawnWall < -tol) violations.push(`orb ${i}: fall path leaves bowl ${spawnWall.toFixed(4)}`);
    for (let j = 0; j < i; j++) {
      const q = points[j]!;
      const pair = Math.hypot(p.x - q.x, p.y - q.y) - separation;
      minPairSlack = Math.min(minPairSlack, pair);
      if (pair < -tol) violations.push(`orbs ${j}/${i}: overlap ${pair.toFixed(4)}`);
      // Vertical fall of orb i at fixed x from spawn down to p.y; closest approach to q.
      const yClosest = Math.max(spawn, Math.min(p.y, q.y));
      const sweep = Math.hypot(p.x - q.x, yClosest - q.y) - separation;
      minSweepSlack = Math.min(minSweepSlack, sweep);
      if (sweep < -tol) violations.push(`orb ${i} path crosses orb ${j}: ${sweep.toFixed(4)}`);
    }
  });
  return {
    ok: violations.length === 0,
    minPairSlack,
    minWallSlack,
    minRimSlack,
    minSweepSlack,
    violations,
  };
}
