# Milestone Completion Report — M0 Orb Interaction Experiment

**Milestone:** M0 — Orb Interaction Experiment
**Baseline / Commit:** No git repository in the M0 environment; this source snapshot (`experience-orbs-m0.zip`, 2026-12-01) is the checkpoint. Suggested tag after approval: `milestone-m0`.
**Reference Versions:** PRD v1.0 · Revised Feature Specs v1.0 · Wireframe Reference Guide v1.0 · Global Design System v1.0 · Design Tokens (04) · Technical Specification v1.0 · Development Milestones v1.0 · Master Implementation Prompt v1.0
**Implementation Status:** Review. Technical checks complete; visual approval pending your review.

---

## 1. Reference audit

| Ref | Status | Notes |
|---|---|---|
| D01 Final PRD | Available | §4, §5, §9 read |
| D02 Revised F01–F10 | Available | F03, F04, F05, F10 used |
| D03 Wireframe package ZIP | Not provided as ZIP | Not needed: M0 needs only W04/W08/W14, supplied as images |
| W04 Wireframe + Interaction Spec | Available (PNG) | Visual + state reference |
| W08 Storyboard + Interaction Spec | Available (PNG) | Timeline and visual comparison |
| W14 Wireframe + Interaction Spec | Available (PNG) | Breakpoints, bowl/orb sizes |
| D03G Reference Guide | Available | Source precedence |
| D04 Design System / D04C Tokens | Available | Tokens copied byte-for-byte to `src/styles/tokens.css` |
| D05 Technical Specification | Available | §10–13, §15–16 implemented |
| D06 Development Milestones | Available | M0 tasks and gate used |
| D07 Master Implementation Prompt | Available | Execution protocol |
| Other W01–W03, W05–W07, W09–W13 | Not required for M0 | — |

No material conflicts blocked implementation. The conflicts and choices that came up are logged in §6.

## 2. Completed tasks (D06 §3 / D07 §18.2)

| Task | Implemented behavior |
|---|---|
| 1. Open transparent U bowl | SVG path `M 0 0 C 20 328, 636 328, 656 0`, `fill="none"`, round caps, no rim, token colour `--color-bowl`, token stroke 4/3/2px with `vector-effect: non-scaling-stroke`. Collision uses the same curve. |
| 2. Flat 2D orbs | Native `<button>` circles with flat fill from emotion tokens. No shadow, gloss, texture or 3D. |
| 3. Single + mixed rendering | `orbFill()`: solid token, or `linear-gradient(var(--orb-gradient-angle), first, second)` in selection order. Neutral is the default. |
| 4. Bowl geometry module | `bowlGeometry.ts`: cubic sampling, 128 cached wall half-planes, wall distance, spawn, stage scale. |
| 5. Deterministic packing | `packing.ts`: D05 reference algorithm (1-unit x scan, r+3 wall/rim clearance, 2r+1 separation, upper contact root, deepest wins, ties → centre → smaller x). Results are cached as a growing greedy prefix per radius. |
| 6. Reachable landing | Each landing is the first vertical contact from spawn. An independent `verifyPlacement()` checks the sweep against every earlier orb plus the wall at spawn and landing. |
| 7–8. Separation, bowl, rim | Enforced by construction and re-verified in unit tests (n = 1–45), in the live diagnostics panel, and per frame in the browser (E03). |
| 9. Adaptive radius | Full tier list `[47,44,42,40,38,36,34,32,30]`. Largest fitting tier chosen at runtime, nothing hard-coded. Measured tiers match the D05 Python run exactly. |
| 10. Motion | `motion.ts`: 180 close (simulated) → 120 appear (opacity 0→1, scale .8→1 at y = −r−12) → 430 quadratic fall (21 samples, x fixed) → 250 settle (2 damped rebounds, always above the landing point). |
| 11. Safe lifecycle | `OrbMotionController`: synchronous reserve guard, monotonic token, per-phase `finished` with abort handling, watchdog at total + 200 ms, exactly-once `finish(reason)` for completed / cancelled / watchdog / resize / hidden / reduced-motion / unmount / animation-error. Stale tokens are ignored and there is no loop after settle. |
| 12. Responsive + reduced motion | ResizeObserver-measured width with uniform scaling. Fluid mode uses `min(var(--bowl-max-width), 100%)`. Reduced motion (system or emulated) finalizes immediately with no motion. |
| Experiment controls | Add single / mixed / Neutral, Rapid ×5, seed 0/1/5/11/12/16/19/20/21/40 or any count, reset, replay newest, cancel, stage width (fluid/656/560/310/288), reduced-motion emulation, 1×/4×/10× slow motion, modal-exit simulation, geometry overlay, packing timer, run log. Everything lives under `experiments/` only. |

## 3. Changed files

| File | Responsibility |
|---|---|
| `src/orb-engine/bowlGeometry.ts` | Normalized geometry, wall half-planes (reusable in M3) |
| `src/orb-engine/packing.ts` | Packing, radius choice, invariant verifier (reusable) |
| `src/orb-engine/layout.ts` | Last-20 window, ID↔slot mapping (`order` / `stable`), layout diff (reusable) |
| `src/orb-engine/motion.ts` | Keyframes, token parsing, `OrbMotionController` (reusable) |
| `src/domain/emotions.ts` | Emotion enum, labels, fill (reusable) |
| `src/components/collection/MemoryBowl.tsx` + `.module.css` | Bowl stage, static orb buttons, transient animated orb (reusable) |
| `src/hooks/useReducedMotion.ts`, `useElementSize.ts` | Media query + ResizeObserver hooks (reusable) |
| `src/styles/tokens.css`, `global.css` | Copied tokens; base reset |
| `experiments/m0-orb-lab/*` | Dev-only lab, fixtures, geometry overlay, lab CSS |
| `tests/unit/*.test.ts`, `tests/support/vitest-shim.ts` | 107 unit tests; offline Vitest-compatible shim |
| `e2e/m0.e2e.mjs`, `e2e/record-demo.mjs`, `e2e/serve.mjs` | Browser verification, video capture, static server |
| `scripts/*` | Offline build/serve, unit runner, filmstrip and QA generators |
| `types/react-shim.d.ts` | Temporary React typings (delete at M1) |
| `package.json`, `tsconfig.json`, `vite.config.ts` (not executed), `README.md` | Project config |

## 4. Run instructions

```sh
unzip experience-orbs-m0.zip && cd experience-orbs
# Option A — prebuilt lab
npx serve dist-lab        # or: node e2e/serve.mjs 4173
# Option B — from source (needs react, react-dom, esbuild, typescript, playwright resolvable)
npm run lab:dev           # http://localhost:5173
npm test && npm run typecheck && npm run test:e2e
```

## 5. Verification results (summary — full tables in `M0_QA.md`)

| Test ID | Acceptance criterion (D06 M0) | Method | Result | Evidence |
|---|---|---|---|---|
| U-PACK | All N = 1–20 fit; no overlap, wall/rim violation or sweep collision | unit, `verifyPlacement`, tolerance 1e-6 | PASS | unit-test-output |
| U-DET / E13 | Deterministic for identical ordered IDs | unit (cache cleared) + browser reload | PASS | byte-identical layouts |
| U-RAD | Largest fitting radius chosen; fallback correct | unit: every larger tier fails for that n | PASS | tiers table |
| U-OVF / E12 | 21 and 40: all logical IDs kept; last 20 shown | unit + browser | PASS | hidden `[syn-0001]` at 21 |
| U-FIRST / E02 | First orb centred at bottom | x = 328.0 exactly | PASS | filmstrip-firstOrb |
| E03 ×18 | No penetration during motion; descent monotonic; rebound never below target | per-frame sampler, desktop + 390px, 9 scenarios | PASS | min gap ≥ 0.47px (designed 1u gap), wall slack ≥ 3.00u, below-target 0.00px |
| E04 | Rapid duplicate requests blocked | Rapid ×5 | PASS | 1 created, 4 rejected |
| E05–E10, U-CTRL | Exactly-once finish on cancel, missing finish, resize, hidden, reduced motion (start/mid) | browser + fake-timer unit tests | PASS | reasons logged once each |
| E02 / E05 | No continuous frame processing after settle | `document.getAnimations()` | PASS | 0 running |
| E17 | Nominal 800 ms (980 ms with close) | 5 runs | PASS (within tolerance) | 1011–1028 ms, see K-2 |
| E18 | Packing < 50 ms or cached | cold 1–20, 3× | PASS | cold max 2.7–3.8 ms, warm ≈ 0 ms |
| E14 ×8 | 656/560/310/288 bowl widths; no horizontal scroll | 1536…320 viewports | PASS | E14-*.png |
| E15 | Hover/selected/focus don't change geometry | bounding boxes | PASS | E15-*.png |
| VIS | User/design reviewer accepts the motion | recordings + live lab | **PENDING YOUR REVIEW** | V1–V4, filmstrips |

**Defect found and fixed during M0:** the CSS minifier rewrote token `180ms` as `.18s`, and the first token parser assumed milliseconds, so in the built lab every run finished 1000× too fast (~72 ms). Browser tests caught it; unit tests had not. The fix is `parseCssDuration()` (ms and s), with a dedicated unit test.

## 6. Visual evaluation (separate from mathematical correctness)

Evidence: `filmstrip-firstOrb.png`, `filmstrip-mixed9to10.png`, `filmstrip-mobile19to20.png`, `V1…V4` videos, `E14-*` screenshots, `G1/G2` geometry overlays.

| Aspect | Observation |
|---|---|
| Falling acceleration | The quadratic fall reads as gravity in 1× video and matches the W08 storyboard frames. No horizontal drift (x fixed), so paths look clean, though a little "on rails". |
| Contact & support | Every orb rests on the bowl or at least one neighbour (geometry overlay). No floating or visible intersection in any capture. |
| Rebound | Bounded and never below the landing point. With D05 values (0.08r ≤ 6u) it is 3.8px on desktop and about 1.8px on mobile, which is subtle and on mobile nearly invisible. W08 allows up to 6–10 CSS px. See Decision 3. |
| Dense collection | 20 orbs form a natural-looking pile. Because the algorithm fills the deepest reachable spot first, upper-row orbs often rest wedged between a steep wall section and a neighbour. They are geometrically supported but look slightly "parked on the slope". This is an aesthetic judgement for you. |
| Radius tier changes | 11→12 and 18→19: whole pile shrinks and shifts slightly (median ~22u). Hidden behind the modal exit, it reads as mild. |
| **Reshuffles (main finding)** | Under the D05 `order` mapping (slot i = i-th visible ID), the pile visibly rearranges its colours at 16→17 (median 89u, max 538u) and on **every** add above 20 (19 of 20 orbs move, median 206u), because every ID shifts one slot. This is a distracting jump, reported rather than hidden. |
| Responsiveness | Same composition at 656/560/310/288px. At ≤ 767px a 20-orb pile has ~30–32px orbs, below the 44px touch target, as D05 anticipated. All Memories (M4) is the accessible path. |

## 7. Known issues

| ID | Issue | Severity | Impact | Reproduction | Required action |
|---|---|---|---|---|---|
| K-1 | D05 `order` slot mapping reshuffles the visible pile at some tier changes and on every add beyond 20 | Major (visual) | Undermines the "watch it join my collection" moment for long-term users | Lab: Slots = Order, Seed 20, Add | Decision 1 |
| K-2 | Measured run 1006–1028 ms vs nominal 980 ms (~1 frame lost at each of 3 phase hand-offs) | Minor | ~4% longer; imperceptible in review | E17 | Optional M3 fix: one combined appear/fall/settle WAAPI animation with keyframe offsets |
| K-3 | Collection orbs below 44px at ≥ ~12 orbs on mobile | Known by design | Direct touch on dense mobile piles is fiddly | E14-390 | All Memories in M4 (already planned) |
| K-4 | Glide option interpolates positions only; the radius change is instant | Minor | Small size pop at tier changes in glide mode | Lab: Reflow = Glide, Seed 11, Add | Decide with Decision 2 |
| K-5 | Under `stable`, beyond 20 the previous newest orb relocates to the freed slot in one snap (up to ~400u) | Minor | One orb changes place behind the modal exit | Lab: Slots = Stable, Seed 20, Add | A short crossfade for that one orb is suggested if Decision 1 = stable |
| K-6 | Not run: Firefox/WebKit/real devices/real OS reduced-motion/real tab switching/screen readers | — | Unknown cross-browser motion quality | — | M5/M6, or a manual run of the lab now |
| K-7 | `stable` mapping is defined over appends. After a delete, the layout is recomputed from the shortened list and may reflow | Minor (M4) | Deletion reflow differs from incremental history | — | Define the delete reflow rule in M4 |
| K-8 | `types/react-shim.d.ts` types JSX attributes loosely | Minor (tooling) | Attribute typos not caught in M0 | — | Replace with @types/react at M1 |

## 8. Specification deviations and decisions log

| # | References | Resolution | Approval |
|---|---|---|---|
| D-1 | D05 §1/D07 §8.1 (Vite, Vitest) vs environment | Registry unreachable. Built with esbuild (Vite's bundler); tests use the Vitest API through a node:test shim; temporary React type shim; no lockfile. Sources stay Vite-compatible (`vite.config.ts` provided, not run). | Needed for M1 toolchain (install, pin, lockfile) |
| D-2 | D05 §12.2 prefers outward-only stroke | Kept the centered stroke: half-stroke is at most 2.28u, under the 3u clearance, at every token width (unit-tested). No visible overlap in captures. | Low risk; your confirmation |
| D-3 | D05 rebound `min(0.08r,6)` units unspecified vs W08 "max 6–10 CSS px" | Interpreted as logical units, giving 3.8px desktop and ~1.8px mobile | See Decision 3 |
| D-4 | D04 focus "outer 2px ring" vs W04 dashed focus ring | Dashed 2px outline, 3px offset (matches the W04 image) | Your confirmation |
| D-5 | D05 snap reflow; D05 order mapping | Both kept as **defaults**. Added opt-in `Glide 180ms` and `Stable slots` for comparison only | Decisions 1–2 |
| D-6 | D05 example anchors the motion node at spawn | Anchored at target with negative translateY (equivalent path, simpler final hand-off) | None (implementation detail) |
| D-7 | D05 overflow disclosure copy `Showing 20 of N memories.` | Shown in the lab only to evaluate it; still unapproved new copy | Product decision at M3/M4 |

## 9. Decisions needed from you

1. **Slot mapping beyond tier changes and overflow.** Keep D05 `order` (simple; pile reshuffles at 16→17 and on every add past 20), or adopt `stable` (same geometry, same visible window, same radii; newest always takes the last slot, so its fall path stays valid; others keep the nearest slot; only 1 orb moves past 20). *Recommendation: adopt `stable`.* This changes a D05 rule, so it needs your approval.
2. **Reflow style at tier changes.** Snap behind the modal exit (D05), or 180 ms glide inside the modal-exit window. *Recommendation: snap.* The modal covers it and the mild cases shrink by only ~11%.
3. **Rebound size.** Keep D05 values (3.8px desktop / 1.8px mobile), or use a CSS-px floor (e.g. first rebound `max(4px, …)`, capped at 6px) so it stays visible on mobile.
4. **Wall-wedged upper orbs.** Acceptable as is, or do you want a refinement experiment (e.g. a small centre bias in the landing score)? Any change to the scoring rule needs approval.

No physics engine is proposed. The deterministic approach produced valid, supported, non-penetrating motion in every tested case. The remaining issues are about slot mapping and tuning, not physics.

## 10. Deferred work (by design)

Production memory form, storage/localStorage, onboarding, detail/edit/delete, All Memories, real modal, focus management across modals, overflow copy approval and production count announcements are M1–M4. Cross-browser/device and screen-reader audits are M5/M6.

## 11. Gate recommendation

**ACCEPT, conditional on Decision 1.** The approved D05 approach (deterministic packing, scripted gravity-like motion, controlled settling) meets every mathematical and lifecycle criterion in a real browser at all required widths, with no physics engine and no persistence. One Major visual issue remains (K-1); the `stable` slot mapping resolves it without touching geometry, capacity or radius tiers. If you choose to keep `order`, I'd recommend **REWORK** instead, so the reshuffle is addressed before M3 builds on it.

## 12. User approval

**Pending** your review of the recordings, the interactive lab, and Decisions 1–4. M1 has not been started.
