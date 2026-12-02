/**
 * Minimal Vitest-compatible API on top of node:test + node:assert.
 * M0 environment deviation: Vitest could not be installed (package registry blocked), so
 * test files import from 'vitest' and the offline runner aliases that import to this shim.
 * When Vitest is installed (M1), the same test files run unchanged with `vitest run`.
 */
import { describe as nDescribe, it as nIt, beforeEach as nBeforeEach } from 'node:test';
import assert from 'node:assert/strict';

export const describe = nDescribe;
export const it = nIt;
export const test = nIt;
export const beforeEach = nBeforeEach;

function fmt(v: unknown): string {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export function expect<T>(actual: T) {
  const api = {
    toBe(expected: unknown) {
      assert.strictEqual(actual, expected);
    },
    toEqual(expected: unknown) {
      assert.deepStrictEqual(actual, expected);
    },
    toBeTruthy() {
      assert.ok(actual, `expected truthy, got ${fmt(actual)}`);
    },
    toBeFalsy() {
      assert.ok(!actual, `expected falsy, got ${fmt(actual)}`);
    },
    toBeNull() {
      assert.strictEqual(actual, null);
    },
    toHaveLength(n: number) {
      assert.strictEqual((actual as unknown as { length: number }).length, n);
    },
    toBeGreaterThan(n: number) {
      assert.ok((actual as unknown as number) > n, `expected ${fmt(actual)} > ${n}`);
    },
    toBeGreaterThanOrEqual(n: number) {
      assert.ok((actual as unknown as number) >= n, `expected ${fmt(actual)} >= ${n}`);
    },
    toBeLessThan(n: number) {
      assert.ok((actual as unknown as number) < n, `expected ${fmt(actual)} < ${n}`);
    },
    toBeLessThanOrEqual(n: number) {
      assert.ok((actual as unknown as number) <= n, `expected ${fmt(actual)} <= ${n}`);
    },
    toBeCloseTo(n: number, digits = 2) {
      const d = Math.abs((actual as unknown as number) - n);
      assert.ok(d < 10 ** -digits / 2, `expected ${fmt(actual)} ≈ ${n}`);
    },
    toContain(item: unknown) {
      assert.ok((actual as unknown as unknown[]).includes(item), `expected ${fmt(actual)} to contain ${fmt(item)}`);
    },
    toThrow(match?: string | RegExp) {
      const fn = actual as unknown as () => void;
      if (match === undefined) assert.throws(fn);
      else
        assert.throws(fn, (e: unknown) =>
          typeof match === 'string' ? String((e as Error).message).includes(match) : match.test(String((e as Error).message)),
        );
    },
  };
  return api;
}
