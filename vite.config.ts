// NOT EXECUTED IN M0 — Vite could not be installed (package registry blocked).
// Intended dev-only entry for the M0 lab once Vite + @vitejs/plugin-react are installed at M1:
//   npx vite experiments/m0-orb-lab
// The lab sources (index.html → ./main.tsx, CSS Modules, ESM) are already Vite-compatible.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  root: 'experiments/m0-orb-lab',
  build: { outDir: '../../dist-lab', emptyOutDir: true },
});
