# Grid modernization: RESUME

Branch `claude/grid-modernization`, from `main` `2cb96156` (v6.8.7.3). It runs alongside the v6.8.7.4 close and touches no
file that branch changed (`git diff --name-only main...origin/claude/locai-v6-8-7-4-gate-0-546rz2`). Ty merges v6.8.7.4
first, then this branch, then starts the grid on `main`.

**Status: READY TO RUN, after one fix on the v6.8.7.4 branch (question 10).** The grid can now complete on the sandbox
Mac. It will run to the end and report **FAIL with five named tests** (questions 3, 4, 5, 8, 9), not because it stopped.
Linux evidence only; the sandbox has not yet compiled this branch's Swift change (diagnostic run 44138977832 is queued
for the VM).

## The runs, one cause each

Read with `node scripts/grid-diagnose.mjs --run <id>`, or with a log saved by `gh run view <id> --log`.

| Run | What | Cause | Kind |
|---|---|---|---|
| 43734884754 | Milestone grid attempt 1 (`main` `25e25e69`, sandbox) | pip had no ready-made Pillow wheel for Python 3.15, tried to compile it and failed. Nothing was tested. | Environment, fixed in v6.8.7.3 |
| 43738723676 | Milestone grid attempt 2 (`61ed832a`, sandbox) | Native preflight: the screen-geometry simulation did not compile. That build's preflight dropped the compiler output, so this log alone cannot say why; the next row does. | See next row |
| 43740736827, 43743421101 | Screen-geometry diagnostic (`f6baa6e6`; `main` `2cb96156`; sandbox) | Apple Swift 6.4.2 rejects `tests/support/screen-geometry/scenarios.swift` lines 23–24: `error: argument passed to call that takes no arguments` at each `CGRect(x:y:width:height:)` written inside an array literal. No error in the product file `ScreenGeometry.swift`. | Test code, **fixed** |

**There is no third milestone-grid run.** `gh run list --workflow milestone-full-grid.yml` ends at attempt 2. The runs
that "failed differently" after attempt 2 are the two screen-geometry diagnostic runs above. They fired on the push and on
the merge to `main`, and were the first logs to carry the compiler's own error.

Earlier grid for comparison: run 43072103525 (2026-11-11, `d6603f98`, GitHub Linux, Swift 6.4.2) ran to the end, 419 of
421 passed, 21 minutes in all.

## What changed on this branch

1. `scripts/grid-diagnose.mjs` (+ test): names the one cause a run stopped on, with the evidence lines (house rule 15).
2. `tests/support/screen-geometry/scenarios.swift`: the G5 window frames are named before the array, in the form the same
   file already uses and Swift 6.4.2 accepted. Same windows, same checks. One change.
3. The grid no longer stops before any test when a native simulation fails. Every simulation is tried and each failure is
   recorded with its compiler output; the run fails and the verify step lists it, but all tests still run and report
   (`scripts/preflight.mjs` `collectNative`, `scripts/run-suites.mjs`, `milestone-full-grid.yml`). Metadata problems
   still stop it.
4. The screen-geometry diagnostic also runs all eight native simulations and fires when Swift scenario files, a
   simulation or the preflight change, so the sandbox compiles a Swift change before Ty starts a grid.
5. `tai-native-rail.tsx` builds again: it mounts the production panels the retired wrapper held.
6. `tai-vision-evidence.tsx`: the private-cloud quota read is not counted as a capture.
7. Documentation: `docs/TESTING.md` (milestone lane on `locai-sandbox`, diagnosis), `docs/TEST_DISPOSITION.md` ("Where
   tests run, and the known failures").

## Verified (Linux container; never owner-Mac acceptance)

- Linux Swift 6.0.3: screen-geometry 5 of 5; `node scripts/preflight.mjs --native` passes all 8 simulations.
- A stand-in failing compiler: 8 simulations recorded FAIL with evidence, the selected test still ran, exit 1, and the
  verify step (lifted from the workflow) refused the run. With real Swift: PASS, and the verify step accepted it.
- `grid-diagnose` on the five real logs names each cause as above; 7 of 7 tests pass. `modernization-preflight.test.mjs` 13 of 13.
- Swift 6.4.2 on the sandbox: **not yet seen.** The diagnostic workflow fires on this branch's Swift change when the
  sandbox VM is on; its run is the receipt.
- **Full grid, this branch** (at `0ee13f18`, Linux, Node 24.22.3, Swift 6.0.3, Pillow 11.3.0, the grid's own command):
  ran to the end in 19 min 39 s. Native preflight PASS (8 of 8). 473 executed, 466 passed, 7 failed. Since then
  `about-locai` and `v686-macos27-readiness` are fixed, and `gallery-radial-preview` needed only full history (the grid
  has it); all three pass. Left: `tai-vision-evidence` (question 3), `v6873-desk-routing` (4), `tai-voice-bargein` (5),
  `tai-persona-registry` (8).
- Quick lane on this branch: ESCALATED (E1, `run-suites.mjs` changed, as expected), FAIL only on `tai-persona-registry` and
  `tai-vision-evidence` (questions 8, 3). `npm run typecheck` and the design rules pass.
- Merging v6.8.7.4 and then this branch onto `main`: no conflicts (simulated).
- **Full grid on that merged tree** (v6.8.7.4 tip `940bfeea` + this branch, with question 10's three claims registered in
  the scratch copy only): ran to the end in 20 min 50 s. Native preflight PASS. 494 executed, 489 passed, 5 failed:
  `tai-vision-evidence` (3), `v6873-desk-routing` (4), `tai-voice-bargein` (5), `tai-persona-registry` (8),
  `v686-macos27-readiness` (9). Without the three claims it stops in the metadata preflight before any test.
- Sandbox Mac, this branch's first push (sandbox CI run 44137806867, macOS 27.2, Apple Swift 6.4.2): the quick lane fails
  only `tai-persona-registry` (question 8), and `evals-package-build` reports `FRAMEWORK_NOT_USED` (no full Xcode; the
  same environmental cause as before, under the new code).

## What cannot run on the sandbox Mac

Nothing in the grid. The grid runs `tests/` and needs Node 24, a Python with a ready-made Pillow 11.3.0 and `swiftc`.
The sandbox has all three. What needs **Apple Intelligence**, a **camera** or **full Xcode** is a probe step, run on Ty's
Mac by the probe stages: `evals-package-build` (full Xcode's `TestingMacros` plugin), the `knowing`, `ready`, `hands`,
`insights`, `pickup` and `onit` stages (Apple's model), and the `desk-*`, `pickup-*` and `hands-*` stages (camera and the real
desk). Details: `docs/TEST_DISPOSITION.md`, "Where tests run".

## The quick lane: why it escalates on every large change

Measured on the v6.8.7.4 tip `940bfeea`:

- **It plans against `origin/main`, not against the push.** Both the sandbox's `ci-quick-lane` probe and
  `lightweight-qualification.yml` compare the whole branch with `main`. So the selection grows with every gate: 308 changed
  files select 249 tests, 1,011 s against the 240 s budget (E4). The 104 protected tests run and 145 are deferred.
- **Registering a new test touches `suites.ts`, which is an E1 "broad" file.** Most gates add a test, so most branches
  carry E1 from their first gate.
- **Mac probe scripts have no tests.** 44 UNCOVERED, nearly all `scripts/probe/probes/*.mjs`, which the probe kit runs on
  Ty's Mac.
- Planned **per push** (each commit against its parent), the same branch mostly fits: of its last 12 commits, 9 plan at
  8–195 s with no E4, and 7 have no escalation at all. E1 comes on the 4 that edit `suites.ts`, and E4 on 3 of those
  (512–785 s). One more is UNCOVERED by probe scripts alone.

## Questions for Ty

1. **Mark four Swift tests so Linux skips them.** `v686-iphone-senses`, `tai-voice-yield`, `v687-hands-rules` and
   `tai-voice-bargein` compile Swift but are not in `REQUIRES_SWIFT_TESTS`. Without Swift they FAIL instead of NOT RUN
   (needs macOS), and the sandbox's Swift-only step never runs them. That is how the screen-geometry error reached the grid
   unseen. **Recommendation:** yes; a three-line change to `src/utils/bench/suites.ts` after v6.8.7.4 merges (that branch
   changes the file).
2. **Remove five checks of Grok-template files that were never in this repository?** `brand-check` (3) and
   `write-atomic` (1) pin the wording of `.grok/skills/og/…` and an archived AGENTS file; `grok-pwa-plugin` (1) asserts a
   Nitro `serverDir` line `vite.config.ts` never had. They fail in every fresh clone. **Recommendation:** yes, remove
   those five checks (house rule 13); keep the rest of each file. `with-app-env` (3) and `check-auth-invariant` (1) need
   the developer's own git-ignored `.grok/app-env.json`. **Recommendation:** rewrite them to use a temporary workspace,
   because `with-app-env` test 6 also fails on a Mac whose file holds provider keys. Nothing removed until you say yes.
3. **`tai-vision-evidence`, the rest of the camera-look case.** After this branch's fix it stops where it opens the manual
   Look diagnostics through "TAI Diagnostics", retired in v6.8.7.2; the pane is now under TAI Tuning › What TAI can do ›
   Vision. On the v6.8.7.4 tip it stops earlier, on the new prompt layout. **Recommendation:** rewrite the navigation and
   the prompt check right after v6.8.7.4 merges (`TaiAppHost.tsx` is that branch's). Until then it fails in the grid.
4. **`v6873-desk-routing`: a product bug, not the test.** Since `c058a6f1` the desk decision is only asked for turns the
   conversation pre-screen flags, and "What is this?" and "Where do I start?" are not flagged, so no desk look is taken.
   This is the likely reason "Where do I start?" was never seen working on your Mac. **Recommendation:** with the desk live,
   a question (ending "?", or starting with what, where, which) gets the desk decision. It fails the same way on the
   v6.8.7.4 tip, and the code (`hybridBrain.ts`, `router/conversation.ts`) is that branch's; fix it there or right after
   the merge, then confirm with `desk2-where-to-start`.
5. **`tai-voice-bargein`: two "known limit still reproduces" checks now fail because the limit is fixed.** Since `5e8f6cd7`
   a recognised "wait …" stops TAI even when the energy gate refuses, so music in the room and a voice on channel 1 now
   interrupt correctly. **Recommendation:** keep measuring the energy gate's limits by giving those scenarios ordinary
   (non-command) speech, and report the command-word path as handled. The file and its scenarios are the v6.8.7.4
   branch's.
6. **The quick lane.** **Recommendation, no change made:** (a) plan each push against the commit before it (the pushed
   "before"), keeping `origin/main` for the pull request; (b) treat a `suites.ts` change that only adds entries to a
   regression list as "a test was registered", not E1; (c) count `scripts/probe/probes/*.mjs` as covered by the probe kit,
   not UNCOVERED. Each changes the selection, so each needs your yes.
7. **The first sandbox grid will not be green** (questions 3, 4, 5 and 8). Do you want those named in
   `KNOWN_FAILING` (executed, reported, not blocking) for that run, or fixed first? **Recommendation:** fix 4 and 5 on the
   v6.8.7.4 branch if it is still open; otherwise list them as known failures with the question number, so one grid run
   gives the whole picture.
8. **`tai-persona-registry`: two instruction senders have no registry entry.** `scripts/probe/probes/pickup-routing-cost.mjs`
   (v6.8.7.3 `ef4e8c12`) carries its own "You are TAI, …" instruction, and it and `scripts/tai-store/noticer.mjs`
   (`d0fa583e`) send model-facing text with no registry entry. **Recommendation:** register both in
   `src/utils/instructions/registry.ts`, and have the probe take its light instruction from `persona.ts` rather than its own
   copy. Those files are the v6.8.7.4 branch's, and it fails the same way on that tip.
9. **`v686-macos27-readiness` after the merge.** Fixed on `main`, but v6.8.7.4 adds a second `#if LOCAI_SDK_27` block to
   `AppleModelModule.swift`, so "one flagged block" will then fail. **Recommendation:** v6.8.7.4 updates that check
   to the blocks it now has.
10. **Must fix before the grid on `main`: v6.8.7.4's own metadata preflight fails.** On its tip `940bfeea`,
    `node scripts/preflight.mjs` stops: `tests/mounted-ui/v6874-allowed.tsx`, `v6874-today.tsx` and
    `v6874-whats-running.tsx` declare claims (`v6874.g6_allowed`, `v6874.g6_today`, `v6874.g5_whats_running`) that are
    not in `SUITE_INTENT["mounted-ui"]` in `src/utils/bench/planIntent.ts`. The grid's readiness step runs that check, so
    the grid would stop before any test. **Recommendation:** the v6.8.7.4 branch adds those three claims to that line
    before its merge (one-line change; checked in a scratch merge, where the preflight then passes). Not done here: that
    line is a single long array, and if both branches edit it, Ty gets a merge conflict.

## When the grid is ready

In order:

1. **v6.8.7.4 registers its three claims** (question 10), so `node scripts/preflight.mjs` passes on its tip. Without it the
   grid stops in its readiness step.
2. **Ty merges v6.8.7.4 into `main`, then this branch.** No conflicts in a simulated merge.
3. **Turn the sandbox VM on.** The queued screen-geometry diagnostic (run 44138977832) then compiles all eight native
   simulations with the sandbox's Swift 6.4.2. If it is green, the Swift fix is proven where it failed. If it is red,
   `node scripts/grid-diagnose.mjs --run 44138977832` names the cause; the grid would still run every test and report it.
4. **Start the grid:** Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow:
   - Use workflow from: **`main`**
   - sha: **`main`'s 40-character tip SHA** after both merges
   - authorization: `AUTHORIZE_FULL_GRID`
   - runner: **`locai-sandbox`**
5. **Expect about 25–35 minutes** (the tests take about 20 minutes on Linux, and the sandbox ran the quick lane's files at the
   same pace; add a few minutes for install, typecheck and build). The workflow's limit is 120 minutes.
6. **Expected verdict: FAIL, complete, with five named tests** (questions 3, 4, 5, 8, 9) unless they are fixed first.
   Anything else is new and is named by `node scripts/grid-diagnose.mjs --run <id>`.
