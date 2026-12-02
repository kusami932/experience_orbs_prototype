import { describe, expect, it } from 'vitest';
import { BOWL_WIDTH } from '../../src/orb-engine/bowlGeometry';
import { RADII, chooseRadius, clearPackingCache, packAtRadius, verifyPlacement } from '../../src/orb-engine/packing';

describe('deterministic packing (D05 §12)', () => {
  for (let n = 1; n <= 20; n++) {
    it(`packs ${n} orb(s) with all invariants (wall, rim, pair, vertical sweep)`, () => {
      const fit = chooseRadius(n);
      expect(fit !== null).toBe(true);
      const { radius, points } = fit!;
      expect(points).toHaveLength(n);
      expect(RADII.includes(radius)).toBe(true);
      const check = verifyPlacement(points, radius);
      expect(check.violations).toEqual([]);
      expect(check.ok).toBe(true);
    });
  }

  it('count 0 produces an empty arrangement at the largest radius', () => {
    expect(chooseRadius(0)).toEqual({ radius: 47, points: [] });
  });

  it('first orb lands centered at the bottom of the bowl', () => {
    const [first] = packAtRadius(1, 47);
    expect(first!.x).toBe(BOWL_WIDTH / 2);
    // Bottom is at 246; with a 47 radius + 3 clearance the center is ~50 units above.
    expect(first!.y).toBeGreaterThan(190);
  });

  it('radius fallback picks the LARGEST tier that fits every count 1..20', () => {
    for (let n = 1; n <= 20; n++) {
      const fit = chooseRadius(n)!;
      for (const larger of RADII.filter((r) => r > fit.radius)) {
        expect(packAtRadius(n, larger).length).toBeLessThan(n);
      }
    }
  });

  it('is deterministic for identical inputs, including after clearing caches', () => {
    const a = chooseRadius(20)!;
    clearPackingCache();
    const b = chooseRadius(20)!;
    expect(b).toEqual(a);
  });

  it('greedy prefix property: positions for n are a prefix of n+1 at the same radius', () => {
    for (const r of RADII) {
      const big = packAtRadius(12, r);
      for (let n = 1; n < big.length; n++) expect(packAtRadius(n, r)).toEqual(big.slice(0, n));
    }
  });

  it('all positions are finite numbers', () => {
    for (let n = 1; n <= 20; n++) {
      for (const p of chooseRadius(n)!.points) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      }
    }
  });
});
