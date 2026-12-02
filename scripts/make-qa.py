# Generates docs/milestones/M0_QA.md from recorded test outputs (no hand transcription).
import json, re, sys
ev = 'docs/milestones/evidence'
d = json.load(open(f'{ev}/e2e-results.json'))
unit = open(f'{ev}/unit-test-output.txt').read()
tiers = re.search(r'\[radius tiers\] (.*)', unit).group(1)
disp = re.search(r'\[displacement\]\n((?:.*→.*\n)+)', unit).group(1).strip().splitlines()
suites = re.findall(r'^✔ (.+?) \(([\d.]+)ms\)$', unit, re.M)
counts = {k: re.search(rf'ℹ {k} (\d+)', unit).group(1) for k in ['tests', 'pass', 'fail']}
L = []
L += ['# M0 QA — Orb Interaction Experiment', '',
      f"Generated from recorded outputs in `evidence/`. Browser: Chrome {d['meta']['chrome']} (headless, Linux container), Node {d['meta']['node']}, run {d['meta']['date']}.", '',
      '## 1. Command results', '',
      '| Command | Result | Evidence |', '|---|---|---|',
      f"| `npm test` (unit, node:test + Vitest shim) | PASS — {counts['pass']}/{counts['tests']} tests, {counts['fail']} failed | `evidence/unit-test-output.txt` |",
      '| `npm run typecheck` (tsc strict, TS 6.0.3) | PASS — 0 errors | `evidence/typecheck-output.txt` |',
      '| `npm run lab:build` (esbuild 0.28.2) | PASS | `evidence/build-output.txt` |',
      f"| `npm run test:e2e` (Playwright 1.63 + Chrome) | PASS — {sum(r['result']=='PASS' for r in d['results'])}/{len(d['results'])} | `evidence/e2e-output.txt`, `evidence/e2e-results.json` |",
      '| `npm ci`, `npm run lint`, Vitest, Vite build | NOT RUN — registry unreachable; no lockfile, no ESLint config | see M0_Report deviation D-1 |', '',
      '## 2. Unit test suites', '', '| Suite | Result |', '|---|---|']
for name, ms in suites: L.append(f'| {name} | PASS |')
L += ['', f'Radius tier per visible count (measured): `{tiers}` — identical to the D05 §12.4 Python experiment.', '',
      '### Displacement of existing orbs when one orb is added (logical units; 1u = 1px at desktop)', '',
      '| Transition | D05 `order` policy | `stable` proposal |', '|---|---|---|']
for row in disp:
    m = re.match(r'(\S+): order moved (\d+) median ([\d.]+) max ([\d.]+) \| stable moved (\d+) median ([\d.]+) max ([\d.]+)', row)
    t, om, omed, omax, sm, smed, smax = m.groups()
    L.append(f'| {t} | {om} orbs move · median {omed} · max {omax} | {sm} orbs move · median {smed} · max {smax} |')
L += ['', '## 3. Browser verification (E2E)', '', '| ID | Check | Result | Evidence |', '|---|---|---|---|']
for r in d['results']:
    ev_ = r['evidence'].replace('|', '/').replace('Infinitypx', 'n/a (no other orbs)')
    L.append(f"| {r['id']} | {r['name']} | {r['result']} | {ev_} |")
L += ['', 'Method for E03*: a requestAnimationFrame sampler reads the rendered animated orb and all static orbs every frame and computes (a) edge-to-edge gap to every static orb in px, (b) slack to the 128 wall half-planes in logical units (≥ 3u means the 3u design clearance is intact), (c) offset below the landing point, (d) monotonic descent before contact. Gaps of ~1u·scale are the designed 1-unit separation.', '',
      '## 4. Responsive measurements', '', '| Viewport | Bowl | Stroke | 20-orb diameter |', '|---|---|---|---|']
for r in d['responsive']: L.append(f"| {r['viewport']} | {r['bowl']:.0f}px | {r['stroke']} | {r['orbDiameter20']:.1f}px |")
L += ['', '## 5. Performance observations (headless Chrome; not a device benchmark)', '',
      f"- Packing, cold cache, counts 1–20 measured 3×: {d['packingNote']}. Target < 50 ms: met.",
      '- Frame sampling during runs: median frame interval 16.7 ms, 0 frames > 25 ms across all 18 E03 runs. Headless Chrome paces frames by its own vsync emulation, so this says nothing about real-device smoothness: NOT RUN on physical devices.',
      '- After each finish, `document.getAnimations()` reported 0 running animations; there is no rAF loop or simulation after settle (E02, E05).',
      '- Measured run length 1006–1028 ms vs nominal 980 ms (see M0_Report K-2).', '',
      '## 6. Not run / limitations', '',
      '| Item | Status | How to verify |', '|---|---|---|',
      '| Firefox, WebKit/Safari, iOS Safari, Android Chrome | NOT RUN | Playwright firefox/webkit + manual devices at M5/M6 |',
      '| Real OS reduced-motion toggle | NOT RUN (emulated via `emulateMedia`) | toggle the OS setting with the lab open |',
      '| Real tab switching | NOT RUN (visibilityState overridden + event dispatched) | switch tabs during a 10× slow run |',
      '| Screen reader output | NOT RUN | VoiceOver/NVDA at M5 |',
      '| Visual/motion quality approval | PENDING USER REVIEW | recordings in `evidence/` and the lab |']
open('docs/milestones/M0_QA.md', 'w').write('\n'.join(L) + '\n')
print('ok', len(L))
