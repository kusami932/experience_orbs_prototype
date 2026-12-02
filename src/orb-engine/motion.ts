/**
 * Experience Orbs — orb generation motion (D04 §08, D05 §13, F04, W08).
 *
 * Timeline after save success (t = 0):
 *   closing   0–180   modal exit (simulated in M0)
 *   appearing 180–300 opacity 0→1, scale .8→1 at spawn (x = target.x, y = -r - 12)
 *   falling   300–730 x fixed, y = spawn + (target − spawn)·u²  (gravity-like)
 *   settling  730–980 one short damped rebound that stays ABOVE the landing point
 *
 * The animated node is anchored at the target; motion is expressed as translateY offsets
 * on an inner layer so the centering transform is never replaced.
 *
 * `OrbMotionController` is framework-agnostic: it owns animation handles, timers, a
 * monotonically increasing run token, a watchdog, and guarantees each run finishes
 * exactly once (completion, cancel, missing finish event, resize, hidden page,
 * reduced-motion change, unmount). It never touches data; it only reports.
 */

export interface MotionTimings {
  readonly close: number;
  readonly appear: number;
  readonly fall: number;
  readonly settle: number;
}

/** Nominal values; the playground reads the CSS tokens and falls back to these. */
export const DEFAULT_TIMINGS: MotionTimings = { close: 180, appear: 120, fall: 430, settle: 250 };
export const WATCHDOG_GRACE_MS = 200;
export const FALL_SAMPLES = 20;
export const APPEAR_SCALE_FROM = 0.8;
/** Rebound offsets relative to the settle duration (D05 §13). */
export const SETTLE_OFFSETS = [0, 0.25, 0.55, 0.75, 1] as const;

/**
 * Parses a CSS <time> value ("180ms", ".18s", "0.43s"). CSS minifiers and computed styles may
 * rewrite token units, so both ms and s must be accepted. Returns NaN for anything else.
 */
export function parseCssDuration(raw: string): number {
  const m = /^\s*(-?(?:\d+\.?\d*|\.\d+))\s*(ms|s)\s*$/i.exec(raw);
  if (!m) return Number.NaN;
  const v = Number.parseFloat(m[1]!);
  return m[2]!.toLowerCase() === 's' ? v * 1000 : v;
}

/** Reads the orb timing tokens; non-positive/invalid values fall back to nominal defaults. */
export function timingsFromTokens(read: (name: string) => string): MotionTimings {
  const ms = (name: string, fallback: number) => {
    const v = parseCssDuration(read(name));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return {
    close: ms('--duration-modal-exit', DEFAULT_TIMINGS.close),
    appear: ms('--duration-orb-appear', DEFAULT_TIMINGS.appear),
    fall: ms('--duration-orb-fall', DEFAULT_TIMINGS.fall),
    settle: ms('--duration-orb-settle', DEFAULT_TIMINGS.settle),
  };
}

export function orbAnimationTotal(t: MotionTimings): number {
  return t.appear + t.fall + t.settle;
}

export function transitionTotal(t: MotionTimings, includeClose: boolean): number {
  return (includeClose ? t.close : 0) + orbAnimationTotal(t);
}

/** Rebound heights (px): first min(0.08r, 6), second min(0.02r, 2), in logical units × scale. */
export function reboundHeights(radiusLogical: number, scale: number): readonly [number, number] {
  return [Math.min(0.08 * radiusLogical, 6) * scale, Math.min(0.02 * radiusLogical, 2) * scale];
}

const ty = (px: number): string => `translateY(${px === 0 ? 0 : -px}px)`;

/** Opacity 0→1, scale 0.8→1 while held at the spawn height `distancePx` above the target. */
export function appearKeyframes(distancePx: number): Keyframe[] {
  return [
    { offset: 0, opacity: 0, transform: `${ty(distancePx)} scale(${APPEAR_SCALE_FROM})` },
    { offset: 1, opacity: 1, transform: `${ty(distancePx)} scale(1)` },
  ];
}

/** Height above target (px) at normalized fall progress u: distance · (1 − u²). */
export function fallHeightAt(distancePx: number, u: number): number {
  return distancePx * (1 - u * u);
}

/** Quadratic (constant-acceleration) fall sampled into linear segments. Monotonic, ends at 0. */
export function fallKeyframes(distancePx: number, samples = FALL_SAMPLES): Keyframe[] {
  return Array.from({ length: samples + 1 }, (_, i) => {
    const u = i / samples;
    return { offset: u, transform: ty(fallHeightAt(distancePx, u)) };
  });
}

/** Contact → small rise → contact → tiny rise → rest. Never below the landing point. */
export function settleKeyframes(rebound: readonly [number, number]): Keyframe[] {
  const heights = [0, rebound[0], 0, rebound[1], 0];
  return heights.map((h, i) => ({
    offset: SETTLE_OFFSETS[i],
    transform: ty(h),
    // Easing applies to the segment that starts at this keyframe: decelerate up, accelerate down.
    easing: i % 2 === 0 ? 'ease-out' : 'ease-in',
  }));
}

export function closeKeyframes(): Keyframe[] {
  return [
    { offset: 0, opacity: 1, transform: 'scale(1)' },
    { offset: 1, opacity: 0, transform: 'scale(0.96)' },
  ];
}

/** Reflow glide for existing orbs (experimental option, runs only inside the closing window). */
export function glideKeyframes(dxPx: number, dyPx: number): Keyframe[] {
  return [
    { offset: 0, transform: `translate(${dxPx}px, ${dyPx}px)` },
    { offset: 1, transform: 'translate(0px, 0px)' },
  ];
}

// ───────────────────────────── controller ─────────────────────────────

export type MotionPhase = 'reserved' | 'closing' | 'appearing' | 'falling' | 'settling';
export type FinishReason =
  | 'completed'
  | 'watchdog'
  | 'resize'
  | 'hidden'
  | 'reduced-motion'
  | 'cancelled'
  | 'unmount'
  | 'animation-error';

export interface AnimationHandle {
  readonly finished: Promise<unknown>;
  cancel(): void;
}

export interface Animatable {
  animate(keyframes: Keyframe[], options: KeyframeAnimationOptions): AnimationHandle;
}

export interface MotionEnv {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface RunPlan {
  readonly distancePx: number;
  readonly rebound: readonly [number, number];
  readonly includeClose: boolean;
  readonly reduced: boolean;
  readonly timings: MotionTimings;
  /** Development-only slow-motion factor (1 = production timing). */
  readonly timeScale: number;
}

export interface RunNodes {
  readonly orb: Animatable;
  readonly closing?: Animatable | null;
}

export interface RunStats {
  readonly token: number;
  readonly id: string;
  readonly reason: FinishReason;
  readonly reservedAt: number;
  readonly playedAt: number | null;
  readonly endedAt: number;
  /** ms from play() to finish. */
  readonly elapsed: number | null;
  /** ms from play() to the start of each phase. */
  readonly phaseStarts: Readonly<Partial<Record<MotionPhase, number>>>;
  readonly timeScale: number;
}

export interface MotionCallbacks {
  onPhase?(token: number, id: string, phase: MotionPhase): void;
  onFinish(stats: RunStats): void;
}

interface ActiveRun {
  readonly token: number;
  readonly id: string;
  readonly reservedAt: number;
  playedAt: number | null;
  phase: MotionPhase;
  done: boolean;
  timeScale: number;
  readonly handles: Set<AnimationHandle>;
  readonly timers: Set<unknown>;
  readonly aborts: Set<() => void>;
  readonly phaseStarts: Partial<Record<MotionPhase, number>>;
}

class RunAborted extends Error {}

export const browserMotionEnv: MotionEnv = {
  now: () => performance.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (h) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
};

export class OrbMotionController {
  private run: ActiveRun | null = null;
  private nextToken = 1;
  private finishedCount = 0;

  constructor(
    private readonly env: MotionEnv,
    private readonly callbacks: MotionCallbacks,
  ) {}

  /** Current run, if any (including a reserved run that has not started playing). */
  get active(): { token: number; id: string; phase: MotionPhase } | null {
    const r = this.run;
    return r && !r.done ? { token: r.token, id: r.id, phase: r.phase } : null;
  }

  get completedRuns(): number {
    return this.finishedCount;
  }

  /**
   * Synchronous duplicate guard: returns a token for a new run, or null while another run
   * is active. Call before any state update so rapid repeated requests cannot slip through.
   */
  reserve(id: string): number | null {
    if (this.run && !this.run.done) return null;
    const token = this.nextToken++;
    this.run = {
      token,
      id,
      reservedAt: this.env.now(),
      playedAt: null,
      phase: 'reserved',
      done: false,
      timeScale: 1,
      handles: new Set(),
      timers: new Set(),
      aborts: new Set(),
      phaseStarts: {},
    };
    return token;
  }

  /** Start the motion for a reserved token. Stale or finished tokens are ignored. */
  play(token: number, nodes: RunNodes, plan: RunPlan): void {
    const run = this.run;
    if (!run || run.token !== token || run.done || run.playedAt !== null) return;
    run.playedAt = this.env.now();
    run.timeScale = plan.timeScale;
    if (plan.reduced) {
      // Reduced motion: no transforms, final state immediately (never wait for 0ms events).
      this.finish('reduced-motion', token);
      return;
    }
    const s = plan.timeScale;
    const total = transitionTotal(plan.timings, plan.includeClose) * s;
    const watchdog = this.env.setTimeout(() => this.finish('watchdog', token), total + WATCHDOG_GRACE_MS);
    run.timers.add(watchdog);
    void this.sequence(run, nodes, plan);
  }

  /** Finalize the active run exactly once. Returns false if there was nothing to finish. */
  finish(reason: FinishReason, token?: number): boolean {
    const run = this.run;
    if (!run || run.done || (token !== undefined && token !== run.token)) return false;
    run.done = true;
    for (const h of run.handles) {
      try {
        h.cancel();
      } catch {
        /* an animation that cannot be cancelled must not block finalization */
      }
    }
    run.handles.clear();
    for (const t of run.timers) this.env.clearTimeout(t);
    run.timers.clear();
    for (const abort of run.aborts) abort();
    run.aborts.clear();
    const endedAt = this.env.now();
    this.finishedCount++;
    this.callbacks.onFinish({
      token: run.token,
      id: run.id,
      reason,
      reservedAt: run.reservedAt,
      playedAt: run.playedAt,
      endedAt,
      elapsed: run.playedAt === null ? null : endedAt - run.playedAt,
      phaseStarts: { ...run.phaseStarts },
      timeScale: run.timeScale,
    });
    return true;
  }

  dispose(): void {
    this.finish('unmount');
  }

  private enter(run: ActiveRun, phase: MotionPhase): void {
    if (run.done) throw new RunAborted();
    run.phase = phase;
    run.phaseStarts[phase] = this.env.now() - (run.playedAt ?? 0);
    this.callbacks.onPhase?.(run.token, run.id, phase);
  }

  private async step(run: ActiveRun, handle: AnimationHandle): Promise<void> {
    run.handles.add(handle);
    try {
      await handle.finished;
    } finally {
      run.handles.delete(handle);
    }
    if (run.done) throw new RunAborted();
  }

  private delay(run: ActiveRun, ms: number): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const abort = () => reject(new RunAborted());
      run.aborts.add(abort);
      const t = this.env.setTimeout(() => {
        run.timers.delete(t);
        run.aborts.delete(abort);
        resolve();
      }, ms);
      run.timers.add(t);
    });
  }

  private async sequence(run: ActiveRun, nodes: RunNodes, plan: RunPlan): Promise<void> {
    const s = plan.timeScale;
    const t = plan.timings;
    try {
      if (plan.includeClose) {
        this.enter(run, 'closing');
        if (nodes.closing) {
          await this.step(
            run,
            nodes.closing.animate(closeKeyframes(), { duration: t.close * s, easing: 'ease-in', fill: 'forwards' }),
          );
        } else {
          await this.delay(run, t.close * s);
        }
      }
      this.enter(run, 'appearing');
      await this.step(
        run,
        nodes.orb.animate(appearKeyframes(plan.distancePx), {
          duration: t.appear * s,
          easing: 'ease-out',
          fill: 'forwards',
        }),
      );
      this.enter(run, 'falling');
      await this.step(
        run,
        nodes.orb.animate(fallKeyframes(plan.distancePx), { duration: t.fall * s, easing: 'linear', fill: 'forwards' }),
      );
      this.enter(run, 'settling');
      await this.step(run, nodes.orb.animate(settleKeyframes(plan.rebound), { duration: t.settle * s, fill: 'forwards' }));
      this.finish('completed', run.token);
    } catch (e) {
      if (!run.done && !(e instanceof RunAborted)) this.finish('animation-error', run.token);
    }
  }
}
