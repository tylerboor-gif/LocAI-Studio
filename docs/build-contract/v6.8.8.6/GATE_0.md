# Gate 0 (session 1): a CI lane that can be trusted

Kickoff: [SESSION_1](SESSION_1.md), section "Gate 0". Branch `claude/trusting-bardeen-2ywdhk`.

**Nothing in this gate has run on the CI Mac yet.** The session's last push runs it. Gate 0's push carries `[skip ci]`. Everything below was run in the container only.

Cost for Ty: paid $0. Private-cloud calls 0.

## Item 1: the last finished run's failed tests run again

*Seen working on the CI Mac in run 47565310027. The carry path ran with nothing to carry. The carry of a failed file is still proven only by the fixture test.*

`scripts/ci-last-failed.mjs` runs as its own step in `.github/workflows/sandbox-ci.yml`, before the probe step. It never fails the job.
- It reads this branch's most recent finished sandbox-ci push run. Finished means success, failure or timed out. A cancelled or skipped run has no verdict, so the run before it is read.
- It downloads that run's kept artifact and reads `quick-lane-failed.json` (every FAILED file, written by `ci-quick-lane.mjs` through `LOCAI_QUICK_FAILED_OUT`) and the receipt's `fail1..N` of every failing step.
- It appends `LOCAI_QUICK_CARRY` to the job's environment. The probe passes it to the lane as `--carry`. `planQuickLane` selects each file as "failed in this branch's last finished sandbox run" (`carried`), in any tier but held.
- A green last run carries nothing. A run cut off with no artifact list carries nothing, and the log says so. That is a limit: a run cancelled before the lane finished tells the next run nothing.
- Fixture: `scripts/quick-lane.test.mjs`, the 12-04 case. `tests/exact-models/frontier-contracts.ts` is not selected by a docs-only change, and is selected when carried.

## Item 2: a model record change runs the tests that name the model

- `RECORD_FILES`: `exactModelContracts.ts`, `geminiArgonContract.ts`, `generativeModelContracts.ts`.
- `recordSpans` cuts a record file into records (from each id line to the next record's id line). `changedRecordIds` compares each record's text at the merge base and now. It returns the ids added, edited or removed.
- Every test whose source (comments stripped) names one of those ids as a whole id is picked (`namesModelId`; `gpt-6.2-sol-fixture` does not match `gpt-6.2-sol`).
- It over-selects by one neighbour when a comment above a record, or a trailing blank line, changes. It never under-selects.
- Fixture: `tests/hub-execution/v6885-s5-sol-astra-lesson.ts` is not selected for a change to `exactModelContracts.ts`, and is selected with `modelIds ['gpt-6.2-sol']`.

## Item 3: no record count

`tests/exact-models/frontier-contracts.ts`: the `EXACT_MODEL_CONTRACTS.length === 11` pin is removed. The by-name requirements stay and are explicit (see `docs/TEST_DISPOSITION.md`, row under "Gate 0 item 3").

## Item 4: the sweep

Report: `/tmp/claude-0/s/951128405517/scratchpad/gate0-research.md`, section A. No real, listed model id is still used as a made-up unknown. The gpt-6.2-* cases were already fixed.

Five made-up ids that a future real model could take are now fixture ids. No assertion changed.
- `gemini-4-xenon` to `gemini-9.9-xenon-fixture`: `tests/hub-execution/v6885-gate-b-models.ts`, `tests/hub-execution/v6885-gate-l-rehearsal.ts`, `scripts/probe/ci-model-integration.test.mjs` (31 hits; Xenon fits the Gemini 4 element names).
- `gpt-7-nova` to `gpt-9.9-nova-fixture`: `tests/model-discovery/lifecycle-registry.tsx`, `tests/model-discovery/discovery-qualification.tsx`.
- `claude-opus-6` to `claude-opus-9-9-fixture` and `grok-5` to `grok-9.9-fixture`: `tests/model-discovery/discovery-qualification.tsx`.
- `gemini-3.5-pro` to `gemini-9.9-pro-fixture`: `tests/storage-integrity/governor-evidence-integrity.tsx:152`.

Left, for Ty. These pin true facts about real records, not made-up examples. They go red if the record is later filled in, which is the point.
- `gpt-6.1-sol`'s grandfathered gap `no-request-shape-test`: `tests/mounted-ui/v6872-new-models.tsx:91-92`.
- `gemini-3.1-flash-lite`'s 'unknown' effort and image rows: `tests/exact-models/model-census.ts:84,87`, `gemini-profile-authority.ts:34`.
- `grok-4.7` temperature dropped as unknown: `tests/exact-models/frontier-contracts.ts:81`.
- Real gemini aliases with an empty effort ladder: `tests/exact-models/gemini-capability-authority.tsx:55-57,246`.
- `gemini-flash-latest` 'unknown' (a rolling alias, by design) and `gpt-5.3-codex` before its 2026-09-01 correction (history): low risk.

## Item 5: what the probe step does after the last shard, and what hung

*Seen working on the CI Mac in run 47565310027.*

Before this build, after the last shard ended the probe step: (1) printed each shard's kept output, (2) ran the files that must run alone (`SERIAL_TESTS` and Swift files) one at a time in the lane's own process, with no time limit of its own, (3) ran each file that failed beside others once more alone, also with no limit, (4) wrote the verdict and report.

Run 47426986154, attempt 1 (job 145369970720, log read by the builder through `gh api`):
- 21:21:58: the lane started 43 files in 3 shards (0 alone).
- Shard 1 ended 21:22:00. Shard 3 ended 21:22:08. Shard 2 never ended.
- From then the step printed only "… still working … quick lane shard 3 of 3 ended" every 15 s, until the run was cancelled at 22:02:17 (2417 s into the step). The cancel log shows orphan node and esbuild processes.

So the hang was inside shard 2, not after the last shard. "shard 3 of 3 ended" was the last line of the wait, not its end. One file in shard 2 ran with no time limit (bundled tests have none). Which file is not known: a shard's output was kept in a temp file and printed only when every shard had ended, and the run was cancelled first. Most likely: a test in shard 2 waiting forever on a subprocess or a server that never answered.

Built, in `scripts/quick-lane.mjs` (`laneProcess`, `runSharded`):
- Each shard and the after-shards part run as lane processes with a deadline: `laneDeadlineMs` is 3 times the files' recorded time, at least 10 minutes.
- Each process writes a "now running" file.
- While shards run, a line every minute names the shard waited for, its file and for how long.
- The after-shards part has a start and an end line ("quick lane after the shards: …").
- On a deadline the process group is ended and each unreported file is FAILED, naming the shard, the deadline and the file it was running (`rowsOfLaneProcess`).
- These lines start with "━━ quick lane", so the probe step copies them to its log (`LOGGED` in `ci-quick-lane.mjs`).

## Item 6: runner disk

*Seen working on the CI Mac in run 47565310027.*

`.github/workflows/sandbox-ci.yml`, step "Runner disk (LocAI's leftovers and old caches)": it also clears npm's download cache when over 2 GiB, and removes Swift module and package caches and Xcode DerivedData entries untouched for a week. It prints free space before and after, and on the run summary. `~/.locai-playwright` is kept. The quick lane prints the free GiB on the temp disk as it starts (`freeGiB`; metric `freeGiB`).

## Item 7 (report only, nothing changed): run 47444777502

Source: research file section B.
- The push changed only `tests/exact-models/frontier-contracts.ts` (+2/-1). The lane planned from the last green `f137d7c8`, so it also covered the earlier commit's ten-line change to `src/data/priceChangeLog.ts`.
- 43 files (25 always-on, 18 change-impact), 72 s wall in 3 shards. The Swift-test probe took 143 s, the build 105 s, tsc 36 s.

Slowest files (CI ms):

| ms | File | Why chosen |
|---|---|---|
| 65001 | tests/hub-execution/v6885-gate-l-rehearsal.ts | names `src/data/priceChangeLog.ts` as text only |
| 1768 | tests/provider-wire/economics-optimization-off.ts | imports priceChangeLog.ts |
| 1537 | tests/ui-honesty/lifecycle-actions.tsx | always-on |
| 1079 | tests/surface-parity/gemini-surfaces-projects-ledger.tsx | reads `src/` by path |
| 901 | tests/pricing/gemini-pricing.tsx | reads `src/` by path |
| 793 | tests/artifact-contracts/sim-not-run-fails-the-file.ts | always-on |
| 737 | tests/storage-integrity/v684-tai-transcripts.ts | always-on |
| 708 | tests/exact-models/v6885-s4-gate-p.tsx | imports priceChangeLog.ts |
| 627 | tests/provider-wire/v6886-gemini-neon.ts | imports priceChangeLog.ts |
| 613 | tests/live-session/v6862-verification.ts | reads `src/` by path |

`v6885-gate-l-rehearsal.ts` took 65 s of the 72 s. It was chosen only because it lists the path in a mocked plan's file list (lines 365, 368, 781, 808); it never executes that data. The other 42 files took about 17 s in sequence. Its recorded time (27.7 s) is stale. So is `gemini-surfaces-projects-ledger.tsx`: recorded 79.5 s, measured 1.1 s (stale timing data).

Proposed rule (Q1): a test that reaches a changed pure-data file only by naming its path as text (no import) and that takes over about 5 s is listed and left to the milestone grid. Import-reachable tests always run. It would have removed the 65 s file without dropping any test that parses the data.

## Tests that failed before this gate and were fixed here

Two tests in `scripts/probe/ci-stage.test.mjs` (the "ci and sandbox-ci stages" test and "v6.8.8.5 G0: ci and sandbox-ci both run the preflight…"). They were stale since the v6.8.8.5 close: X5 (`40e1c693`, 2026-12-04) added `ci-browser-ownership` and `ci-browser-hub-entry` to `sandbox-ci` only. They would have failed this build's run, because this gate changes `ci-quick-lane.mjs`, which that file imports. Rewritten; rows in `docs/TEST_DISPOSITION.md`.

## Tests run in the container

- `scripts/quick-lane.test.mjs`: 41 of 41.
- `scripts/ci-last-failed.test.mjs`: 5 of 5.
- `scripts/probe/ci-stage.test.mjs`: 28 of 28 (26 of 28 before the rewrite; 3 of the 28 are added cases).
- `tests/exact-models/frontier-contracts.ts`: pass.
- The six renamed test files: pass.
- `npx tsc -b`: clean.

## Done when

Met in the container: the fixtures show item 1 (frontier-contracts carried) and item 2 (the Sol and Astra lesson test selected by id) each selecting a test the old plan skipped.

## Questions for Ty

- Q1: item 7's rule. Builder's default: not built.
- Q2: a cancelled run carries nothing and the run before it is read. Builder's default: as built.

## Not proven

- Nothing here has run on the CI Mac. The first time the carry step, the failed-files artifact, the deadlines and the new disk step run is the session's last push.
- Item 1 needs a prior finished run whose artifact holds `quick-lane-failed.json`. The first run after this gate finds none, and carries nothing.
- The cause of run 47426986154's hang is inferred (a file in shard 2), not seen. The new lines will name the file next time.

## After the session's CI run (run 47562079350)

**What the run showed.** It was green. The quick lane ran 25 files, and none of them were this branch's. The native build and the browser steps said NOT APPLICABLE, "unchanged", against ca59cb95. Nothing was carried, because no earlier run existed. The runner disk went from 3.1 to 3.5 GiB free after cleanup. That is still under the 8 GiB warning (it was 2.1 GiB as the lane started).

**Why.** The branch had no earlier green run, and every gate was pushed with `[skip ci]`. So every step planned from the push's "before" (ca59cb95), and that push changed only RESUME and BUILD_STATE. The green was true and said nothing about the code. The next run would have planned from this green run, and so would have missed the code too.

**The fix.**
- `scripts/ci-last-failed.mjs` now chooses the lane's base. A green run counts only when its own lane covered back to where the branch left main (its kept `quick-lane-failed.json` says `covers: true`). If none does, it writes `LOCAI_QUICK_GREEN_BASE=none`. If the run list cannot be read, it writes nothing and the lane keeps the push's "before".
- `quickLaneBase` (`ci-quick-lane.mjs`) turns `none` into the merge-base of `origin/main` and HEAD (`fork`). Without `origin/main` it falls back to the "before".
- A lane planned from the push's "before" covers that push alone. `baseCovers` says so, and the failed-out json now carries `base` and `covers`.
- The old "last green sandbox run" step is gone from `sandbox-ci.yml`. The remaining step is renamed "The branch's last sandbox runs (the lane's base, and failed tests run again)".
- Native and browser steps use the same `BASE_WORDS` for their label.

**What the next run will do.** The green run 47562079350 kept no `covers`, so it is not a base. The lane plans from fbb8d939, where the branch left main, and covers the whole session. The native build then compiles `NotifyModule.swift` for the first time.

**Tests.** `ci-last-failed.test.mjs` gained `greenCandidates` and `coversBranch`. `ci-stage.test.mjs` gained the `none`/fork/green/`baseCovers` cases. `ci-focus.test.mjs` pinned the run-list URL in the workflow and now reads it from `ci-last-failed.mjs` (rule 19). The failed-out json is written inside `run()`, which needs a full lane, so its `base` and `covers` fields have no unit test. They rest on `quickLaneBase` and `baseCovers`, which are tested.

**The fix commit was skipped (found after).** Commit fb296759 was meant to run the CI Mac, but its message body mentioned the skip marker in passing, so GitHub skipped the push and no run exists. Ty caught it. The next commit carries no marker anywhere in its message. `scripts/preflight.mjs` now has `--runs-ci` (run it after committing, before a push meant to run CI): it reads HEAD's message and refuses with PREFLIGHT_SKIP_MARKER if it holds any of GitHub's markers (five bracketed ones in any case, or a `skip-checks: true` trailer line). Tests: `scripts/preflight-skip.test.mjs`. The "Runner disk" step in `sandbox-ci.yml` now also lists the ten largest folders under the runner's work directory and its caches; it is read only, and nothing new is deleted.

## Questions for Ty (added after the run)

- Q3: low disk on the CI Mac (2 to 3.5 GiB free on a 41 GiB volume, 81% used). Builder's default: report only; nothing is deleted beyond LocAI's own caches.

## The run that proved the session (run 47565310027)

Commit 0fe9154d. It concluded success, in about 10 min 44 s.

**The base.** The last-runs step said green run 47562079350 "is not a base: its lane covered only its own push". `LOCAI_QUICK_GREEN_BASE` was none. Nothing carried. The lane said "planned from where the branch left main fbb8d939". Items 1, 5 and 6 are now seen working on the CI Mac. Item 1's carry path ran with nothing to carry. The carry of a failed file is still proven only by the fixture test.

**The quick lane.** 230 files ran in 3 shards (deadlines 862 to 863 s). They ended in 103, 209 and 174 s. Then 9 files ran alone (deadline 602 s, done in 91 s). The line read "Quick lane timing: 3 shards at once 209 s · 9 alone 91 s". PASS. No file failed and none was flaky. The slowest: `tests/hub-execution/v6885-gate-l-rehearsal.ts` 55 s, `v6863-qwen-cancel` 27 s, `v6873-bargein-matrix` 26 s.

**The session's new tests.** Every one ran in the lane and passed: `v6886-gate-r-rail-order.tsx`, `v6886-gate-r-card-voice-line.ts`, `v6886-gate-v-working.ts`, `v6886-gate-v-nodes.tsx`, `notify-0.test.mjs`, `preflight-skip.test.mjs`, `ci-last-failed.test.mjs`.

**Native.** The production build step passed after about 60 s. It calls `buildNative` through `scripts/native-preflight.mjs`, and throws if any app fails. So the apps were compiled there, LocAI Senses with `NotifyModule.swift` included (its source hash is new). The later "native apps build" step found fresh stamps and skipped. The native sims (barge-in, ambient, voice input, shortcuts) passed. The LocAI Browser sim passed, 32 of 32. The Swift-only tests passed.

**Finding for session 2.** `scripts/native-preflight.mjs` prints the fixed line "Native components ready (unchanged source/platform stamps reused)" whether or not it built anything. It should say what it built.

**Not run.** Two Chromium steps: CHROMIUM_INSTALL_FAILED. The Playwright headless-shell download from cdn.playwright.dev timed out at 120 s. That is the network, not this build's code.

**Receipt.** VALID, 14 pass, 0 fail, 2 not run.

**Disk.** 3.1 GiB free before and after. 2.1 GiB as the lane started. The under-8-GiB warning fired again. The new read-only listing worked. An awk "i/o error while closing stdout" line was mixed in, and all ten lines printed. Largest: the checkout 0.59 GiB, the Homebrew cache 0.56 GiB, the clang module cache 0.46 GiB, the npm cache 0.30 GiB, the runner's node tool 0.19 GiB, the rest under 0.05 GiB. The ten folders LocAI's run can see add up to about 2.2 GiB. The 41 GiB disk is filled by something outside the runner's work directory and caches. Q3 stays: report only.
