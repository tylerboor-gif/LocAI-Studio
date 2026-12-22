# v6.8.8.11 session 1: report (CI and testing speed-up, and the v6.8.8.10 archive)

From `8a6c6a45` (`main`, v6.8.8.10 merged) on `claude/beautiful-dijkstra-5j1qyg`. Built and checked on Linux; the CI Mac's times are its own run's. No app code, no Swift source, $0, 0 private-cloud calls. Nothing here is owner-Mac acceptance.

## Scope

| Plan item | State |
|---|---|
| Archive v6.8.8.10 (house rule 16) | Done: `archive/build-contracts-to-v6.8.8.10` from `8a6c6a45`; the older folders left the branch in `31963835`; v6.8.8.10 keeps its CLOSEOUT here |
| Remove the legacy v6.8.7.2 diagnostic steps | Built. The Evaluations pre-flight and the SDK dump are out of `sandbox-ci`; `screen-geometry-diagnostic.yml` is retired (the Swift tests cover its simulations) |
| Cache the pinned Python fixture environment | Built. `scripts/ci-python.mjs` keeps one in `~/.locai-ci/python/<key>`, proves every pinned package before each use and rebuilds it when the proof fails; one requirements file serves all three workflows |
| Swift-only tests only on Swift changes | Built as a quick lane rule: any changed `.swift` file or native simulation runs every Swift test. The separate `ci-swift-tests` step (182 to 214 s on every push) is deleted, so the lane is their one owner |
| esbuild compile caching | Left out, on measurement (below; Ty agreed 12-22). The lane skips esbuild's unused analysis instead |
| Fix the slowest tests | Done at their causes (below) |
| Contradictory pre-push rules in `docs/TESTING.md` | Done: one rule, house rule 20's |
| Beyond the plan's list, same goal | One shared queue in place of fixed shards; the four built Swift apps kept between runs (every other file is cleaned as before); the build step no longer repeats the typecheck that ran just before it; the npm step's log is closed before its result is returned |

## What a run cost before

| Part | Seconds |
|---|---|
| Whole job | 600 to 1440 |
| ci-typecheck | about 30 |
| ci-build (four native apps about 79, a second typecheck about 30, Vite 3.5) | 102 to 149 |
| ci-swift-tests, every push | 182 to 214 |
| Quick lane | 177 to 992 |
| Python environment; npm ci | 5 to 6; 6 to 10 |

## The queue and the harness

The three lane processes had fixed lists, and one always finished last. They now take the next file from one queue, longest first. Replayed on the recorded times of four real runs (seconds):

| Run | Files | Fixed lists | Queue | Queue and harness fix |
|---|---|---|---|---|
| 50704989028 | 803 | 765 | 618 | 539 |
| 50724532559 | 810 | 738 | 624 | 544 |
| 50878456321 | 835 | 763 | 645 | 563 |
| 50929018204 | 295 | 375 | 292 | 205 |

A process that hangs now loses only the file it was running, not the rest of its list. A file that no process took is reported as FAILED.

## Why there is no compile cache

**Ty's ruling (2026-12-22): leave the compile cache out**, for the measurement and the disk space it saves.

449 bundles took 1.2 GB. On six real pushes 9 to 27 of the 87 to 730 files run would have matched a kept bundle, which saves 1 to 3 seconds. The runner has 2 to 3 GB free. Skipping the unused analysis takes about a quarter off each compile's overhead, about 20 seconds of work on a full push.

## Slow tests

Seconds to run one file. "Before" is this container, except where the CI Mac is named.

| Test | Before | After | Cause |
|---|---|---|---|
| `v6886-s2b-nodes-colour.ts` | 138 (Mac) | 0.2 | The shared harness searched every source file on every read |
| `v6888-s7-date-words.ts` | 106 (Mac) | under 1 | The same |
| `hands-front.test.mjs` | 70 (Mac) | 0.2 | Sat through the probe's pauses for a Mac's windows to settle |
| `creative-closing-review.ts` | 51 | 0.6 | The 8 s self-test limit, six times (no page can load there) |
| `v6874-floor.ts` | 40 | 2 | Its own real-time waits |
| `website-preview.tsx` | 34 | 1.1 | The 8 s self-test limit, four times |
| `v6853-direct-look.ts` | 33 | 0.6 | The stand-in speech bridge never answered `hello` |
| `v6889-s7-gate-v.ts` | 28 | 7.3 | Independent real-time scenarios ran one after another |
| `v6889-s6-gate-0.ts` | 25 | 7.5 | The same |
| `runtime-ii-network-edge.tsx` | 24 | 5.5 | The acceptance check's patience, ten job runs |
| `app-root.tsx` | 23 | 7.5 | Sat through the app's own timers |
| `v6834-behavior-runtime.tsx` | 20 | 0.2 | The stand-in socket never acknowledged the session |
| `repair-bookkeeping.ts` | 19 | 0.5 | The 8 s self-test limit, twice |
| `v6889-s5-gate-0.ts` | 19 | 2.9 | Teardown waited out stop limits |
| `v6884-turn-taking.ts` | 19 | 0.3 | Its own real-time waits |
| `owner-decision.tsx` | 5 | 0.8 | The scheduler's polls |

Every file prints the same passing checks as before; only their order changed in three of them. Left as they are: `v6885-gate-l-rehearsal.ts` (53 to 67 s, real git work), `v6863-qwen-cancel.ts` and `v6873-bargein-matrix.ts` (real timing is what they prove; a faster rewrite was tried and dropped).

## Defects found on the way, fixed

- `tests/live-session/v6881-shape-math.ts` was missing from the Swift list: its entry had been swallowed by the comment on the line before. A new test checks that every test that can start the Swift compiler is listed.
- `node --test` started from inside another `node --test` ran nothing and exited 0. The lane clears the variable that caused it.
- `runNpmProbe` returned its result before its log was closed. On a crowded machine `ci-stage.test.mjs` failed 6 of 24 runs; after the fix, 0 of 32.

## The review

Three reviewers tried to break the work before the push. Fixed from their findings:

- **A test file could vanish and the lane still pass** (blocker). A claim cut short by a full disk or a kill named no process, and the lane read its missing files from the claims. It now reads them from the rows: every listed file has a row or is FAILED.
- A Swift test that could not run (a broken compiler) was not carried to the next run. It is now.
- An incremental typecheck, tried first, can pass falsely after `npm install` changes a dependency, and in a second folder that links the same `node_modules`. Dropped; the build step's repeated typecheck is removed instead.
- The virtual clock ran on while a hash was made on another thread, so a slow Mac could have reached a time limit first. It now stands still meanwhile.
- A log that could not be opened stalled a step with a lot of output until its limit.
- `v6834-behavior-runtime.tsx`'s new check could not fail; `app-root.tsx`'s "the reset clears it" never could. Both now do.

Left for a session that rebuilds the native apps anyway (any edit to `scripts/tai-native/build.mjs` rebuilds them on your Mac): the build writes an app's stamp a moment after moving the app into place. A CI job killed in that moment, followed by an exact revert of the Swift change, would test the wrong app. Fix: remove the old stamp before the move.

## Checks here

On `8e554742`, before the push: `npx tsc -b` clean; `node scripts/preflight.mjs --runs-ci` PREFLIGHT_METADATA_PASS; its 88 push test files and `package-hygiene.ts` run: 64 script files (899 tests) and 24 bundled files pass. `v6884-turn-native.ts` needs Swift and did not run here, nor on the CI Mac (no Swift changed; see below). Each new or changed guard was shown to fail when the behaviour it protects is taken away.

## The CI run

Run [50960486695](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/50960486695) on `8e554742`: green, first attempt. 8 steps passed, none failed; the quick lane reads ESCALATED (E1) with 107 of 107 files passed and none flaky.

| Part | Before | This run |
|---|---|---|
| Whole job | 600 to 1440 s | 293 s |
| ci-typecheck | about 30 s | 33 s |
| ci-build | 102 to 149 s | 84 s (all four Swift apps built; the next run should reuse them, about 79 s less) |
| Swift tests with no Swift change | 182 to 214 s | 0 |
| Quick lane | 177 to 992 s | 121 s for 107 files; the three processes ended within 2 s of each other |
| Python environment | 5 to 6 s | 6 s (first build; kept for the next run) |

The lane's time is not like for like: this push ran 107 files, and the earlier runs measured above ran 295 to 835. A full-size push should come nearer the queue table's last column. The slowest file is now `v6885-gate-l-rehearsal.ts` at 75 s.

## Not proven here

No Swift changed, so none of the 24 Swift tests ran on the CI Mac in this session. The rule that runs them all when Swift changes is tested here with made-up plans only, and they have not yet run with the changed shared harness; the next Swift change, or the milestone grid, runs them. The kept Swift apps and the kept Python are proven only by a second CI run on the same Mac. The 98 s seen once in `owner-decision.tsx` on the CI Mac was not reproduced, so its cause is not established.
