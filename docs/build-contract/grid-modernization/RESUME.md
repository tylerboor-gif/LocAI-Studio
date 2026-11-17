# Grid modernization: RESUME

Branch `claude/grid-modernization`. Started from `main` `2cb96156` (v6.8.7.3); `main` with v6.8.7.4 (PR #111, `499cbd89`)
merged in. Ty merges this branch, then starts the milestone grid on `main`.

**Status: READY TO RUN.** The grid completes on the sandbox Mac. Expected verdict: **PASS** with one known failure listed (`v6873-desk-routing`, question 4); every other test green. Evidence: Linux and the sandbox Mac, never owner-Mac acceptance.

## The runs, one cause each

Read with `node scripts/grid-diagnose.mjs --run <id>`, or with a log saved by `gh run view <id> --log`.

| Run | What | Cause | Kind |
|---|---|---|---|
| 43734884754 | Milestone grid attempt 1 (`main` `25e25e69`, sandbox) | pip had no ready-made Pillow wheel for Python 3.15, tried to compile it and failed. Nothing was tested. | Environment, fixed in v6.8.7.3 |
| 43738723676 | Milestone grid attempt 2 (`61ed832a`, sandbox) | Native preflight: the screen-geometry simulation did not compile. That build's preflight dropped the compiler output. | See next row |
| 43740736827, 43743421101, 44138977832, 44171154867 | Screen-geometry diagnostic (sandbox, Apple Swift 6.4.2, Command Line Tools, macOS 27.2) | In this top-level scenario driver, `import Foundation` does not bring CoreGraphics' `CGRect` initializers: every `CGRect(x:y:width:height:)` and `CGRect.null` is rejected ("argument passed to call that takes no arguments"); with `import CoreGraphics` the same line is accepted. | Test code, **fixed** (`#if canImport(CoreGraphics)`) |
| 44171677565 | Screen-geometry diagnostic on the fix (`0a52157d`) | **PASS:** screen-geometry 5 of 5 and all eight native simulations SCRIPTED_PASS on the sandbox, including v6.8.7.4's G5 barge-in scenarios (149), their first compile on a Mac. | Receipt |

**There was no third milestone-grid run.** The runs that "failed differently" after attempt 2 were these diagnostics.

**A correction, plainly.** My first fix (naming the G5 frames before the array) was wrong. The preflight keeps only the last
4000 characters of compiler output, so I saw only the tail of the error list, and the tail moved when the file changed.
Before the second fix I shipped a probe (the diagnostic now type-checks ten `CGRect` forms alone and prints every error in
the real file); the sandbox's answer named the cause, the first change was undone, and the fix was confirmed there.

## What changed on this branch

1. `scripts/grid-diagnose.mjs` (+ test): names the one cause a run stopped on, with the evidence lines.
2. The grid no longer stops before any test when a native simulation fails: every simulation is tried and each failure
   recorded with its compiler output; the run fails and the verify step lists it, but every test still runs and reports.
3. The screen-geometry diagnostic runs all eight native simulations and a `CGRect` probe, and fires when a Swift scenario
   file, a simulation or the preflight changes.
4. `tests/support/screen-geometry/scenarios.swift`: `import CoreGraphics` where it exists.
5. `evals-package-build`: **NOT RUN `NEEDS_FULL_XCODE`** on a Mac with only the Command Line Tools (it failed every
   sandbox run); a Mac with Xcode still builds and grades it.
6. Ty's answers: four Swift tests in `REQUIRES_SWIFT_TESTS` (1); five Grok-template checks removed, the app-env tests on
   temporary workspaces (2); `tai-vision-evidence` follows v6.8.7.4's prompt layout and the Vision fold (3);
   `v6873-desk-routing` in `KNOWN_FAILING` as "question 4" (4); the quick lane plans per push on the sandbox, treats a
   test registration as one, and counts probe steps as the probe kit's (6).
7. Tests that broke when screens were reworked: `tai-native-rail`, `about-locai`, `v686-macos27-readiness`; the barge-in
   Y4 scenario gets ordinary words (finishing v6.8.7.4 G5).
8. Documentation: `docs/TESTING.md`, `docs/TEST_DISPOSITION.md` ("Where tests run, and the known failures").

## Verified

- **Sandbox Mac, Apple Swift 6.4.2, macOS 27.2:** all eight native simulations pass (diagnostic runs 44171677565 and
  44172254804, the second with the Y4 change). **Sandbox CI run 44174589154: 8 pass, 0 fail, 1 NOT RUN**
  (`evals-package-build`, needs full Xcode). That is the first green sandbox CI; the 14 Swift-only test files and the
  quick lane (planned per push) pass there.
- **Full grid on Linux** (Node 24.22.3, Swift 6.0.3, Pillow 11.3.0, the grid's own command) at `cee12938` (merged `main` +
  this branch): ran to the end in 21 min 44 s, native preflight PASS, 495 executed, 493 passed. Failed: `app-root` (the
  v6.8.7.4 close label dropped "Owner smoke: …"; fixed in `8780da2d`, passes) and `v6873-desk-routing` (`KNOWN_FAILING`).
  The workflow's verify step, run on that report: known failure listed as known, native preflight PASS.
- On the merged tree: question 5 (`tai-voice-bargein`) passes after this branch's Y4 change; 8 (`tai-persona-registry`), 9
  (`v686-macos27-readiness`) and 10 (`node scripts/preflight.mjs`) pass as v6.8.7.4 left them.
- Script tests touched here all pass, including the five former "Linux-only" ones; `npm run typecheck` passes.

## What cannot run on the sandbox Mac

Nothing in the grid. What needs **full Xcode** (`evals-package-build`, now NOT RUN there), **Apple Intelligence** or a
**camera** is a probe step on Ty's Mac. Details: `docs/TEST_DISPOSITION.md`, "Where tests run".

## Questions for Ty

1. **Install full Xcode on the sandbox VM?** It would let `evals-package-build` run there instead of NOT RUN.
   **Recommendation: no**, unless the VM gets more room. Xcode needs tens of gigabytes of disk to install, and 8 GB of
   memory is tight for building with it; the VM had 3.6 GB free during the grid attempts, and the grid's own preflight
   wants 2 GB. The check already runs on your Mac (`ci` stage and the check-up probe), which is where it can pass.

Answered and done: the earlier questions 1–10 (Ty, 2026-11-17). Question 4 (desk routing) is carried to the post-Hub Desk
build and listed in `KNOWN_FAILING`.

## When the grid is ready

1. **Ty merges this branch into `main`** (its pull request).
2. **Sandbox VM on.**
3. **Start the grid:** Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow: use workflow from
   **`main`**; sha **`main`'s 40-character tip** after the merge; authorization `AUTHORIZE_FULL_GRID`; runner
   **`locai-sandbox`**.
4. **About 25–35 minutes** (the tests take about 21 minutes on Linux; the sandbox runs them at about the same pace; add
   install, typecheck and build). The workflow's limit is 120 minutes.
5. **Expected:** "ALL BLOCKING CHECKS PASS", with one known failure listed: `tests/live-session/v6873-desk-routing.ts`
   (question 4). Anything else is new: `node scripts/grid-diagnose.mjs --run <id>` names its cause.
