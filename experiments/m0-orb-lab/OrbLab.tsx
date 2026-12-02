/**
 * M0 — Orb Interaction Lab (DEVELOPMENT ONLY).
 *
 * Isolated playground for the orb engine. Synthetic in-memory data only: no localStorage,
 * no forms, no onboarding, no product navigation. The control panel is a test harness and
 * must never be copied into the production interface.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MemoryBowl, type OrbVisual } from '../../src/components/collection/MemoryBowl';
import { EMOTIONS, EMOTION_LABELS, orbFill, type Emotion } from '../../src/domain/emotions';
import { useElementWidth } from '../../src/hooks/useElementSize';
import { useReducedMotion } from '../../src/hooks/useReducedMotion';
import { spawnY, stageScale } from '../../src/orb-engine/bowlGeometry';
import { computeLayout, diffLayouts, type CollectionLayout, type SlotPolicy } from '../../src/orb-engine/layout';
import {
  OrbMotionController,
  browserMotionEnv,
  glideKeyframes,
  reboundHeights,
  timingsFromTokens,
  type Animatable,
  type FinishReason,
  type MotionPhase,
  type MotionTimings,
  type RunStats,
} from '../../src/orb-engine/motion';
import { clearPackingCache, verifyPlacement } from '../../src/orb-engine/packing';
import { GeometryOverlay } from './GeometryOverlay';
import { FIXTURE_SIZES, makeFixture, synthId, synthLabel, type SynthMemory } from './fixtures';

type StageMode = 'fluid' | 656 | 560 | 310 | 288;
const STAGE_MODES: ReadonlyArray<{ mode: StageMode; label: string; stroke?: string }> = [
  { mode: 'fluid', label: 'Fluid (tokens)' },
  { mode: 656, label: 'Desktop 656', stroke: '4px' },
  { mode: 560, label: 'Tablet 560', stroke: '3px' },
  { mode: 310, label: 'Mobile 310', stroke: '2px' },
  { mode: 288, label: '320px viewport (288)', stroke: '2px' },
];

interface RunView {
  readonly token: number;
  readonly id: string;
  readonly phase: MotionPhase;
  readonly priorCount: number;
  readonly replay: boolean;
}

interface LogEntry {
  readonly kind: 'run' | 'rejected' | 'seed';
  readonly text: string;
  readonly stats?: RunStats;
}

interface PackingMeasurement {
  readonly coldTotalMs: number;
  readonly coldMaxMs: number;
  readonly warmMaxMs: number;
}

function readTimings(): MotionTimings {
  const cs = getComputedStyle(document.documentElement);
  return timingsFromTokens((name) => cs.getPropertyValue(name));
}

const fmtSlack = (v: number) => (v < -1e-6 ? v.toFixed(4) : `+${Math.max(0, v).toFixed(2)}`);

const countLabel = (n: number) => `${n} ${n === 1 ? 'memory' : 'memories'} collected`;

declare global {
  interface Window {
    __orbLab?: unknown;
  }
}

export function OrbLab() {
  const systemReduced = useReducedMotion();
  const [emulateReduced, setEmulateReduced] = useState(false);
  const reduced = systemReduced || emulateReduced;

  const [memories, setMemories] = useState<SynthMemory[]>([]);
  const [stageMode, setStageMode] = useState<StageMode>('fluid');
  const [includeClose, setIncludeClose] = useState(true);
  const [reflow, setReflow] = useState<'snap' | 'glide'>('snap');
  const [slotPolicy, setSlotPolicy] = useState<SlotPolicy>('order');
  const [timeScale, setTimeScale] = useState(1);
  const [showGeometry, setShowGeometry] = useState(false);
  const [primary, setPrimary] = useState<Emotion>('joy');
  const [secondary, setSecondary] = useState<Emotion>('nostalgia');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [run, setRun] = useState<RunView | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [rejected, setRejected] = useState(0);
  const [seedInput, setSeedInput] = useState('9');
  const [packing, setPacking] = useState<PackingMeasurement | null>(null);
  const [runningAfterSettle, setRunningAfterSettle] = useState<number | null>(null);
  const [boxRef, widthPx] = useElementWidth<HTMLDivElement>();

  const nextSeq = useRef(1);
  const logRef = useRef<LogEntry[]>(log);
  logRef.current = log;
  const rejectedRef = useRef(rejected);
  rejectedRef.current = rejected;
  const memoriesRef = useRef<SynthMemory[]>(memories);
  memoriesRef.current = memories;
  const mounted = useRef(true);
  const animNode = useRef<HTMLDivElement | null>(null);
  const closingCard = useRef<HTMLDivElement | null>(null);
  const closingBackdrop = useRef<HTMLDivElement | null>(null);
  const orbNodes = useRef(new Map<string, HTMLButtonElement>());
  const prevLayout = useRef<CollectionLayout | null>(null);
  const runWidth = useRef<number | null>(null);
  const glideHandles = useRef<Array<{ cancel(): void }>>([]);

  const controllerRef = useRef<OrbMotionController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new OrbMotionController(browserMotionEnv, {
      onPhase: (token, _id, phase) => {
        if (!mounted.current) return;
        setRun((r) => (r && r.token === token ? { ...r, phase } : r));
      },
      onFinish: (stats) => {
        for (const h of glideHandles.current) h.cancel();
        glideHandles.current = [];
        runWidth.current = null;
        if (!mounted.current) return;
        setRun((r) => (r && r.token === stats.token ? null : r));
        setLog((l) => [{ kind: 'run' as const, text: `#${stats.token} ${stats.id}: ${stats.reason}`, stats }, ...l].slice(0, 40));
        // Verify no animation keeps running after settle (no continuous frame loop).
        window.setTimeout(() => {
          if (!mounted.current) return;
          setRunningAfterSettle(document.getAnimations().filter((a) => a.playState === 'running').length);
        }, 60);
      },
    });
  }
  const controller = controllerRef.current;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.dispose();
    };
  }, [controller]);

  // ── derived layout (positions are never stored) ──
  const ids = useMemo(() => memories.map((m) => m.id), [memories]);
  const layoutResult = useMemo(() => {
    const t0 = performance.now();
    try {
      const layout = computeLayout(ids, { slotPolicy });
      return { layout, ms: performance.now() - t0, error: null as string | null };
    } catch (e) {
      return { layout: null, ms: performance.now() - t0, error: (e as Error).message };
    }
  }, [ids, slotPolicy]);
  const layout = layoutResult.layout;
  const layoutRef = useRef<CollectionLayout | null>(layout);

  const visuals = useMemo(() => {
    const m = new Map<string, OrbVisual>();
    for (const mem of memories) m.set(mem.id, { ...mem, label: synthLabel(mem) });
    return m;
  }, [memories]);

  const check = useMemo(() => (layout ? verifyPlacement(layout.items, layout.radius) : null), [layout]);

  // ── actions ──
  const requestAdd = useCallback(
    (p: Emotion | null, s: Emotion | null) => {
      const seq = nextSeq.current;
      const id = synthId(seq);
      const token = controller.reserve(id); // synchronous duplicate guard
      if (token === null) {
        setRejected((n) => n + 1);
        setLog((l) => [{ kind: 'rejected' as const, text: `rejected add while run active` }, ...l].slice(0, 40));
        return;
      }
      nextSeq.current = seq + 1;
      const mem: SynthMemory = { id, primaryEmotion: p ?? 'neutral', secondaryEmotion: p && s && s !== p ? s : null };
      prevLayout.current = layoutRef.current;
      const priorCount = memoriesRef.current.length;
      // "Committed" synthetic data first, then presentation (persistence-before-presentation shape).
      setMemories((list) => [...list, mem]);
      setSelectedId(null);
      setRun({ token, id, phase: 'reserved', priorCount, replay: false });
    },
    [controller],
  );

  const replay = useCallback(() => {
    const l = layoutRef.current;
    const last = l?.items[l.items.length - 1];
    if (!last) return;
    const token = controller.reserve(last.id);
    if (token === null) {
      setRejected((n) => n + 1);
      return;
    }
    prevLayout.current = l;
    setRun({ token, id: last.id, phase: 'reserved', priorCount: memoriesRef.current.length, replay: true });
  }, [controller]);

  const seed = useCallback(
    (n: number) => {
      controller.finish('cancelled');
      const list = makeFixture(Math.max(0, Math.min(500, Math.floor(n))));
      nextSeq.current = list.length + 1;
      prevLayout.current = null;
      setMemories(list);
      setSelectedId(null);
      setLog((l) => [{ kind: 'seed' as const, text: `seeded ${list.length} (restored data: no fall)` }, ...l].slice(0, 40));
    },
    [controller],
  );

  const measurePacking = useCallback(() => {
    clearPackingCache();
    let coldTotal = 0;
    let coldMax = 0;
    for (let n = 1; n <= 20; n++) {
      const t0 = performance.now();
      computeLayout(makeFixture(n).map((m) => m.id));
      const dt = performance.now() - t0;
      coldTotal += dt;
      coldMax = Math.max(coldMax, dt);
    }
    let warmMax = 0;
    for (let n = 1; n <= 20; n++) {
      const t0 = performance.now();
      computeLayout(makeFixture(n).map((m) => m.id));
      warmMax = Math.max(warmMax, performance.now() - t0);
    }
    setPacking({ coldTotalMs: coldTotal, coldMaxMs: coldMax, warmMaxMs: warmMax });
  }, []);

  // ── start motion once the animated node is in the DOM ──
  useLayoutEffect(() => {
    layoutRef.current = layout;
    if (!run || run.phase !== 'reserved' || !layout) return;
    const item = layout.items.find((i) => i.id === run.id);
    const node = animNode.current;
    if (!item || !node || widthPx <= 0) {
      controller.finish('animation-error', run.token);
      return;
    }
    const scale = stageScale(widthPx);
    const timings = readTimings();
    const transition = run.replay ? null : diffLayouts(prevLayout.current, layout);
    const needsGlide = reflow === 'glide' && !reduced && !!transition && transition.moved.size > 0;
    if (needsGlide && transition) {
      for (const [id, delta] of transition.moved) {
        const fill = orbNodes.current.get(id)?.firstElementChild;
        if (!fill) continue;
        glideHandles.current.push(
          fill.animate(glideKeyframes(delta.x * scale, delta.y * scale), {
            duration: timings.close * timeScale,
            easing: 'ease-in-out',
          }),
        );
      }
    }
    const closingNode: Animatable | null =
      closingCard.current && closingBackdrop.current
        ? {
            animate: (keyframes, options) => {
              const a = closingCard.current!.animate(keyframes, options);
              const b = closingBackdrop.current!.animate([{ opacity: 1 }, { opacity: 0 }], options);
              return {
                finished: Promise.all([a.finished, b.finished]),
                cancel: () => {
                  a.cancel();
                  b.cancel();
                },
              };
            },
          }
        : null;
    runWidth.current = widthPx;
    controller.play(
      run.token,
      { orb: node, closing: closingNode },
      {
        distancePx: (item.y - spawnY(layout.radius)) * scale,
        rebound: reboundHeights(layout.radius, scale),
        // The glide (when enabled) runs inside the closing window so it never overlaps the fall.
        includeClose: (includeClose && !run.replay) || needsGlide,
        reduced,
        timings,
        timeScale,
      },
    );
  }, [run?.token, layout]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── interruption sources: resize, hidden page, reduced-motion change ──
  useEffect(() => {
    if (runWidth.current !== null && Math.abs(runWidth.current - widthPx) > 0.5) controller.finish('resize');
  }, [widthPx, controller]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') controller.finish('hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [controller]);

  useEffect(() => {
    if (reduced) controller.finish('reduced-motion');
  }, [reduced, controller]);

  // ── dev hook for automated browser tests (experiment only) ──
  useEffect(() => {
    window.__orbLab = {
      get state() {
        const l = layoutRef.current;
        return {
          total: memoriesRef.current.length,
          ids: memoriesRef.current.map((m) => m.id),
          radius: l?.radius ?? null,
          items: l?.items ?? [],
          visibleIds: l?.visibleIds ?? [],
          hiddenIds: l?.hiddenIds ?? [],
          widthPx,
          active: controller.active,
          rejected: rejectedRef.current,
          runs: logRef.current.flatMap((e) => (e.stats ? [e.stats] : [])),
        };
      },
      add: (p: Emotion | null, s: Emotion | null) => requestAdd(p, s),
      seed,
      replay,
      finish: (reason: FinishReason) => controller.finish(reason),
    };
  });

  const total = memories.length;
  const displayCount = run && !run.replay ? run.priorCount : total;
  const showClosing = !!run && !run.replay && includeClose && (run.phase === 'reserved' || run.phase === 'closing') && !reduced;
  const modeInfo = STAGE_MODES.find((m) => m.mode === stageMode)!;
  const boxStyle =
    stageMode === 'fluid'
      ? {}
      : ({ width: `${stageMode}px`, maxWidth: '100%', '--bowl-stroke': modeInfo.stroke } as Record<string, string>);
  const lastRun = log.find((e) => e.kind === 'run')?.stats;

  return (
    <div className="lab">
      <header className="lab-header">
        <p className="lab-tag">Development only · not product UI</p>
        <h1>Experience Orbs — M0 Orb Interaction Lab</h1>
      </header>

      <div className="lab-grid">
        <section className="frame" aria-label="Collection preview">
          <h2 className="collection-title">My Memory Collection</h2>
          <p className="collection-count" aria-live="polite" data-testid="count">
            {countLabel(displayCount)}
          </p>
          <div className="bowl-box" ref={boxRef} style={boxStyle} data-testid="bowl-box">
            {layout && widthPx > 0 ? (
              <MemoryBowl
                layout={layout}
                orbs={visuals}
                widthPx={widthPx}
                animatingId={run?.id ?? null}
                animatedRef={(n: HTMLDivElement | null) => {
                  animNode.current = n;
                }}
                selectedId={selectedId}
                interactive={!run}
                onSelect={(id) => setSelectedId((cur) => (cur === id ? null : id))}
                orbRef={(id, n) => {
                  if (n) orbNodes.current.set(id, n);
                  else orbNodes.current.delete(id);
                }}
                overlay={showGeometry ? <GeometryOverlay layout={layout} /> : null}
              />
            ) : null}
          </div>
          {layout && layout.hiddenIds.length > 0 ? (
            <p className="overflow-note" data-testid="overflow-note">
              Showing {layout.items.length} of {total} memories.
            </p>
          ) : null}
          {layoutResult.error ? <p className="error">Layout error: {layoutResult.error}</p> : null}
          {showClosing ? (
            <div className="sim-modal" aria-hidden="true">
              <div className="sim-backdrop" ref={closingBackdrop} />
              <div className="sim-card" ref={closingCard}>
                <div className="sim-line short" />
                <div className="sim-line" />
                <div className="sim-line tall" />
                <div className="sim-dots">
                  {EMOTIONS.map((e) => (
                    <span key={e} style={{ background: orbFill({ primaryEmotion: e, secondaryEmotion: null }) }} />
                  ))}
                </div>
                <div className="sim-line cta" />
              </div>
            </div>
          ) : null}
        </section>

        <aside className="panel" aria-label="Experiment controls">
          <fieldset>
            <legend>Add synthetic orb</legend>
            <div className="swatch-row" role="group" aria-label="First emotion">
              <span className="row-label">1st</span>
              {EMOTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  className="swatch"
                  aria-pressed={primary === e}
                  aria-label={`First emotion ${EMOTION_LABELS[e]}`}
                  title={EMOTION_LABELS[e]}
                  style={{ background: `var(--emotion-${e})` }}
                  onClick={() => setPrimary(e)}
                />
              ))}
            </div>
            <div className="swatch-row" role="group" aria-label="Second emotion">
              <span className="row-label">2nd</span>
              {EMOTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  className="swatch"
                  aria-pressed={secondary === e}
                  disabled={e === primary}
                  aria-label={`Second emotion ${EMOTION_LABELS[e]}`}
                  title={EMOTION_LABELS[e]}
                  style={{ background: `var(--emotion-${e})` }}
                  onClick={() => setSecondary(e)}
                />
              ))}
            </div>
            <div className="btn-row">
              <button type="button" onClick={() => requestAdd(primary, null)}>
                Add single ({EMOTION_LABELS[primary]})
              </button>
              <button type="button" disabled={secondary === primary} onClick={() => requestAdd(primary, secondary)}>
                Add mixed ({EMOTION_LABELS[primary]} → {EMOTION_LABELS[secondary]})
              </button>
              <button type="button" onClick={() => requestAdd(null, null)}>
                Add Neutral (no selection)
              </button>
              <button
                type="button"
                onClick={() => {
                  for (let i = 0; i < 5; i++) requestAdd(primary, null);
                }}
              >
                Rapid ×5 (duplicate guard)
              </button>
            </div>
          </fieldset>

          <fieldset>
            <legend>Collection fixtures</legend>
            <div className="btn-row">
              {FIXTURE_SIZES.map((n) => (
                <button key={n} type="button" onClick={() => seed(n)}>
                  Seed {n}
                </button>
              ))}
            </div>
            <div className="btn-row">
              <label>
                Count{' '}
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={seedInput}
                  onChange={(e: { target: HTMLInputElement }) => setSeedInput(e.target.value)}
                />
              </label>
              <button type="button" onClick={() => seed(Number(seedInput) || 0)}>
                Seed count
              </button>
              <button type="button" onClick={() => seed(0)}>
                Reset
              </button>
            </div>
          </fieldset>

          <fieldset>
            <legend>Motion</legend>
            <div className="btn-row">
              <button type="button" onClick={replay} disabled={total === 0}>
                Replay newest
              </button>
              <button type="button" onClick={() => controller.finish('cancelled')} disabled={!run}>
                Cancel active run
              </button>
            </div>
            <label className="check">
              <input type="checkbox" checked={includeClose} onChange={(e: { target: HTMLInputElement }) => setIncludeClose(e.target.checked)} />
              Simulate 180ms modal exit (980ms total)
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={emulateReduced}
                onChange={(e: { target: HTMLInputElement }) => setEmulateReduced(e.target.checked)}
              />
              Emulate reduced motion (system: {systemReduced ? 'reduce' : 'no-preference'})
            </label>
            <div className="btn-row" role="radiogroup" aria-label="Reflow on tier or window change">
              <span className="row-label">Reflow</span>
              <label className="check">
                <input type="radio" name="reflow" checked={reflow === 'snap'} onChange={() => setReflow('snap')} /> Snap (D05)
              </label>
              <label className="check">
                <input type="radio" name="reflow" checked={reflow === 'glide'} onChange={() => setReflow('glide')} /> Glide 180ms
                (proposal)
              </label>
            </div>
            <div className="btn-row" role="radiogroup" aria-label="Slot assignment">
              <span className="row-label">Slots</span>
              <label className="check">
                <input type="radio" name="slots" checked={slotPolicy === 'order'} onChange={() => setSlotPolicy('order')} /> Order (D05)
              </label>
              <label className="check">
                <input type="radio" name="slots" checked={slotPolicy === 'stable'} onChange={() => setSlotPolicy('stable')} /> Stable
                (proposal)
              </label>
            </div>
            <label>
              Time scale{' '}
              <select value={String(timeScale)} onChange={(e: { target: HTMLSelectElement }) => setTimeScale(Number(e.target.value))}>
                <option value="1">1× (spec)</option>
                <option value="4">4× slow</option>
                <option value="10">10× slow</option>
              </select>
            </label>
          </fieldset>

          <fieldset>
            <legend>Stage width</legend>
            <div className="btn-row">
              {STAGE_MODES.map((m) => (
                <button key={String(m.mode)} type="button" aria-pressed={stageMode === m.mode} onClick={() => setStageMode(m.mode)}>
                  {m.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Diagnostics</legend>
            <label className="check">
              <input type="checkbox" checked={showGeometry} onChange={(e: { target: HTMLInputElement }) => setShowGeometry(e.target.checked)} />
              Show collision geometry
            </label>
            <dl className="diag" data-testid="diagnostics">
              <dt>Total / visible / hidden</dt>
              <dd>
                {total} / {layout?.items.length ?? 0} / {layout?.hiddenIds.length ?? 0}
              </dd>
              <dt>Radius tier</dt>
              <dd>
                {layout?.radius ?? '–'} u · Ø {layout ? (2 * layout.radius * stageScale(widthPx)).toFixed(1) : '–'} px
              </dd>
              <dt>Bowl width</dt>
              <dd>{widthPx.toFixed(0)} px</dd>
              <dt>Invariants</dt>
              <dd data-testid="invariants">
                {check ? (check.ok ? 'PASS' : `FAIL (${check.violations.length})`) : '–'}
                {check && layout && layout.items.length > 1
                  ? ` · min slack pair ${fmtSlack(check.minPairSlack)} · wall ${fmtSlack(check.minWallSlack)} · sweep ${fmtSlack(check.minSweepSlack)} (u)`
                  : ''}
              </dd>
              <dt>Layout compute (this render)</dt>
              <dd>{layoutResult.ms.toFixed(3)} ms</dd>
              <dt>Run</dt>
              <dd data-testid="run-phase">{run ? `#${run.token} ${run.id} · ${run.phase}` : 'idle'}</dd>
              <dt>Rejected duplicate requests</dt>
              <dd data-testid="rejected">{rejected}</dd>
              <dt>Running animations after last finish</dt>
              <dd data-testid="after-settle">{runningAfterSettle ?? '–'}</dd>
              <dt>Last run</dt>
              <dd data-testid="last-run">
                {lastRun
                  ? `${lastRun.reason} · ${lastRun.elapsed?.toFixed(0) ?? '–'} ms · phases ${Object.entries(lastRun.phaseStarts)
                      .map(([k, v]) => `${k}@${Math.round(v ?? 0)}`)
                      .join(' ')}`
                  : '–'}
              </dd>
            </dl>
            <button type="button" onClick={measurePacking}>
              Measure packing (cold/warm, 1–20)
            </button>
            {packing ? (
              <p className="diag-note" data-testid="packing">
                cold total {packing.coldTotalMs.toFixed(2)} ms · cold max {packing.coldMaxMs.toFixed(2)} ms · warm max{' '}
                {packing.warmMaxMs.toFixed(3)} ms
              </p>
            ) : null}
            <ol className="log" aria-label="Run log">
              {log.slice(0, 8).map((e, i) => (
                <li key={i}>{e.text}</li>
              ))}
            </ol>
          </fieldset>
        </aside>
      </div>
    </div>
  );
}
