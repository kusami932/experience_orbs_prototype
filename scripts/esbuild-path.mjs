// Locates the esbuild and React installations available in this offline environment.
// In a normal checkout (M1+) these come from node_modules after `npm ci`.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

const require = createRequire(import.meta.url);
const CANDIDATES = [
  process.env.ORB_NODE_MODULES,
  new URL('../node_modules', import.meta.url).pathname,
  '/opt/npm-tools/node_modules',
  '/home/claude/.npm-global/lib/node_modules',
].filter(Boolean);

export function resolveModuleDir(name) {
  for (const dir of CANDIDATES) if (existsSync(`${dir}/${name}/package.json`)) return dir;
  throw new Error(`Cannot locate ${name}; set ORB_NODE_MODULES`);
}

export const esbuild = require(`${resolveModuleDir('esbuild')}/esbuild`);
export const nodePaths = [...new Set(['react', 'react-dom', 'esbuild'].map(resolveModuleDir))];
