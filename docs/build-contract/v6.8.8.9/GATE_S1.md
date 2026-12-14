# v6.8.8.9 session 1: gate report

## Gate 0

| Item | Status | Where |
|---|---|---|
| 0.1 PLAN.md and SESSION_1.md saved unchanged | DONE | `docs/build-contract/v6.8.8.9/PLAN.md`, `docs/build-contract/v6.8.8.9/SESSION_1.md` (commit d862b3be) |
| 0.2 A file a script starts as a process is an input of that script | DONE | see below |
| 0.3 The sweep of spawn, fork and execFile targets | DONE | table below |
| 0.4 Commands Ty is given are tested | DONE | see below |
| 0.5 The stale test carried from v6.8.8.8 (planner's addendum of 12-14, Ty's ruling) | DONE | `tests/live-session/tai-native-broker.ts:31` expected the stand-in Senses manifest to end at 'apps', 'media'; since session 9 (241ae15e) `scripts/tai-native/fixture-senses.mjs` also declares hands and handsExecutor; it was the one file that failed v6.8.8.8's grid on 12-14 (run 49315145205, 832 of 833). Fixed by adding the two ids. Run in a clean checkout of HEAD (f0eebfa8) with only this edit, because other in-progress work was not yet registered: `node scripts/run-suites.mjs --release current --only tests/live-session/tai-native-broker.ts --no-cache` gave 7 PASS, 0 FAIL in suite live-session (all v685.m1 assertions passed, $0); the run's trailing line was `Bench suites: NATIVE PREFLIGHT FAILED bargein, ambient, voice-input, shortcuts, screen-geometry, scribe, playback, apple-tools (blocking)`, which is the Linux container lacking the native Mac bench and is not part of this test |
| 0.6 PLAN.md replaced by Ty's amended plan | DONE | unchanged (paid brains in Check-up, Health, Activity and Today move to session 2; the desktop bridge is v6.8.8.10 or sooner; no mock-up for the document card). Session 1's gates do not change |

### 0.2 Cause and fix

Cause: the quick lane picked a test only by what it imports or reads by name. `scripts/tai-native/supervisor.mjs:251` starts `fixture-broker.mjs` from a computed path, so the graph had no edge from a stand-in to the test, and a change to it selected nothing.

Fix (commit d862b3be):

- `scripts/import-graph.mjs:74` `spawnTargets` finds the repo files a source starts as a process (direct, joined from literal parts, or through a constant of the same file). `buildGraph` stores them as `graph.spawns` (`:143-144`).
- `scripts/import-graph.mjs:163` `processInputs`: the files of every process a test, or a file it imports, starts, with each process's own imports. `transitiveInputs` (`:173`) now follows process starts too.
- `scripts/quick-lane.mjs:249` `planQuickLane` builds `started` per test; `:295` picks the test with "starts a process that reaches <file>". This is not counted as direct coverage, so E2 still applies (more tests, never fewer).

Proof: the five Gate 0 tests at the end of `scripts/quick-lane.test.mjs` (`:499-545`; the first is on the real repo). A change to `scripts/tai-native/fixture-senses.mjs` now selects `tests/live-session/tai-native-broker.ts`.

### 0.3 The sweep

Detector as improved after the first raw table (`/tmp/claude-0/s/159086436105/scratchpad/sweep-0.3.md`): nearest constant definition before the call, destructured constants, a joined folder constant, a local wrapper function read at its call sites. "graph" is `buildGraph(root).spawns` at d862b3be. "lane" is whether `processInputs` or `transitiveInputs` of any test from `executableTests(await loadSuites())` plus `scriptTests()` (1015 tests) reaches the target.

54 rows (one per call and target): graph yes 35, no 19; lane yes 49, no 5.

| caller file:line | target | graph | lane |
|---|---|---|---|
| scripts/boot-check.mjs:48 | scripts/with-app-env.mjs | yes | yes |
| scripts/hub-entry-measure.mjs:55 | scripts/with-app-env.mjs | yes | yes |
| scripts/quick-lane.mjs:601 | scripts/check-no-artifacts.mjs | yes | yes |
| scripts/quick-lane.mjs:612 | scripts/boot-check.mjs | yes | yes |
| scripts/quick-lane.mjs:468 | scripts/quick-lane.mjs | no | yes |
| scripts/quick-lane.mjs:403 | scripts/quick-lane.test.mjs | no | no |
| scripts/locai-local-services.mjs:115 | scripts/locai-governor-worker.py | yes | yes |
| scripts/locai-qwen-service.mjs:174 | scripts/locai-qwen-worker.py | yes | yes |
| scripts/locai-pocket-service.mjs:199 | scripts/locai-pocket-worker.py | yes | yes |
| scripts/locai-tai-services.mjs:427 | scripts/tai-speech/build.sh | yes | yes |
| scripts/locai-tai-services.mjs:1093 | scripts/tai-speech/fixture-helper.mjs | yes | yes |
| scripts/tai-native/supervisor.mjs:251 | scripts/tai-native/fixture-broker.mjs | yes | yes |
| scripts/tai-native/fixture-senses.mjs:1200 | scripts/tai-native/fixture-shortcuts.mjs | yes | yes |
| scripts/tai-native/fixture-senses.mjs:1257 | scripts/tai-native/fixture-shortcuts.mjs | yes | yes |
| scripts/tai-native/shortcuts-sim.mjs:43 | scripts/tai-native/fixture-shortcuts.mjs | no | yes |
| scripts/run-bundled-test.mjs:104 | scripts/test-rusage-hook.mjs | yes | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/bargein-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/ambient-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/voice-input-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/shortcuts-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/screen-geometry-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/scribe-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/playback-sim.mjs | no | yes |
| scripts/preflight.mjs:145 | scripts/tai-native/apple-tools-sim.mjs | no | yes |
| scripts/dev-local.mjs:1028 | scripts/bench-run.mjs | yes | yes |
| scripts/build-local.mjs:7 | scripts/check-version.mjs | yes | no |
| scripts/build-local.mjs:7 | scripts/with-app-env.mjs | yes | yes |
| src/utils/bench/runner.ts:34 | scripts/check-version.mjs | no | no |
| src/utils/bench/runner.ts:34 | scripts/run-suites.mjs | no | yes |
| scripts/probe/probes/ci-lib.mjs:12 | scripts/quick-lane.mjs | no | yes |
| scripts/probe/probes/ci-quick-lane.mjs:102 | scripts/quick-lane.mjs | yes | yes |
| scripts/probe/probes/ci-focus.mjs:36 | scripts/quick-lane.mjs | no | yes |
| scripts/probe/probes/ci-preflight.mjs:27 | scripts/preflight.mjs | yes | yes |
| scripts/probe/probes/ci-browser.mjs:74 | scripts/hub-ownership-browser.test.mjs | yes | yes |
| scripts/probe/probes/ci-browser.mjs:85 | scripts/hub-entry-measure.mjs | yes | yes |
| scripts/heal/codeMap.mjs:293 | scripts/run-bundled-test.mjs | no | yes |
| scripts/hub/plan-check.mjs:60 | scripts/hub/planCheckEntry.ts | no | no |
| scripts/modernization-preflight.test.mjs:58 | scripts/run-suites.mjs | yes | yes |
| scripts/with-app-env.test.mjs:77 | scripts/with-app-env.mjs | yes | yes |
| scripts/with-app-env.test.mjs:94 | scripts/with-app-env.mjs | yes | yes |
| scripts/with-app-env.test.mjs:115 | scripts/with-app-env.mjs | yes | yes |
| scripts/preflight-skip.test.mjs:59 | scripts/preflight.mjs | yes | yes |
| scripts/preflight-skip.test.mjs:145 | scripts/preflight.mjs | yes | yes |
| scripts/brand-check.test.mjs:233 | scripts/brand-check.mjs | yes | yes |
| scripts/hub/plan-check.test.mjs:22 | scripts/hub/plan-check.mjs | yes | yes |
| scripts/bench-candidate.test.mjs:24 | scripts/bench-run.mjs | yes | yes |
| scripts/bench-candidate.test.mjs:44 | scripts/bench-run.mjs | yes | yes |
| scripts/check-no-artifacts.test.mjs:52 | scripts/check-no-artifacts.mjs | yes | yes |
| scripts/write-atomic.test.mjs:130 | scripts/write-atomic.mjs | yes | yes |
| scripts/write-atomic.test.mjs:141 | scripts/write-atomic.mjs | yes | yes |
| scripts/write-atomic.test.mjs:157 | scripts/write-atomic.mjs | yes | yes |
| scripts/write-atomic.test.mjs:173 | scripts/write-atomic.mjs | yes | yes |
| scripts/check-auth-invariant.test.mjs:109 | scripts/check-auth-invariant.mjs | no | yes |
| scripts/heal/codeMap.test.mjs:82 | scripts/heal/remote-verify/verify.mjs | no | no |

Rows still "no" (20 rows):

(a) Not reachable statically (graph "no", lane reached some other way unless noted):

- `scripts/quick-lane.mjs:468` -> `scripts/quick-lane.mjs`: the lane starts itself with a variable `self`.
- `scripts/quick-lane.mjs:403` -> `scripts/quick-lane.test.mjs`: the file is the lane's own loop variable `f` (lane also "no", see b).
- `scripts/tai-native/shortcuts-sim.mjs:43` -> `fixture-shortcuts.mjs`: the sim runs a temp copy of the file (`fake`).
- `scripts/preflight.mjs:145` -> the eight `scripts/tai-native/*-sim.mjs` (bargein, ambient, voice-input, shortcuts, screen-geometry, scribe, playback, apple-tools): the path is built at run time into code run with `-e`.
- `src/utils/bench/runner.ts:34` -> `scripts/check-version.mjs`, `scripts/run-suites.mjs`: the command is a parameter set in `src/utils/bench/report.ts`.
- `scripts/probe/probes/ci-lib.mjs:12`, `scripts/probe/probes/ci-focus.mjs:36` -> `scripts/quick-lane.mjs`: the script is a parameter from another file (`runCommand`); `ci-focus` passes it through that wrapper.
- `scripts/heal/codeMap.mjs:293` -> `scripts/run-bundled-test.mjs`: the command is a default parameter built into `-e` code.
- `scripts/hub/plan-check.mjs:60` -> `scripts/hub/planCheckEntry.ts`: the process runs an esbuild output file, not the source (lane also "no", see b).
- `scripts/check-auth-invariant.test.mjs:109` -> `scripts/check-auth-invariant.mjs`: started through a symlink in a temp folder (it is the test's own target, lane yes).
- `scripts/heal/codeMap.test.mjs:82` -> `scripts/heal/remote-verify/verify.mjs`: a temp copy of the file (lane also "no", see b).

(b) Targets no test reaches at all (lane "no"):

- `scripts/quick-lane.test.mjs` (row at `scripts/quick-lane.mjs:403`): a test file the lane runs; no other test starts it.
- `scripts/check-version.mjs` (rows `scripts/build-local.mjs:7` and `src/utils/bench/runner.ts:34`): no test imports, names or starts it. The graph does see the `build-local.mjs` call; no test reaches `build-local.mjs`.
- `scripts/hub/planCheckEntry.ts`: only run as an esbuild bundle (a test of `scripts/hub/plan-check.mjs` runs the script, but the entry is not a static input).
- `scripts/heal/remote-verify/verify.mjs`: `scripts/heal/codeMap.test.mjs` runs a temp copy, so the repo file is not an input.

### 0.4 Probe commands

`scripts/probe/resume-commands.mjs` (`probeCommandsIn` `:9`, `probeCommandProblems` `:23`, `resumeProbeProblems` `:34`) reads every `npm run probe` line in `RESUME.md` and reports a stage or step missing from `scripts/probe/probe-list.json`. Hook: `scripts/preflight.mjs:208` in `runPreflight` adds each problem to `problems`, which become `PREFLIGHT_METADATA` (`:209`), so a wrong probe command fails every push and CI. Test: `scripts/probe/resume-commands.test.mjs`.

## Push check

Run at d862b3be in an isolated worktree with `node --test <file>`, one run each:

| File | Result |
|---|---|
| `scripts/check-no-artifacts.test.mjs` | pass (7 of 7) |
| `scripts/modernization-preflight.test.mjs` | pass (13 of 13) |
| `scripts/preflight-skip.test.mjs` | pass (15 of 15) |
| `scripts/probe/ci-stage.test.mjs` | pass (29 of 29) |
| `scripts/probe/resume-commands.test.mjs` | pass (3 of 3) |
| `scripts/quick-lane-timings.test.mjs` | pass (4 of 4) |
| `scripts/quick-lane.test.mjs` | pass (54 of 54) |
| `scripts/heal/codeMap.test.mjs` | pass (6 of 6) |
| `npx tsc -b` | pass |
| `node scripts/preflight.mjs` | pass (`PREFLIGHT_METADATA_PASS`) |

## Gate A

In progress.
