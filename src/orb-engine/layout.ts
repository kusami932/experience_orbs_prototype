/**
 * Experience Orbs — collection layout (D05 §12.1).
 *
 * Maps an ordered list of memory IDs (insertion order) to normalized orb positions.
 * - 0–20 IDs: all visible.
 * - >20 IDs: the last 20 by insertion order are visible; every ID is preserved in
 *   `hiddenIds` and `totalCount` (visual capacity, never a storage limit).
 * - All visible orbs share one radius: the largest tier that fits the visible count.
 * Positions are derived, never persisted. Pure module.
 */
import { chooseRadius, type RadiusTier } from './packing';
import type { Point } from './bowlGeometry';

export const MAX_VISIBLE = 20;

export interface OrbLayoutItem {
  readonly id: string;
  /** Index within the visible window (also the placement order). */
  readonly slot: number;
  readonly x: number;
  readonly y: number;
}

export interface CollectionLayout {
  readonly radius: RadiusTier;
  readonly items: readonly OrbLayoutItem[];
  readonly visibleIds: readonly string[];
  readonly hiddenIds: readonly string[];
  readonly totalCount: number;
}

export class PackingError extends Error {
  readonly code = 'PACKING_FAILED' as const;
  constructor(readonly count: number) {
    super(`PACKING_FAILED for ${count} visible orbs`);
  }
}

/**
 * 'order'  — D05 baseline: slot i holds visibleIds[i].
 * 'stable' — M0 PROPOSAL (not approved): defined recursively over appends. The newest ID always
 *            takes the last slot (its fall path is the one the packing guarantees); every other
 *            visible ID takes the free slot nearest its previous position (greedy global matching,
 *            deterministic ties). Same slot geometry, same visible window, same radius tiers.
 */
export type SlotPolicy = 'order' | 'stable';

export function computeLayout(ids: readonly string[], opts: { slotPolicy?: SlotPolicy } = {}): CollectionLayout {
  return opts.slotPolicy === 'stable' ? computeStableLayout(ids) : computeOrderLayout(ids);
}

function computeOrderLayout(ids: readonly string[]): CollectionLayout {
  const visibleIds = ids.slice(-MAX_VISIBLE);
  const hiddenIds = ids.slice(0, Math.max(0, ids.length - MAX_VISIBLE));
  const fit = chooseRadius(visibleIds.length);
  if (!fit) throw new PackingError(visibleIds.length);
  return {
    radius: fit.radius,
    items: fit.points.map((p, slot) => ({ id: visibleIds[slot]!, slot, x: p.x, y: p.y })),
    visibleIds,
    hiddenIds,
    totalCount: ids.length,
  };
}

let stableMemo: { key: string; layout: CollectionLayout } | null = null;

function computeStableLayout(ids: readonly string[]): CollectionLayout {
  const key = ids.join('\u0000');
  if (stableMemo?.key === key) return stableMemo.layout;
  let positions = new Map<string, Point>();
  let layout: CollectionLayout = computeOrderLayout([]);
  for (let k = 1; k <= ids.length; k++) {
    const visibleIds = ids.slice(Math.max(0, k - MAX_VISIBLE), k);
    const fit = chooseRadius(visibleIds.length);
    if (!fit) throw new PackingError(visibleIds.length);
    const last = fit.points.length - 1;
    const newest = visibleIds[visibleIds.length - 1]!;
    const slotOf = new Map<string, number>([[newest, last]]);
    const existing = visibleIds.slice(0, -1);
    const pairs: Array<{ d: number; e: number; s: number }> = [];
    existing.forEach((id, e) => {
      const prev = positions.get(id);
      for (let s = 0; s < last; s++) {
        const p = fit.points[s]!;
        pairs.push({ d: prev ? Math.hypot(prev.x - p.x, prev.y - p.y) : 0, e, s });
      }
    });
    pairs.sort((a, b) => a.d - b.d || a.s - b.s || a.e - b.e);
    const usedSlots = new Set<number>();
    for (const { e, s } of pairs) {
      const id = existing[e]!;
      if (slotOf.has(id) || usedSlots.has(s)) continue;
      slotOf.set(id, s);
      usedSlots.add(s);
    }
    const items = visibleIds
      .map((id) => {
        const slot = slotOf.get(id)!;
        const p = fit.points[slot]!;
        return { id, slot, x: p.x, y: p.y };
      })
      .sort((a, b) => a.slot - b.slot);
    positions = new Map(items.map((i) => [i.id, { x: i.x, y: i.y }] as const));
    layout = {
      radius: fit.radius,
      items,
      visibleIds,
      hiddenIds: ids.slice(0, Math.max(0, k - MAX_VISIBLE)),
      totalCount: k,
    };
  }
  stableMemo = { key, layout };
  return layout;
}

export interface LayoutTransition {
  /** IDs visible in both layouts whose center moved (logical units). */
  readonly moved: ReadonlyMap<string, Point>;
  readonly entered: readonly string[];
  readonly left: readonly string[];
  readonly radiusChanged: boolean;
}

/** Describes how a layout change affects existing orbs (used to detect visual snaps/reflow). */
export function diffLayouts(prev: CollectionLayout | null, next: CollectionLayout): LayoutTransition {
  const prevById = new Map((prev?.items ?? []).map((i) => [i.id, i] as const));
  const nextIds = new Set(next.items.map((i) => i.id));
  const moved = new Map<string, Point>();
  const entered: string[] = [];
  for (const item of next.items) {
    const before = prevById.get(item.id);
    if (!before) entered.push(item.id);
    else if (Math.abs(before.x - item.x) > 1e-9 || Math.abs(before.y - item.y) > 1e-9) {
      moved.set(item.id, { x: before.x - item.x, y: before.y - item.y });
    }
  }
  const left = (prev?.items ?? []).filter((i) => !nextIds.has(i.id)).map((i) => i.id);
  return { moved, entered, left, radiusChanged: !!prev && prev.radius !== next.radius };
}
