// M0 browser verification (Playwright + Chrome). Writes docs/milestones/evidence/e2e-results.json
// and screenshots. Run after `node scripts/build-lab.mjs`:  node e2e/m0.e2e.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
const PW = process.env.PLAYWRIGHT_DIR ?? '/home/claude/.npm-global/lib/node_modules/playwright';
const { chromium } = require(PW);
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVID = path.join(root, 'docs/milestones/evidence');
mkdirSync(EVID, { recursive: true });
const URL = 'http://127.0.0.1:4173/';

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function test(id, name, fn) {
  const t0 = Date.now();
  try {
    const evidence = (await fn()) ?? '';
    results.push({ id, name, result: 'PASS', evidence, ms: Date.now() - t0 });
    console.log(`PASS ${id} ${name}${evidence ? ` — ${evidence}` : ''}`);
  } catch (e) {
    results.push({ id, name, result: 'FAIL', evidence: String(e.message ?? e), ms: Date.now() - t0 });
    console.log(`FAIL ${id} ${name} — ${e.message ?? e}`);
  }
}

const server = await startServer(4173);
const browser = await chromium.launch({ executablePath: CHROME });
const meta = { chrome: browser.version(), date: new Date().toISOString(), node: process.version };

async function open({ width = 1536, height = 1024, reducedMotion = 'no-preference' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__orbLab);
  return { context, page, errors };
}
const state = (page) => page.evaluate(() => window.__orbLab.state);
const seed = async (page, n) => {
  await page.evaluate((k) => window.__orbLab.seed(k), n);
  await page.waitForFunction((k) => window.__orbLab.state.total === k, n);
};
const waitIdle = (page, timeout = 5000) => page.waitForFunction(() => window.__orbLab.state.active === null, null, { timeout });
const lastRun = async (page) => (await state(page)).runs[0];

/** Per-frame sampler: penetration vs static orbs, bowl wall slack, descent profile, frame intervals. */
async function startSampler(page) {
  await page.evaluate(() => {
    const N = 128;
    const P = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const u = 1 - t;
      P.push({ x: 3 * u * u * t * 20 + 3 * u * t * t * 636 + t * t * t * 656, y: 984 * t * u });
    }
    const L = P.slice(1).map((q, i) => {
      const a = P[i];
      const m = (q.y - a.y) / (q.x - a.x);
      return { m, b: a.y - m * a.x, k: Math.hypot(1, m) };
    });
    const s = { frames: 0, visibleFrames: 0, minPairPx: Infinity, minWallU: Infinity, maxBelowTargetPx: -Infinity, offsets: [], intervals: [], last: null, stop: false };
    const stage = () => document.querySelector('[data-testid=bowl-stage]');
    function tick(now) {
      if (s.stop) return;
      const anchor = document.querySelector('[data-animating-id]');
      const st = stage();
      if (anchor && st) {
        const motion = anchor.firstElementChild;
        const op = Number.parseFloat(getComputedStyle(motion).opacity);
        const sr = st.getBoundingClientRect();
        const scale = sr.width / 656;
        const ar = anchor.getBoundingClientRect();
        const mr = motion.getBoundingClientRect();
        const cx = mr.left + mr.width / 2;
        const cy = mr.top + mr.height / 2;
        const rad = mr.width / 2;
        const off = cy - (ar.top + ar.height / 2);
        s.maxBelowTargetPx = Math.max(s.maxBelowTargetPx, off);
        s.offsets.push(off);
        s.frames++;
        if (op > 0.01) {
          s.visibleFrames++;
          for (const b of document.querySelectorAll('[data-orb-id]')) {
            const r = b.getBoundingClientRect();
            const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy) - (r.width / 2 + rad);
            if (d < s.minPairPx) s.minPairPx = d;
          }
          const x = (cx - sr.left) / scale;
          const y = (cy - sr.top) / scale - 118;
          let wd = Infinity;
          for (const l of L) wd = Math.min(wd, (l.m * x + l.b - y) / l.k);
          s.minWallU = Math.min(s.minWallU, wd - rad / scale);
        }
        if (s.last !== null) s.intervals.push(now - s.last);
        s.last = now;
      } else s.last = null;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    window.__sampler = s;
  });
}
async function stopSampler(page) {
  return page.evaluate(() => {
    const s = window.__sampler;
    s.stop = true;
    const iv = [...s.intervals].sort((a, b) => a - b);
    // Descent check: before first contact (|off| < 0.5), offsets must be non-decreasing (downward).
    let monotonic = true;
    let contact = s.offsets.findIndex((o) => Math.abs(o) < 0.5);
    if (contact < 0) contact = s.offsets.length;
    for (let i = 1; i < contact; i++) if (s.offsets[i] < s.offsets[i - 1] - 0.5) monotonic = false;
    return {
      frames: s.frames,
      visibleFrames: s.visibleFrames,
      minPairPx: s.minPairPx,
      minWallU: s.minWallU,
      maxBelowTargetPx: s.maxBelowTargetPx,
      monotonicDescent: monotonic,
      medianFrameMs: iv[Math.floor(iv.length / 2)] ?? null,
      p95FrameMs: iv[Math.floor(iv.length * 0.95)] ?? null,
      longFrames: iv.filter((v) => v > 25).length,
    };
  });
}

async function addViaUi(page, kind) {
  const names = { single: /^Add single/, mixed: /^Add mixed/, neutral: /^Add Neutral/ };
  await page.getByRole('button', { name: names[kind] }).click();
}

// ─────────────────────────────── tests ───────────────────────────────

await test('E01', 'Lab loads without console/page errors; empty bowl shows 0 memories', async () => {
  const { context, page, errors } = await open();
  const s = await state(page);
  const count = await page.getByTestId('count').innerText();
  await page.screenshot({ path: path.join(EVID, 'E01-empty-bowl-desktop.png') });
  await context.close();
  check(errors.length === 0, `errors: ${errors.join('; ')}`);
  check(s.total === 0 && count === '0 memories collected', `count=${count}`);
  return 'no errors; "0 memories collected"';
});

const timingRuns = [];
await test('E02', 'First orb (0→1, Joy): 980ms timeline, centered landing, count updates once at settle', async () => {
  const { context, page } = await open();
  await startSampler(page);
  await addViaUi(page, 'single');
  await sleep(500);
  const midCount = await page.getByTestId('count').innerText();
  await waitIdle(page);
  const sample = await stopSampler(page);
  const run = await lastRun(page);
  const s = await state(page);
  const endCount = await page.getByTestId('count').innerText();
  await sleep(120);
  const after = await page.getByTestId('after-settle').innerText();
  await context.close();
  timingRuns.push(run);
  check(run.reason === 'completed', `reason ${run.reason}`);
  check(run.elapsed >= 960 && run.elapsed <= 1080, `elapsed ${run.elapsed}`);
  check(midCount === '0 memories collected' && endCount === '1 memory collected', `${midCount} → ${endCount}`);
  check(Math.abs(s.items[0].x - 328) < 1e-9, `x=${s.items[0].x}`);
  check(after === '0', `running animations after settle: ${after}`);
  check(sample.maxBelowTargetPx <= 0.5 && sample.monotonicDescent, JSON.stringify(sample));
  return `elapsed ${run.elapsed.toFixed(0)}ms; phases ${JSON.stringify(Object.fromEntries(Object.entries(run.phaseStarts).map(([k, v]) => [k, Math.round(v)])))}; x=328; after-settle anims=0; frames ${sample.frames}, median ${sample.medianFrameMs?.toFixed(1)}ms`;
});

const motionScenarios = [
  { id: 'E03a', seedN: 0, kind: 'single', label: '0→1 single' },
  { id: 'E03b', seedN: 1, kind: 'mixed', label: '1→2 mixed' },
  { id: 'E03c', seedN: 4, kind: 'neutral', label: '4→5 neutral' },
  { id: 'E03d', seedN: 9, kind: 'mixed', label: '9→10 mixed (W08 B)' },
  { id: 'E03e', seedN: 11, kind: 'single', label: '11→12 tier change 47→42' },
  { id: 'E03f', seedN: 15, kind: 'mixed', label: '15→16 dense' },
  { id: 'E03g', seedN: 18, kind: 'single', label: '18→19 tier change 38→34' },
  { id: 'E03h', seedN: 19, kind: 'mixed', label: '19→20 full' },
  { id: 'E03i', seedN: 20, kind: 'single', label: '20→21 overflow' },
];
const motionTable = [];
for (const [vw, vh, tag] of [
  [1536, 1024, 'desktop'],
  [390, 844, 'mobile'],
]) {
  for (const sc of motionScenarios) {
    await test(`${sc.id}-${tag}`, `In-browser motion ${sc.label} @${vw}px: no penetration of orbs/bowl, descent monotonic, rebound stays above target`, async () => {
      const { context, page } = await open({ width: vw, height: vh });
      await seed(page, sc.seedN);
      await startSampler(page);
      await addViaUi(page, sc.kind);
      await waitIdle(page);
      const smp = await stopSampler(page);
      const run = await lastRun(page);
      const s = await state(page);
      const inv = await page.getByTestId('invariants').innerText();
      await context.close();
      motionTable.push({ scenario: sc.label, viewport: tag, ...smp, radius: s.radius, elapsed: run.elapsed, reason: run.reason });
      check(run.reason === 'completed', run.reason);
      check(inv.startsWith('PASS'), inv);
      check(smp.visibleFrames > 10, `only ${smp.visibleFrames} visible frames`);
      check(smp.minPairPx >= -0.5, `orb overlap ${smp.minPairPx.toFixed(2)}px`);
      check(smp.minWallU >= -0.5, `wall slack ${smp.minWallU.toFixed(2)}u`);
      check(smp.maxBelowTargetPx <= 0.5, `below target ${smp.maxBelowTargetPx.toFixed(2)}px`);
      check(smp.monotonicDescent, 'non-monotonic descent');
      return `min orb gap ${smp.minPairPx.toFixed(2)}px, min wall slack ${smp.minWallU.toFixed(2)}u, max below target ${smp.maxBelowTargetPx.toFixed(2)}px, r=${s.radius}, ${smp.frames} frames (median ${smp.medianFrameMs?.toFixed(1)}ms, >25ms: ${smp.longFrames})`;
    });
  }
}

for (const [from, kind] of [[16, 'single'], [20, 'mixed'], [27, 'single']]) {
  await test(`E03s-${from}`, `Stable slot policy (proposal) ${from}→${from + 1} @1536px: no penetration, invariants PASS, all IDs kept`, async () => {
    const { context, page } = await open();
    await page.getByLabel(/Stable/).check();
    await seed(page, from);
    await startSampler(page);
    await addViaUi(page, kind);
    await waitIdle(page);
    const smp = await stopSampler(page);
    const s = await state(page);
    const inv = await page.getByTestId('invariants').innerText();
    await context.close();
    check(inv.startsWith('PASS'), inv);
    check(smp.minPairPx >= -0.5 && smp.minWallU >= -0.5 && smp.maxBelowTargetPx <= 0.5, JSON.stringify(smp));
    check(s.total === from + 1 && s.visibleIds.length === Math.min(20, from + 1), 'counts');
    check(s.items[s.items.length - 1].id === s.ids[s.ids.length - 1], 'newest not in last slot');
    return `min orb gap ${smp.minPairPx.toFixed(2)}px, wall slack ${smp.minWallU.toFixed(2)}u, r=${s.radius}`;
  });
}

await test('E04', 'Rapid ×5 requests: exactly one orb created, 4 rejected by synchronous guard', async () => {
  const { context, page } = await open();
  await seed(page, 3);
  await page.getByRole('button', { name: /Rapid ×5/ }).click();
  const during = await state(page);
  const animEls = await page.locator('[data-animating-id]').count();
  await waitIdle(page);
  const s = await state(page);
  await context.close();
  check(s.total === 4, `total ${s.total}`);
  check(s.rejected === 4, `rejected ${s.rejected}`);
  check(animEls === 1, `animated elements ${animEls}`);
  check(s.runs.length === 1, `runs ${s.runs.length}`);
  return `total 3→4, rejected=4, animated DOM nodes during run=1, runs=1 (active during: ${during.active?.id})`;
});

await test('E05', 'Cancel mid-fall: finalizes once, orb shown at final position, no leftover animations', async () => {
  const { context, page } = await open();
  await seed(page, 5);
  await addViaUi(page, 'mixed');
  await page.waitForFunction(() => window.__orbLab.state.active?.phase === 'falling');
  await page.getByRole('button', { name: 'Cancel active run' }).click();
  await waitIdle(page);
  await sleep(120);
  const s = await state(page);
  const animEls = await page.locator('[data-animating-id]').count();
  const staticEls = await page.locator('[data-orb-id]').count();
  const after = await page.getByTestId('after-settle').innerText();
  const count = await page.getByTestId('count').innerText();
  await context.close();
  check(s.runs.length === 1 && s.runs[0].reason === 'cancelled', JSON.stringify(s.runs.map((r) => r.reason)));
  check(animEls === 0 && staticEls === 6, `anim ${animEls}, static ${staticEls}`);
  check(after === '0' && count === '6 memories collected', `${after} / ${count}`);
  return `reason cancelled at ${s.runs[0].elapsed.toFixed(0)}ms; 6 static orbs; 0 running animations`;
});

await test('E06', 'Missing animation finish event (fall paused): watchdog finalizes at ~1180ms', async () => {
  const { context, page } = await open();
  await page.evaluate(() => {
    const orig = Element.prototype.animate;
    Element.prototype.animate = function (k, o) {
      const a = orig.call(this, k, o);
      if (o && o.duration === 430) a.pause(); // finished never resolves
      return a;
    };
  });
  await seed(page, 2);
  await addViaUi(page, 'single');
  await waitIdle(page, 4000);
  const s = await state(page);
  await context.close();
  const r = s.runs[0];
  check(s.runs.length === 1 && r.reason === 'watchdog', r.reason);
  check(r.elapsed >= 1170 && r.elapsed <= 1300, `elapsed ${r.elapsed}`);
  check(s.total === 3, `total ${s.total}`);
  return `watchdog at ${r.elapsed.toFixed(0)}ms; orb finalized; total 3`;
});

await test('E07', 'Viewport resize mid-fall (1536→900): finalize once, rescaled final layout', async () => {
  const { context, page } = await open();
  await seed(page, 7);
  await addViaUi(page, 'single');
  await page.waitForFunction(() => window.__orbLab.state.active?.phase === 'falling');
  await page.setViewportSize({ width: 900, height: 1024 });
  await waitIdle(page);
  const s = await state(page);
  const inv = await page.getByTestId('invariants').innerText();
  await context.close();
  check(s.runs.length === 1 && s.runs[0].reason === 'resize', s.runs[0]?.reason);
  check(Math.abs(s.widthPx - 560) < 1, `width ${s.widthPx}`);
  check(inv.startsWith('PASS') && s.total === 8, inv);
  return `reason resize; bowl 656→${s.widthPx}px; 8 orbs; invariants PASS`;
});

await test('E08', 'Hidden page (visibilitychange) mid-run: finalize once', async () => {
  const { context, page } = await open();
  await seed(page, 3);
  await addViaUi(page, 'single');
  await page.waitForFunction(() => window.__orbLab.state.active?.phase === 'falling');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await waitIdle(page);
  const s = await state(page);
  await context.close();
  check(s.runs.length === 1 && s.runs[0].reason === 'hidden', s.runs[0]?.reason);
  check(s.total === 4, `total ${s.total}`);
  return `reason hidden at ${s.runs[0].elapsed.toFixed(0)}ms; total 4`;
});

await test('E09', 'prefers-reduced-motion from start: no closing/fall animation, final state immediately', async () => {
  const { context, page } = await open({ reducedMotion: 'reduce' });
  await seed(page, 6);
  const n0 = await page.evaluate(() => document.getAnimations().length);
  await addViaUi(page, 'mixed');
  await waitIdle(page, 1000);
  const s = await state(page);
  const count = await page.getByTestId('count').innerText();
  const n1 = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  const sim = await page.locator('.sim-modal').count();
  await page.screenshot({ path: path.join(EVID, 'E09-reduced-motion-final.png') });
  await context.close();
  check(s.runs[0].reason === 'reduced-motion' && s.runs[0].elapsed < 20, JSON.stringify(s.runs[0]));
  check(count === '7 memories collected' && n1 === 0 && sim === 0, `${count} anims=${n1} sim=${sim} (before ${n0})`);
  return `elapsed ${s.runs[0].elapsed.toFixed(1)}ms; count 7 immediately; 0 running animations; no simulated modal`;
});

await test('E10', 'Reduced motion switched on mid-run: finalize once, same final state', async () => {
  const { context, page } = await open();
  await seed(page, 6);
  await addViaUi(page, 'single');
  await page.waitForFunction(() => window.__orbLab.state.active?.phase === 'falling');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await waitIdle(page);
  const s = await state(page);
  await context.close();
  check(s.runs.length === 1 && s.runs[0].reason === 'reduced-motion', s.runs[0]?.reason);
  check(s.total === 7, `${s.total}`);
  return `reason reduced-motion at ${s.runs[0].elapsed.toFixed(0)}ms`;
});

await test('E11', 'Seeding restored data never plays a fall; replay re-runs motion without changing data', async () => {
  const { context, page } = await open();
  await seed(page, 20);
  await sleep(300);
  const s1 = await state(page);
  const anim = await page.locator('[data-animating-id]').count();
  await page.getByRole('button', { name: 'Replay newest' }).click();
  await waitIdle(page);
  const s2 = await state(page);
  await context.close();
  check(s1.runs.length === 0 && anim === 0, 'restored data animated');
  check(s2.total === 20 && s2.runs.length === 1 && s2.runs[0].reason === 'completed', JSON.stringify(s2.runs));
  check(JSON.stringify(s1.items) === JSON.stringify(s2.items), 'layout changed by replay');
  return `seed 20: 0 runs; replay: completed in ${s2.runs[0].elapsed.toFixed(0)}ms (no modal), layout identical, total 20`;
});

await test('E12', 'Overflow 20→21 and 40: last 20 visible, all logical IDs preserved, accurate total', async () => {
  const { context, page } = await open();
  await seed(page, 20);
  await addViaUi(page, 'single');
  await waitIdle(page);
  const s21 = await state(page);
  const note = await page.getByTestId('overflow-note').innerText();
  await page.screenshot({ path: path.join(EVID, 'E12-overflow-21-desktop.png') });
  await seed(page, 40);
  const s40 = await state(page);
  await context.close();
  check(s21.total === 21 && s21.visibleIds.length === 20 && s21.hiddenIds.join() === 'syn-0001', JSON.stringify(s21.hiddenIds));
  check(s21.ids.length === 21 && new Set(s21.ids).size === 21, 'ids');
  check(note === 'Showing 20 of 21 memories.', note);
  check(s40.total === 40 && s40.visibleIds[0] === 'syn-0021' && s40.hiddenIds.length === 20, 'seed 40');
  return `21: hidden [syn-0001], note "${note}"; 40: visible syn-0021…syn-0040, 20 hidden, total 40`;
});

await test('E13', 'Deterministic layout for identical ordered inputs (reload + reseed)', async () => {
  const a = await open();
  await seed(a.page, 16);
  const s1 = await state(a.page);
  await a.page.reload();
  await a.page.waitForFunction(() => !!window.__orbLab);
  await seed(a.page, 16);
  const s2 = await state(a.page);
  await a.context.close();
  check(JSON.stringify(s1.items) === JSON.stringify(s2.items), 'differs');
  return `16-orb layout byte-identical across reload (r=${s1.radius})`;
});

const responsive = [];
for (const [vw, vh, expectW] of [
  [1536, 1024, 656],
  [1024, 768, 656],
  [1023, 900, 560],
  [820, 1000, 560],
  [768, 1000, 560],
  [767, 900, 310],
  [390, 844, 310],
  [320, 640, 288],
]) {
  await test(`E14-${vw}`, `Responsive ${vw}×${vh}: bowl ${expectW}px, no horizontal scroll, 20 orbs valid`, async () => {
    const { context, page } = await open({ width: vw, height: vh });
    await seed(page, 20);
    await sleep(150);
    const s = await state(page);
    const inv = await page.getByTestId('invariants').innerText();
    const scroll = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    const stroke = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid=bowl-stage] svg path')).strokeWidth);
    const diam = await page.evaluate(() => document.querySelector('[data-orb-id]').getBoundingClientRect().width);
    await page.locator('section.frame').screenshot({ path: path.join(EVID, `E14-${vw}x${vh}-20orbs.png`) });
    await seed(page, 9);
    await sleep(100);
    await page.locator('section.frame').screenshot({ path: path.join(EVID, `E14-${vw}x${vh}-9orbs.png`) });
    await context.close();
    responsive.push({ viewport: `${vw}×${vh}`, bowl: s.widthPx, stroke, orbDiameter20: diam });
    check(Math.abs(s.widthPx - expectW) < 1, `bowl ${s.widthPx}`);
    check(scroll.sw <= scroll.iw, `horizontal scroll ${scroll.sw} > ${scroll.iw}`);
    check(inv.startsWith('PASS'), inv);
    return `bowl ${s.widthPx.toFixed(0)}px, stroke ${stroke}, 20-orb diameter ${diam.toFixed(1)}px, scrollWidth ${scroll.sw}≤${scroll.iw}`;
  });
}

await test('E15', 'Hover / focus / selected rings do not change orb geometry', async () => {
  const { context, page } = await open();
  await seed(page, 9);
  const orb = page.locator('[data-orb-id="syn-0005"]');
  const r0 = await orb.boundingBox();
  await orb.hover();
  await sleep(200);
  const r1 = await orb.boundingBox();
  await page.locator('section.frame').screenshot({ path: path.join(EVID, 'E15-hover.png') });
  await orb.click();
  await sleep(200);
  const pressed = await orb.getAttribute('aria-pressed');
  const r2 = await orb.boundingBox();
  await page.mouse.move(5, 5);
  await page.keyboard.press('Tab');
  await orb.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await sleep(200);
  const r3 = await orb.boundingBox();
  const name = await orb.getAttribute('aria-label');
  await page.locator('section.frame').screenshot({ path: path.join(EVID, 'E15-selected-and-focus.png') });
  await context.close();
  const same = (a, b) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.width - b.width) < 0.01;
  check(same(r0, r1) && same(r0, r2) && same(r0, r3), 'geometry changed');
  check(pressed === 'true', `aria-pressed ${pressed}`);
  return `bounding box unchanged across hover/selected/focus; aria-pressed=true; name "${name}"`;
});

await test('E16', 'StrictMode: one add → exactly one run and one animated node', async () => {
  const { context, page } = await open();
  await addViaUi(page, 'single');
  const n = await page.locator('[data-animating-id]').count();
  await waitIdle(page);
  const s = await state(page);
  await context.close();
  check(n === 1 && s.runs.length === 1 && s.total === 1, `nodes ${n}, runs ${s.runs.length}`);
  return 'animated nodes 1, runs 1, total 1';
});

await test('E17', 'Timing accuracy over 5 consecutive runs (desktop, 1×)', async () => {
  const { context, page } = await open();
  const runs = [];
  for (let i = 0; i < 5; i++) {
    await addViaUi(page, i % 2 ? 'mixed' : 'single');
    await waitIdle(page);
    runs.push((await state(page)).runs[0]);
  }
  await context.close();
  const el = runs.map((r) => r.elapsed);
  const ph = runs.map((r) => r.phaseStarts);
  check(runs.every((r) => r.reason === 'completed'), 'not all completed');
  check(el.every((e) => e >= 975 && e <= 1060), `elapsed ${el.join(',')}`);
  const avg = (k) => ph.reduce((a, p) => a + p[k], 0) / ph.length;
  return `elapsed ${el.map((e) => e.toFixed(0)).join('/')} ms; mean phase starts appearing ${avg('appearing').toFixed(0)}, falling ${avg('falling').toFixed(0)}, settling ${avg('settling').toFixed(0)} ms`;
});

let packingNote = '';
await test('E18', 'Packing performance in browser (cold cache 1–20 and warm)', async () => {
  const { context, page } = await open();
  const vals = [];
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: /Measure packing/ }).click();
    vals.push(await page.getByTestId('packing').innerText());
  }
  await context.close();
  packingNote = vals.join(' | ');
  const coldMax = Math.max(...vals.map((v) => Number(/cold max ([\d.]+)/.exec(v)[1])));
  check(coldMax < 50, `cold max ${coldMax}`);
  return vals[vals.length - 1];
});

// ─────────────────────────── visual evidence ───────────────────────────

async function filmstrip(name, { seedN, kind, width = 1536, height = 1024, frames }) {
  const { context, page } = await open({ width, height });
  await seed(page, seedN);
  await page.selectOption('select', '10'); // 10× slow motion for frame capture only
  await sleep(100);
  const frame = page.locator('section.frame');
  const t0 = Date.now();
  await addViaUi(page, kind);
  const shots = [];
  for (const [label, at] of frames) {
    const wait = at - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    const file = path.join(EVID, `${name}-${String(shots.length + 1).padStart(2, '0')}.png`);
    await frame.screenshot({ path: file });
    shots.push({ label, file: path.basename(file) });
  }
  await waitIdle(page, 15000);
  await context.close();
  return shots;
}
// At 10×: closing 0–1800, appear 1800–3000, fall 3000–7300, settle 7300–9800.
const W08_FRAMES = [
  ['01 save success · modal open (0ms)', 100],
  ['02 modal closing (~90ms)', 900],
  ['03 orb appears (~240ms)', 2500],
  ['04 falling (~430ms)', 4300],
  ['05 falling (~600ms)', 6100],
  ['06 contact / rebound (~760ms)', 7650],
  ['07 settled (980ms)', 10300],
];
const strips = {};
strips.firstOrb = await filmstrip('F1-first-orb-joy', { seedN: 0, kind: 'single', frames: W08_FRAMES });
strips.mixed9to10 = await filmstrip('F2-9to10-joy-nostalgia', { seedN: 9, kind: 'mixed', frames: W08_FRAMES });
strips.mobile19to20 = await filmstrip('F3-mobile-19to20', { seedN: 19, kind: 'mixed', width: 390, height: 844, frames: W08_FRAMES });

{
  const { context, page } = await open();
  await seed(page, 12);
  await page.getByLabel('Show collision geometry').check();
  await page.locator('section.frame').screenshot({ path: path.join(EVID, 'G1-geometry-overlay-12.png') });
  await seed(page, 20);
  await page.locator('section.frame').screenshot({ path: path.join(EVID, 'G2-geometry-overlay-20.png') });
  await page.screenshot({ path: path.join(EVID, 'G3-lab-full-page.png'), fullPage: true });
  await context.close();
}

writeFileSync(
  path.join(EVID, 'e2e-results.json'),
  JSON.stringify({ meta, results, motionTable, responsive, timingRuns, packingNote, strips }, null, 2),
);
const fails = results.filter((r) => r.result === 'FAIL').length;
console.log(`\n${results.length - fails} passed, ${fails} failed · Chrome ${meta.chrome}`);
await browser.close();
server.close();
process.exit(fails ? 1 : 0);
