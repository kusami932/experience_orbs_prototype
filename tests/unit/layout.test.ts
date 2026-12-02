import { describe, expect, it } from 'vitest';
import { MAX_VISIBLE, computeLayout, diffLayouts } from '../../src/orb-engine/layout';

const ids = (n: number, prefix = 'm') => Array.from({ length: n }, (_, i) => `${prefix}-${String(i).padStart(3, '0')}`);

describe('collection layout (D05 §12.1)', () => {
  it('0 records → empty layout', () => {
    const l = computeLayout([]);
    expect(l.items).toHaveLength(0);
    expect(l.totalCount).toBe(0);
  });

  it('1–20 records are all visible, in insertion order', () => {
    for (let n = 1; n <= 20; n++) {
      const list = ids(n);
      const l = computeLayout(list);
      expect(l.items.map((i) => i.id)).toEqual(list);
      expect(l.hiddenIds).toHaveLength(0);
    }
  });

  for (const n of [21, 40, 100]) {
    it(`${n} records: last 20 visible, every logical ID preserved, total accurate`, () => {
      const list = ids(n);
      const l = computeLayout(list);
      expect(l.items).toHaveLength(MAX_VISIBLE);
      expect(l.visibleIds).toEqual(list.slice(-20));
      expect([...l.hiddenIds, ...l.visibleIds]).toEqual(list);
      expect(l.totalCount).toBe(n);
    });
  }

  it('changing only IDs (same count) yields identical geometry (positions depend on count only)', () => {
    const a = computeLayout(ids(9, 'a'));
    const b = computeLayout(ids(9, 'b'));
    expect(a.items.map(({ x, y }) => [x, y])).toEqual(b.items.map(({ x, y }) => [x, y]));
  });

  it('adding within the same radius tier keeps every existing orb in place', () => {
    for (let n = 1; n < 20; n++) {
      const before = computeLayout(ids(n));
      const after = computeLayout(ids(n + 1));
      const d = diffLayouts(before, after);
      if (!d.radiusChanged && n + 1 <= MAX_VISIBLE) {
        expect(d.moved.size).toBe(0);
        expect(d.entered).toEqual([after.items[n]!.id]);
      }
    }
  });

  it('reports tier transitions (all orbs reflow) and overflow window shifts', () => {
    const tiers: string[] = [];
    for (let n = 1; n <= 21; n++) {
      const before = computeLayout(ids(n - 1));
      const after = computeLayout(ids(n));
      const d = diffLayouts(before, after);
      if (d.radiusChanged || d.left.length) tiers.push(`${n - 1}→${n}: r ${before.radius}→${after.radius}, moved ${d.moved.size}, left ${d.left.length}`);
    }
    // Overflow 20→21 must drop exactly the oldest ID from view and keep it logically.
    const d21 = diffLayouts(computeLayout(ids(20)), computeLayout(ids(21)));
    expect(d21.left).toEqual(['m-000']);
    expect(tiers.length).toBeGreaterThan(0);
    // Printed for the QA report.
    console.log('[layout transitions]', JSON.stringify(tiers));
  });

  it('records the radius tier selected for each count 1..20', () => {
    const table = Array.from({ length: 20 }, (_, i) => `${i + 1}:${computeLayout(ids(i + 1)).radius}`);
    console.log('[radius tiers]', table.join(' '));
    expect(table).toHaveLength(20);
  });
});
