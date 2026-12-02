# Gate 0: CI covers what the grid covers (session 1)

**Checkpoint: green on the VM.** Sandbox CI run 46903751670 on commit d9bd3369 passed. The native steps were not exercised by this push.

## What was built

Commit d9bd3369. In both the `ci` and `sandbox-ci` stages:

- `ci-preflight` runs `node scripts/preflight.mjs` on every push, as its own named check. It covers the test inventory and the plan claims, and names each problem.
- `ci-native-bargein`, `ci-native-ambient`, `ci-native-voice-input` and `ci-native-shortcuts` run the four native simulations the way the grid does (`runNativeSimulation`, one list in `preflight.mjs`). They run only when the push changes something under `scripts/tai-native/`. Otherwise each reports NOT APPLICABLE with the code `NATIVE_UNCHANGED`.
- The kit passes a step's definition to its module as `ctx.step`. A test for the new stage is in `scripts/probe/ci-stage.test.mjs`.

## The result

- Run 46903751670, commit d9bd3369, conclusion: success.
- Wall time of the run: 6 min 12 s (created 14:32:20, updated 14:38:32 on 12-02).
- Quick lane: 61 s for the step (the Budget line says "quick lane 60 s"; lane time 60.4 s). 79 files, 79 passed, 0 failed, 0 flaky, 0 deferred, in 3 lane processes on 4 cores.
- The probe stage step took 5 min 43 s in all. Receipt validity: VALID. Counts: 9 pass, 0 fail, 0 not run, 5 not applicable.
- The run before it, 46902438214 (commit d90a813d, the PLAN.md push), also succeeded, in 5 min 33 s.

| id | status | code | key metrics |
|---|---|---|---|
| kit-self-check | pass | OK | |
| ci-typecheck | pass | OK | 0 errors, 29 s |
| ci-build | pass | OK | 94 s |
| native-apps-build | pass | OK | built, ad hoc signed |
| browser-sim-mac | pass | OK | 32 of 32 steps |
| evals-package-build | not applicable | NEEDS_FULL_XCODE | |
| ci-swift-tests | pass | OK | 16 of 16 files, 138 s |
| ci-preflight | pass | OK | 625 tests, 7.0 s |
| ci-native-bargein | not applicable | NATIVE_UNCHANGED | |
| ci-native-ambient | not applicable | NATIVE_UNCHANGED | |
| ci-native-voice-input | not applicable | NATIVE_UNCHANGED | |
| ci-native-shortcuts | not applicable | NATIVE_UNCHANGED | |
| ci-quick-lane | pass | OK | 79 of 79 files, 61 s |
| design-lint | pass | OK | |

`ci-preflight` passed and saw 625 tests. This push did not change `scripts/tai-native/`, so the four native simulations did not run on the VM. They are first exercised by a push that changes `scripts/tai-native/`. Until then they are built, not seen.

## Baseline

v6.8.8.4's grid run 46799722763: 625 of 625 files, all native simulations passed (PLAN.md). The preflight count of 625 here matches it. The quick lane still runs 79 files, not the grid's whole selection; the grid is not dispatched from Linux.

## Failed or did not run

Nothing failed. Five checks did not run: the four `ci-native-*` (NATIVE_UNCHANGED, expected) and `evals-package-build` (NEEDS_FULL_XCODE, as before this gate).
