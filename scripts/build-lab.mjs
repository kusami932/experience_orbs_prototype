// Offline build/serve for the M0 lab using esbuild (the bundler Vite uses internally).
//   node scripts/build-lab.mjs            → production build to dist-lab/
//   node scripts/build-lab.mjs --serve    → dev server with rebuild on http://localhost:5173
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { esbuild, nodePaths } from './esbuild-path.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const labDir = path.join(root, 'experiments/m0-orb-lab');
const outdir = path.join(root, 'dist-lab');
const serve = process.argv.includes('--serve');

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });
const html = readFileSync(path.join(labDir, 'index.html'), 'utf8')
  .replace('<script type="module" src="./main.tsx"></script>', '<script type="module" src="./main.js"></script>')
  .replace('</head>', '    <link rel="stylesheet" href="./main.css" />\n  </head>');
writeFileSync(path.join(outdir, 'index.html'), html);

const options = {
  entryPoints: [path.join(labDir, 'main.tsx')],
  outdir,
  bundle: true,
  format: 'esm',
  target: ['es2022', 'chrome111', 'firefox115', 'safari16'],
  jsx: 'automatic',
  minify: !serve,
  sourcemap: true,
  nodePaths,
  loader: { '.module.css': 'local-css' },
  define: { 'process.env.NODE_ENV': JSON.stringify(serve ? 'development' : 'production') },
  logLevel: 'info',
  metafile: true,
};

if (serve) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: outdir, port: 5173 });
  console.log(`M0 lab: http://localhost:${port}/`);
} else {
  const result = await esbuild.build(options);
  const sizes = Object.entries(result.metafile.outputs)
    .filter(([f]) => !f.endsWith('.map'))
    .map(([f, o]) => `${path.basename(f)} ${(o.bytes / 1024).toFixed(1)} KiB`);
  console.log('built:', sizes.join(', '));
}
