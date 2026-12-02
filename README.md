# Experience Orbs — M0 Orb Interaction Experiment

**Status:** M0 under review. This is not the product: it is an isolated, development-only lab for testing the core orb interaction, plus the reusable orb-engine modules that M3 will import.

## Layout

```text
src/orb-engine/bowlGeometry.ts   normalized bowl (656×246, 118 headroom), 128 wall half-planes
src/orb-engine/packing.ts        deterministic deepest-accessible placement, radius tiers, invariant checker
src/orb-engine/layout.ts         last-20 visible window, slot assignment ('order' = D05, 'stable' = proposal)
src/orb-engine/motion.ts         W08 keyframes + OrbMotionController (token, watchdog, exactly-once finish)
src/domain/emotions.ts           emotion enum, labels, solid / 135° gradient fill from tokens
src/components/collection/       MemoryBowl (SVG bowl + native button orbs) — reusable in M1/M3
src/hooks/                       useReducedMotion, useElementWidth (ResizeObserver)
src/styles/tokens.css            04_Design_Tokens.css copied byte-for-byte
experiments/m0-orb-lab/          DEV-ONLY playground + controls (never ship)
tests/unit/                      Vitest-style unit tests (geometry, packing, layout, slot policy, motion)
e2e/                             Playwright browser checks + video recorder
docs/milestones/                 M0_Report.md, M0_QA.md, evidence/
```

## Run (this repository, offline toolchain used in M0)

Requires Node ≥ 22 with `react`, `react-dom`, `esbuild`, `typescript`, `playwright` resolvable (set `ORB_NODE_MODULES` to a `node_modules` directory if they are not in `./node_modules`).

```sh
npm run lab:dev        # http://localhost:5173  (esbuild watch + serve)
npm run lab:build      # → dist-lab/
npm run lab:preview    # serve dist-lab on http://127.0.0.1:4173
npm test               # unit tests (node:test via the Vitest-compatible shim)
npm run typecheck      # strict tsc
npm run test:e2e       # build + 45 browser checks in Chrome (CHROME_PATH, PLAYWRIGHT_DIR env vars)
```

The prebuilt lab in `dist-lab/` can also be opened through any static file server.

## Toolchain note (M0 deviation D-1)

The package registry was unreachable in the M0 environment, so Vite, Vitest and `@types/react` could not be installed. M0 therefore builds with **esbuild** (the bundler Vite uses internally), and runs the unchanged Vitest-style tests through `tests/support/vitest-shim.ts` on `node:test`. Strict typechecking of components uses the temporary `types/react-shim.d.ts`. At M1: install and pin Vite/Vitest/@types, delete the shim files, and generate `package-lock.json`.

## Storage

None. M0 uses in-memory synthetic records (`syn-0001…`). Nothing is written to localStorage.
