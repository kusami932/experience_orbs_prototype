# M0 QA — Orb Interaction Experiment

Generated from recorded outputs in `evidence/`. Browser: Chrome 158.0.8127.88 (headless, Linux container), Node v22.23.5, run 2026-12-01T22:02:02.212Z.

## 1. Command results

| Command | Result | Evidence |
|---|---|---|
| `npm test` (unit, node:test + Vitest shim) | PASS — 107/107 tests, 0 failed | `evidence/unit-test-output.txt` |
| `npm run typecheck` (tsc strict, TS 6.0.3) | PASS — 0 errors | `evidence/typecheck-output.txt` |
| `npm run lab:build` (esbuild 0.28.2) | PASS | `evidence/build-output.txt` |
| `npm run test:e2e` (Playwright 1.63 + Chrome) | PASS — 45/45 | `evidence/e2e-output.txt`, `evidence/e2e-results.json` |
| `npm ci`, `npm run lint`, Vitest, Vite build | NOT RUN — registry unreachable; no lockfile, no ESLint config | see M0_Report deviation D-1 |

## 2. Unit test suites

| Suite | Result |
|---|---|
| bowl geometry (D05 §10, §12.2) | PASS |
| collection layout (D05 §12.1) | PASS |
| motion timeline (W08 / D05 §13) | PASS |
| OrbMotionController lifecycle | PASS |
| deterministic packing (D05 §12) | PASS |
| slot assignment policy 'stable' (M0 proposal) | PASS |

Radius tier per visible count (measured): `1:47 2:47 3:47 4:47 5:47 6:47 7:47 8:47 9:47 10:47 11:47 12:42 13:40 14:40 15:40 16:40 17:38 18:38 19:34 20:34` — identical to the D05 §12.4 Python experiment.

### Displacement of existing orbs when one orb is added (logical units; 1u = 1px at desktop)

| Transition | D05 `order` policy | `stable` proposal |
|---|---|---|
| 11→12 | 11 orbs move · median 22.8 · max 35.0 | 11 orbs move · median 22.8 · max 35.0 |
| 12→13 | 12 orbs move · median 10.5 · max 460.2 | 12 orbs move · median 9.9 · max 178.5 |
| 16→17 | 16 orbs move · median 89.4 · max 538.3 | 16 orbs move · median 9.9 · max 18.9 |
| 18→19 | 18 orbs move · median 21.4 · max 36.8 | 18 orbs move · median 21.4 · max 36.8 |
| 20→21 | 19 orbs move · median 205.8 · max 498.0 | 1 orbs move · median 325.1 · max 325.1 |
| 21→22 | 19 orbs move · median 205.8 · max 498.0 | 1 orbs move · median 264.0 · max 264.0 |
| 30→31 | 19 orbs move · median 205.8 · max 498.0 | 1 orbs move · median 396.3 · max 396.3 |

## 3. Browser verification (E2E)

| ID | Check | Result | Evidence |
|---|---|---|---|
| E01 | Lab loads without console/page errors; empty bowl shows 0 memories | PASS | no errors; "0 memories collected" |
| E02 | First orb (0→1, Joy): 980ms timeline, centered landing, count updates once at settle | PASS | elapsed 1018ms; phases {"closing":0,"appearing":184,"falling":318,"settling":751}; x=328; after-settle anims=0; frames 62, median 16.7ms |
| E03a-desktop | In-browser motion 0→1 single @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap n/a (no other orbs), min wall slack 3.01u, max below target 0.00px, r=47, 62 frames (median 16.7ms, >25ms: 0) |
| E03b-desktop | In-browser motion 1→2 mixed @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 1.67px, min wall slack 3.01u, max below target 0.00px, r=47, 62 frames (median 16.7ms, >25ms: 0) |
| E03c-desktop | In-browser motion 4→5 neutral @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 1.04px, min wall slack 3.01u, max below target 0.00px, r=47, 61 frames (median 16.7ms, >25ms: 0) |
| E03d-desktop | In-browser motion 9→10 mixed (W08 B) @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 1.00px, min wall slack 97.37u, max below target 0.00px, r=47, 62 frames (median 16.7ms, >25ms: 0) |
| E03e-desktop | In-browser motion 11→12 tier change 47→42 @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 1.01px, min wall slack 158.10u, max below target 0.00px, r=42, 61 frames (median 16.7ms, >25ms: 0) |
| E03f-desktop | In-browser motion 15→16 dense @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 1.00px, min wall slack 79.17u, max below target 0.00px, r=40, 62 frames (median 16.7ms, >25ms: 0) |
| E03g-desktop | In-browser motion 18→19 tier change 38→34 @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 1.00px, min wall slack 68.30u, max below target 0.00px, r=34, 61 frames (median 16.7ms, >25ms: 0) |
| E03h-desktop | In-browser motion 19→20 full @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 1.16px, min wall slack 3.00u, max below target 0.00px, r=34, 62 frames (median 16.7ms, >25ms: 0) |
| E03i-desktop | In-browser motion 20→21 overflow @1536px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 1.16px, min wall slack 3.00u, max below target 0.00px, r=34, 62 frames (median 16.7ms, >25ms: 0) |
| E03a-mobile | In-browser motion 0→1 single @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap n/a (no other orbs), min wall slack 3.07u, max below target 0.00px, r=47, 62 frames (median 16.7ms, >25ms: 0) |
| E03b-mobile | In-browser motion 1→2 mixed @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 0.82px, min wall slack 3.06u, max below target 0.00px, r=47, 62 frames (median 16.7ms, >25ms: 0) |
| E03c-mobile | In-browser motion 4→5 neutral @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 0.50px, min wall slack 3.05u, max below target 0.00px, r=47, 62 frames (median 16.7ms, >25ms: 0) |
| E03d-mobile | In-browser motion 9→10 mixed (W08 B) @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 0.48px, min wall slack 97.38u, max below target 0.00px, r=47, 62 frames (median 16.7ms, >25ms: 0) |
| E03e-mobile | In-browser motion 11→12 tier change 47→42 @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 0.48px, min wall slack 158.13u, max below target 0.00px, r=42, 62 frames (median 16.7ms, >25ms: 0) |
| E03f-mobile | In-browser motion 15→16 dense @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 0.48px, min wall slack 79.21u, max below target 0.00px, r=40, 61 frames (median 16.7ms, >25ms: 0) |
| E03g-mobile | In-browser motion 18→19 tier change 38→34 @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 0.47px, min wall slack 68.31u, max below target 0.00px, r=34, 62 frames (median 16.7ms, >25ms: 0) |
| E03h-mobile | In-browser motion 19→20 full @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 0.55px, min wall slack 3.01u, max below target 0.00px, r=34, 62 frames (median 16.7ms, >25ms: 0) |
| E03i-mobile | In-browser motion 20→21 overflow @390px: no penetration of orbs/bowl, descent monotonic, rebound stays above target | PASS | min orb gap 0.55px, min wall slack 3.01u, max below target 0.00px, r=34, 61 frames (median 16.7ms, >25ms: 0) |
| E03s-16 | Stable slot policy (proposal) 16→17 @1536px: no penetration, invariants PASS, all IDs kept | PASS | min orb gap 1.00px, wall slack 154.25u, r=38 |
| E03s-20 | Stable slot policy (proposal) 20→21 @1536px: no penetration, invariants PASS, all IDs kept | PASS | min orb gap 1.16px, wall slack 3.00u, r=34 |
| E03s-27 | Stable slot policy (proposal) 27→28 @1536px: no penetration, invariants PASS, all IDs kept | PASS | min orb gap 1.16px, wall slack 3.00u, r=34 |
| E04 | Rapid ×5 requests: exactly one orb created, 4 rejected by synchronous guard | PASS | total 3→4, rejected=4, animated DOM nodes during run=1, runs=1 (active during: syn-0004) |
| E05 | Cancel mid-fall: finalizes once, orb shown at final position, no leftover animations | PASS | reason cancelled at 361ms; 6 static orbs; 0 running animations |
| E06 | Missing animation finish event (fall paused): watchdog finalizes at ~1180ms | PASS | watchdog at 1181ms; orb finalized; total 3 |
| E07 | Viewport resize mid-fall (1536→900): finalize once, rescaled final layout | PASS | reason resize; bowl 656→560px; 8 orbs; invariants PASS |
| E08 | Hidden page (visibilitychange) mid-run: finalize once | PASS | reason hidden at 322ms; total 4 |
| E09 | prefers-reduced-motion from start: no closing/fall animation, final state immediately | PASS | elapsed 0.0ms; count 7 immediately; 0 running animations; no simulated modal |
| E10 | Reduced motion switched on mid-run: finalize once, same final state | PASS | reason reduced-motion at 358ms |
| E11 | Seeding restored data never plays a fall; replay re-runs motion without changing data | PASS | seed 20: 0 runs; replay: completed in 840ms (no modal), layout identical, total 20 |
| E12 | Overflow 20→21 and 40: last 20 visible, all logical IDs preserved, accurate total | PASS | 21: hidden [syn-0001], note "Showing 20 of 21 memories."; 40: visible syn-0021…syn-0040, 20 hidden, total 40 |
| E13 | Deterministic layout for identical ordered inputs (reload + reseed) | PASS | 16-orb layout byte-identical across reload (r=40) |
| E14-1536 | Responsive 1536×1024: bowl 656px, no horizontal scroll, 20 orbs valid | PASS | bowl 656px, stroke 4px, 20-orb diameter 68.0px, scrollWidth 1536≤1536 |
| E14-1024 | Responsive 1024×768: bowl 656px, no horizontal scroll, 20 orbs valid | PASS | bowl 656px, stroke 4px, 20-orb diameter 68.0px, scrollWidth 1024≤1024 |
| E14-1023 | Responsive 1023×900: bowl 560px, no horizontal scroll, 20 orbs valid | PASS | bowl 560px, stroke 3px, 20-orb diameter 58.0px, scrollWidth 1023≤1023 |
| E14-820 | Responsive 820×1000: bowl 560px, no horizontal scroll, 20 orbs valid | PASS | bowl 560px, stroke 3px, 20-orb diameter 58.0px, scrollWidth 820≤820 |
| E14-768 | Responsive 768×1000: bowl 560px, no horizontal scroll, 20 orbs valid | PASS | bowl 560px, stroke 3px, 20-orb diameter 58.0px, scrollWidth 768≤768 |
| E14-767 | Responsive 767×900: bowl 310px, no horizontal scroll, 20 orbs valid | PASS | bowl 310px, stroke 2px, 20-orb diameter 32.1px, scrollWidth 767≤767 |
| E14-390 | Responsive 390×844: bowl 310px, no horizontal scroll, 20 orbs valid | PASS | bowl 310px, stroke 2px, 20-orb diameter 32.1px, scrollWidth 390≤390 |
| E14-320 | Responsive 320×640: bowl 288px, no horizontal scroll, 20 orbs valid | PASS | bowl 288px, stroke 2px, 20-orb diameter 29.8px, scrollWidth 320≤320 |
| E15 | Hover / focus / selected rings do not change orb geometry | PASS | bounding box unchanged across hover/selected/focus; aria-pressed=true; name "Test orb 0005, Nostalgia" |
| E16 | StrictMode: one add → exactly one run and one animated node | PASS | animated nodes 1, runs 1, total 1 |
| E17 | Timing accuracy over 5 consecutive runs (desktop, 1×) | PASS | elapsed 1020/1011/1027/1028/1025 ms; mean phase starts appearing 192, falling 326, settling 759 ms |
| E18 | Packing performance in browser (cold cache 1–20 and warm) | PASS | cold total 9.10 ms · cold max 2.70 ms · warm max 0.000 ms |

Method for E03*: a requestAnimationFrame sampler reads the rendered animated orb and all static orbs every frame and computes (a) edge-to-edge gap to every static orb in px, (b) slack to the 128 wall half-planes in logical units (≥ 3u means the 3u design clearance is intact), (c) offset below the landing point, (d) monotonic descent before contact. Gaps of ~1u·scale are the designed 1-unit separation.

## 4. Responsive measurements

| Viewport | Bowl | Stroke | 20-orb diameter |
|---|---|---|---|
| 1536×1024 | 656px | 4px | 68.0px |
| 1024×768 | 656px | 4px | 68.0px |
| 1023×900 | 560px | 3px | 58.0px |
| 820×1000 | 560px | 3px | 58.0px |
| 768×1000 | 560px | 3px | 58.0px |
| 767×900 | 310px | 2px | 32.1px |
| 390×844 | 310px | 2px | 32.1px |
| 320×640 | 288px | 2px | 29.8px |

## 5. Performance observations (headless Chrome; not a device benchmark)

- Packing, cold cache, counts 1–20 measured 3×: cold total 16.60 ms · cold max 3.80 ms · warm max 0.000 ms | cold total 9.50 ms · cold max 3.10 ms · warm max 0.100 ms | cold total 9.10 ms · cold max 2.70 ms · warm max 0.000 ms. Target < 50 ms: met.
- Frame sampling during runs: median frame interval 16.7 ms, 0 frames > 25 ms across all 18 E03 runs. Headless Chrome paces frames by its own vsync emulation, so this says nothing about real-device smoothness: NOT RUN on physical devices.
- After each finish, `document.getAnimations()` reported 0 running animations; there is no rAF loop or simulation after settle (E02, E05).
- Measured run length 1006–1028 ms vs nominal 980 ms (see M0_Report K-2).

## 6. Not run / limitations

| Item | Status | How to verify |
|---|---|---|
| Firefox, WebKit/Safari, iOS Safari, Android Chrome | NOT RUN | Playwright firefox/webkit + manual devices at M5/M6 |
| Real OS reduced-motion toggle | NOT RUN (emulated via `emulateMedia`) | toggle the OS setting with the lab open |
| Real tab switching | NOT RUN (visibilityState overridden + event dispatched) | switch tabs during a 10× slow run |
| Screen reader output | NOT RUN | VoiceOver/NVDA at M5 |
| Visual/motion quality approval | PENDING USER REVIEW | recordings in `evidence/` and the lab |
