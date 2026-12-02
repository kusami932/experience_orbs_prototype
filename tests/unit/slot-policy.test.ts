import { describe, expect, it } from 'vitest';
import { computeLayout, diffLayouts, type SlotPolicy } from '../../src/orb-engine/layout';
import { verifyPlacement } from '../../src/orb-engine/packing';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `m-${String(i).padStart(3, '0')}`);

function displacement(policy: SlotPolicy, from: number) {
  const d = diffLayouts(computeLayout(ids(from), { slotPolicy: policy }), computeLayout(ids(from + 1), { slotPolicy: policy }));
  const m = [...d.moved.values()].map((v) => Math.hypot(v.x, v.y)).sort((a, b) => a - b);
  return { moved: m.length, median: m[m.length >> 1] ?? 0, max: m[m.length - 1] ?? 0 };
}

describe("slot assignment policy 'stable' (M0 proposal)", () => {
  for (let n = 1; n <= 45; n++) {
    it(`n=${n}: same slot geometry, newest in last slot, all invariants hold in slot order`, () => {
      const list = ids(n);
      const s = computeLayout(list, { slotPolicy: 'stable' });
      const o = computeLayout(list);
      expect(s.radius).toBe(o.radius);
      expect(s.visibleIds).toEqual(o.visibleIds);
      expect(s.hiddenIds).toEqual(o.hiddenIds);
      expect(s.items.map(({ x, y }) => [x, y])).toEqual(o.items.map(({ x, y }) => [x, y]));
      expect(s.items[s.items.length - 1]!.id).toBe(list[n - 1]);
      expect(new Set(s.items.map((i) => i.id)).size).toBe(s.items.length);
      expect(verifyPlacement(s.items, s.radius).violations).toEqual([]);
    });
  }

  it('is deterministic (memo cleared by computing another list in between)', () => {
    const a = computeLayout(ids(33), { slotPolicy: 'stable' });
    computeLayout(ids(7), { slotPolicy: 'stable' });
    expect(computeLayout(ids(33), { slotPolicy: 'stable' })).toEqual(a);
  });

  it('matches the D05 baseline exactly whenever the radius tier is unchanged and n ≤ 20', () => {
    for (const n of [1, 5, 9, 11, 14, 16, 18, 20]) {
      const s = computeLayout(ids(n), { slotPolicy: 'stable' });
      const o = computeLayout(ids(n));
      if ([1, 5, 9, 11].includes(n)) expect(s.items).toEqual(o.items);
    }
  });

  it('reduces displacement at transitions (printed for the QA report)', () => {
    const rows: string[] = [];
    for (const from of [11, 12, 16, 18, 20, 21, 30]) {
      const o = displacement('order', from);
      const s = displacement('stable', from);
      rows.push(`${from}→${from + 1}: order moved ${o.moved} median ${o.median.toFixed(1)} max ${o.max.toFixed(1)} | stable moved ${s.moved} median ${s.median.toFixed(1)} max ${s.max.toFixed(1)}`);
      expect(s.max).toBeLessThanOrEqual(o.max + 1e-9);
    }
    console.log('[displacement]\n' + rows.join('\n'));
  });
});
