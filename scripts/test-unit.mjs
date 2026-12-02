// Offline unit-test runner: bundles tests/unit/*.test.ts with 'vitest' aliased to the
// node:test shim, then runs them with `node --test`. Exit code mirrors the test result.
import { readdirSync, rmSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { esbuild } from './esbuild-path.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.tmp/unit');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const entries = readdirSync(path.join(root, 'tests/unit'))
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => path.join(root, 'tests/unit', f));

await esbuild.build({
  entryPoints: entries,
  outdir: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outExtension: { '.js': '.mjs' },
  alias: { vitest: path.join(root, 'tests/support/vitest-shim.ts') },
  external: ['node:*'],
  logLevel: 'warning',
});

const files = readdirSync(out).filter((f) => f.endsWith('.mjs')).map((f) => path.join(out, f));
const reporter = process.argv.includes('--tap') ? 'tap' : 'spec';
const r = spawnSync(process.execPath, ['--test', `--test-reporter=${reporter}`, ...files], { stdio: 'inherit' });
process.exit(r.status ?? 1);
