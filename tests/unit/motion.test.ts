import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMINGS,
  OrbMotionController,
  WATCHDOG_GRACE_MS,
  appearKeyframes,
  fallKeyframes,
  orbAnimationTotal,
  parseCssDuration,
  timingsFromTokens,
  reboundHeights,
  settleKeyframes,
  transitionTotal,
  type AnimationHandle,
  type MotionEnv,
  type RunPlan,
  type RunStats,
} from '../../src/orb-engine/motion';

const translateOf = (k: Keyframe) => Number(/translateY\((-?[\d.e+-]+)px\)|translateY\(0\)/.exec(String(k.transform))?.[1] ?? 0);

describe('motion timeline (W08 / D05 §13)', () => {
  it('parses CSS time tokens in ms and s (minifiers rewrite 180ms as .18s)', () => {
    expect(parseCssDuration('180ms')).toBe(180);
    expect(parseCssDuration('.18s')).toBe(180);
    expect(parseCssDuration(' 0.43s')).toBe(430);
    expect(parseCssDuration('0ms')).toBe(0);
    expect(Number.isNaN(parseCssDuration('fast'))).toBe(true);
    const tokens: Record<string, string> = {
      '--duration-modal-exit': '.18s',
      '--duration-orb-appear': '.12s',
      '--duration-orb-fall': '.43s',
      '--duration-orb-settle': '.25s',
    };
    expect(timingsFromTokens((n) => tokens[n] ?? '')).toEqual(DEFAULT_TIMINGS);
    // Reduced-motion tokens are 0ms: nominal values are kept, reduced motion is handled by skipping motion.
    expect(timingsFromTokens(() => '0ms')).toEqual(DEFAULT_TIMINGS);
  });


  it('nominal totals: 800ms orb animation, 980ms including modal exit', () => {
    expect(orbAnimationTotal(DEFAULT_TIMINGS)).toBe(800);
    expect(transitionTotal(DEFAULT_TIMINGS, true)).toBe(980);
  });

  it('fall keyframes: 21 samples, quadratic, monotonic downward, ending exactly at the target', () => {
    const frames = fallKeyframes(300);
    expect(frames).toHaveLength(21);
    const ys = frames.map(translateOf);
    expect(ys[0]).toBe(-300);
    expect(ys[20]).toBe(0);
    for (let i = 1; i < ys.length; i++) expect(ys[i]!).toBeGreaterThanOrEqual(ys[i - 1]!);
    // Quadratic: at u = 0.5 the orb has covered 25% of the distance.
    expect(ys[10]).toBeCloseTo(-225, 9);
  });

  it('appear keeps the orb at spawn height and scales 0.8 → 1 with opacity 0 → 1', () => {
    const [a, b] = appearKeyframes(120);
    expect(a!.opacity).toBe(0);
    expect(b!.opacity).toBe(1);
    expect(String(a!.transform)).toBe('translateY(-120px) scale(0.8)');
    expect(String(b!.transform)).toBe('translateY(-120px) scale(1)');
  });

  it('settle rebound never goes below the landing point (no penetration)', () => {
    for (const r of [30, 34, 38, 40, 42, 44, 47]) {
      for (const scale of [1, 0.85, 0.47, 0.44]) {
        const frames = settleKeyframes(reboundHeights(r, scale));
        for (const f of frames) expect(translateOf(f)).toBeLessThanOrEqual(0);
        expect(translateOf(frames[frames.length - 1]!)).toBe(0);
      }
    }
  });

  it('rebound is bounded: ≤ 6 and ≤ 2 logical units', () => {
    expect(reboundHeights(47, 1)).toEqual([47 * 0.08, 47 * 0.02 > 2 ? 2 : 47 * 0.02]);
    const [h1, h2] = reboundHeights(100, 1);
    expect(h1).toBe(6);
    expect(h2).toBe(2);
  });
});

// ───────────── controller with fake animations and fake timers ─────────────

class FakeAnim implements AnimationHandle {
  resolve!: () => void;
  reject!: (e: unknown) => void;
  cancelled = false;
  readonly finished = new Promise<unknown>((res, rej) => {
    this.resolve = () => res(undefined);
    this.reject = rej;
  });
  constructor(readonly options: KeyframeAnimationOptions) {
    this.finished.catch(() => undefined);
  }
  cancel() {
    this.cancelled = true;
    this.reject(new Error('AbortError'));
  }
}

function harness(opts: { autoResolve: boolean }) {
  let now = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  let nextTimer = 1;
  const env: MotionEnv = {
    now: () => now,
    setTimeout: (fn, ms) => {
      const id = nextTimer++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout: (h) => void timers.delete(h as number),
  };
  const anims: FakeAnim[] = [];
  const finishes: RunStats[] = [];
  const phases: string[] = [];
  const controller = new OrbMotionController(env, {
    onPhase: (_t, _id, p) => phases.push(p),
    onFinish: (s) => finishes.push(s),
  });
  const node = {
    animate(_k: Keyframe[], o: KeyframeAnimationOptions) {
      const a = new FakeAnim(o);
      anims.push(a);
      if (opts.autoResolve) {
        const id = nextTimer++;
        timers.set(id, { at: now + Number(o.duration), fn: () => a.resolve() });
      }
      return a;
    },
  };
  const flush = () => new Promise<void>((r) => setImmediate(r));
  async function advance(ms: number) {
    const end = now + ms;
    for (;;) {
      await flush();
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = due[1].at;
      due[1].fn();
    }
    now = end;
    await flush();
  }
  return { controller, node, anims, finishes, phases, advance, timers };
}

const plan = (over: Partial<RunPlan> = {}): RunPlan => ({
  distancePx: 200,
  rebound: [3.76, 0.94],
  includeClose: true,
  reduced: false,
  timings: DEFAULT_TIMINGS,
  timeScale: 1,
  ...over,
});

describe('OrbMotionController lifecycle', () => {
  it('normal run: closing → appearing → falling → settling, completes once at ~980ms', async () => {
    const h = harness({ autoResolve: true });
    const token = h.controller.reserve('orb-1')!;
    h.controller.play(token, { orb: h.node }, plan());
    await h.advance(2000);
    expect(h.phases).toEqual(['closing', 'appearing', 'falling', 'settling']);
    expect(h.finishes).toHaveLength(1);
    expect(h.finishes[0]!.reason).toBe('completed');
    expect(h.finishes[0]!.elapsed).toBe(980);
    expect(h.finishes[0]!.phaseStarts).toEqual({ closing: 0, appearing: 180, falling: 300, settling: 730 });
    expect(h.timers.size).toBe(0); // watchdog cleared, nothing left running
  });

  it('duplicate guard: a second reserve while active is rejected; allowed after finish', async () => {
    const h = harness({ autoResolve: true });
    const t1 = h.controller.reserve('a');
    expect(h.controller.reserve('b')).toBeNull();
    expect(h.controller.reserve('c')).toBeNull();
    h.controller.play(t1!, { orb: h.node }, plan({ includeClose: false }));
    await h.advance(1000);
    expect(h.controller.reserve('d') !== null).toBe(true);
  });

  it('missing finish event → watchdog finalizes exactly once', async () => {
    const h = harness({ autoResolve: false }); // animations never resolve
    const token = h.controller.reserve('x')!;
    h.controller.play(token, { orb: h.node }, plan());
    await h.advance(980 + WATCHDOG_GRACE_MS + 50);
    expect(h.finishes.map((f) => f.reason)).toEqual(['watchdog']);
    expect(h.anims.every((a) => a.cancelled)).toBe(true);
    await h.advance(5000);
    expect(h.finishes).toHaveLength(1);
  });

  for (const reason of ['resize', 'hidden', 'reduced-motion', 'cancelled', 'unmount'] as const) {
    it(`external ${reason} mid-fall finalizes once, cancels handles, ignores later events`, async () => {
      const h = harness({ autoResolve: true });
      const token = h.controller.reserve('y')!;
      h.controller.play(token, { orb: h.node }, plan());
      await h.advance(400); // falling
      expect(h.controller.active?.phase).toBe('falling');
      expect(h.controller.finish(reason)).toBe(true);
      expect(h.controller.finish(reason)).toBe(false);
      expect(h.controller.finish('completed', token)).toBe(false);
      await h.advance(3000);
      expect(h.finishes.map((f) => f.reason)).toEqual([reason]);
      expect(h.anims.filter((a) => !a.cancelled && a.options.duration === 430)).toHaveLength(0);
      expect(h.timers.size).toBe(0);
    });
  }

  it('reduced motion: finalizes immediately without creating animations', async () => {
    const h = harness({ autoResolve: true });
    const token = h.controller.reserve('z')!;
    h.controller.play(token, { orb: h.node }, plan({ reduced: true }));
    expect(h.finishes.map((f) => f.reason)).toEqual(['reduced-motion']);
    expect(h.anims).toHaveLength(0);
  });

  it('stale tokens are ignored by play() and finish()', async () => {
    const h = harness({ autoResolve: true });
    const t1 = h.controller.reserve('a')!;
    h.controller.finish('cancelled', t1);
    const t2 = h.controller.reserve('b')!;
    h.controller.play(t1, { orb: h.node }, plan()); // stale
    expect(h.anims).toHaveLength(0);
    expect(h.controller.finish('completed', t1)).toBe(false);
    h.controller.play(t2, { orb: h.node }, plan({ includeClose: false }));
    await h.advance(1000);
    expect(h.finishes.map((f) => [f.token, f.reason])).toEqual([
      [t1, 'cancelled'],
      [t2, 'completed'],
    ]);
  });

  it('time scale stretches every phase proportionally (dev slow-motion)', async () => {
    const h = harness({ autoResolve: true });
    const token = h.controller.reserve('s')!;
    h.controller.play(token, { orb: h.node }, plan({ timeScale: 10 }));
    await h.advance(20000);
    expect(h.finishes[0]!.elapsed).toBe(9800);
  });

  it('an animation rejecting on its own reports animation-error once', async () => {
    const h = harness({ autoResolve: false });
    const token = h.controller.reserve('e')!;
    h.controller.play(token, { orb: h.node }, plan({ includeClose: false }));
    await h.advance(10);
    h.anims[0]!.reject(new Error('boom'));
    await h.advance(10);
    expect(h.finishes.map((f) => f.reason)).toEqual(['animation-error']);
  });
});
