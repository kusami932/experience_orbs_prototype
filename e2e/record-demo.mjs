// Records real-time (1×) motion clips of the M0 lab with Playwright, converted with ffmpeg.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_DIR ?? '/home/claude/.npm-global/lib/node_modules/playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVID = path.join(root, 'docs/milestones/evidence');
const TMP = path.join(root, '.tmp/video');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await startServer(4173);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });

async function clip(name, { width, height, script }) {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width, height }, recordVideo: { dir: TMP, size: { width, height } } });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4173/');
  await page.waitForFunction(() => !!window.__orbLab);
  const idle = () => page.waitForFunction(() => window.__orbLab.state.active === null, null, { timeout: 5000 });
  const add = async (kind) => {
    const n = { single: /^Add single/, mixed: /^Add mixed/, neutral: /^Add Neutral/ }[kind];
    await page.getByRole('button', { name: n }).click();
    await idle();
    await sleep(450);
  };
  const seed = (n) => page.evaluate((k) => window.__orbLab.seed(k), n);
  const pick = async (first, second) => {
    await page.getByRole('button', { name: `First emotion ${first}` }).click();
    if (second) await page.getByRole('button', { name: `Second emotion ${second}` }).click();
  };
  await sleep(500);
  await script({ page, add, seed, pick, idle });
  await sleep(600);
  await ctx.close();
  const webm = readdirSync(TMP).find((f) => f.endsWith('.webm'));
  const src = path.join(TMP, webm);
  const mp4 = path.join(EVID, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  console.log('wrote', mp4);
}

await clip('V1-desktop-sequence-1x', {
  width: 1440,
  height: 900,
  script: async ({ add, seed, pick }) => {
    await seed(0);
    await sleep(400);
    await pick('Joy', 'Nostalgia');
    await add('single'); // first orb
    await add('mixed');
    await pick('Calm', 'Sadness');
    await add('single');
    await add('mixed');
    await add('neutral');
    await seed(9);
    await sleep(600);
    await pick('Joy', 'Nostalgia');
    await add('mixed'); // W08 B: 9 → 10
    await seed(11);
    await sleep(600);
    await add('single'); // 11 → 12 tier change (snap)
    await seed(19);
    await sleep(600);
    await add('mixed'); // 19 → 20
    await add('single'); // 20 → 21 overflow
  },
});

await clip('V2-mobile-390-sequence-1x', {
  width: 390,
  height: 700,
  script: async ({ add, seed, page }) => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await seed(0);
    await add('single');
    await add('mixed');
    await add('neutral');
    await seed(15);
    await sleep(500);
    await add('mixed');
    await add('single');
  },
});

await clip('V3-slot-policy-order-vs-stable-1x', {
  width: 1440,
  height: 900,
  script: async ({ add, seed, page }) => {
    for (const policy of [/Order \(D05\)/, /Stable/]) {
      await page.getByLabel(policy).check();
      await seed(16);
      await sleep(900);
      await add('single'); // 16 → 17 tier change
      await seed(20);
      await sleep(900);
      await add('mixed'); // 20 → 21 overflow
      await add('single'); // 21 → 22
      await sleep(600);
    }
  },
});

await clip('V4-slow-motion-10x', {
  width: 1440,
  height: 900,
  script: async ({ seed, page, idle }) => {
    await page.selectOption('select', '10');
    await seed(9);
    await sleep(500);
    await page.getByRole('button', { name: /^Add mixed/ }).click();
    await idle().catch(() => undefined);
    await page.waitForFunction(() => window.__orbLab.state.active === null, null, { timeout: 15000 });
  },
});

await browser.close();
server.close();
