import { describe, expect, it } from 'vitest';
import {
  BOWL_DEPTH,
  BOWL_WIDTH,
  STAGE,
  WALL_SEGMENTS,
  bowlPoint,
  makeWalls,
  stageScale,
  toStageFraction,
  wallDistance,
  wallVertices,
} from '../../src/orb-engine/bowlGeometry';

describe('bowl geometry (D05 §10, §12.2)', () => {
  it('curve endpoints are the open rim and the depth is 246 at the center', () => {
    expect(bowlPoint(0)).toEqual({ x: 0, y: 0 });
    expect(bowlPoint(1)).toEqual({ x: 656, y: 0 });
    const mid = bowlPoint(0.5);
    expect(mid.x).toBeCloseTo(328, 9);
    expect(mid.y).toBeCloseTo(BOWL_DEPTH, 9);
  });

  it('uses 128 wall segments with strictly increasing x', () => {
    expect(makeWalls()).toHaveLength(WALL_SEGMENTS);
    const v = wallVertices();
    for (let i = 1; i < v.length; i++) expect(v[i]!.x).toBeGreaterThan(v[i - 1]!.x);
  });

  it('polygon is conservative: every sampled curve vertex lies on or outside all wall half-planes boundary', () => {
    // Fine samples of the true curve must never be strictly inside the polygon (distance ≤ ~0).
    for (let i = 0; i <= 4096; i++) {
      const d = wallDistance(bowlPoint(i / 4096));
      expect(d).toBeLessThanOrEqual(1e-9);
    }
  });

  it('stage includes 118 units of headroom', () => {
    expect(STAGE.height).toBe(364);
    expect(toStageFraction({ x: 0, y: -118 })).toEqual({ fx: 0, fy: 0 });
    expect(toStageFraction({ x: 656, y: 246 })).toEqual({ fx: 1, fy: 1 });
  });

  it('scale is uniform for the reference bowl widths', () => {
    for (const w of [656, 560, 310, 288]) expect(stageScale(w) * BOWL_WIDTH).toBeCloseTo(w, 9);
  });

  it('rendered stroke never reaches orb clearance at token stroke widths (centered stroke)', () => {
    // Clearance between an orb edge and the centerline is 3 logical units. Half the CSS
    // stroke (px) converted to logical units must stay below 3 for each breakpoint.
    const cases: Array<[number, number]> = [
      [656, 4],
      [560, 3],
      [310, 2],
      [288, 2], // 320px viewport − 2×16px gutters
    ];
    for (const [width, stroke] of cases) expect(stroke / 2 / stageScale(width)).toBeLessThan(3);
  });
});
