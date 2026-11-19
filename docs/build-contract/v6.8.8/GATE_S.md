# v6.8.8 Gate S: the Hub's save must not freeze the screen

**Status.** Built on branch `claude/zealous-lamport-joay5y`, builder session. Part 1 (measurement only) is built. Part 2 (the fix) is being built. Checked on Linux only. Nothing here is owner-Mac acceptance. Not released, not qualified. The candidate is the branch tip, named by the builder in the session report.

**Scope.** This is Ty's one exception to "Hub work is cosmetic only": how Hub jobs are saved to and loaded from storage, and nothing else. Planning, running, checks, self-build, ticket jobs, the remote lane and the publisher are untouched.

## Part 1: measure

### The cause, from the code
- **Ty's receipt.** `hub-tai` receipt, issue 101, commit `f99e2e5b`: 88 screen freezes over 50 ms during one Hub job. The five longest were 4,473 / 2,402 / 2,275 / 2,211 / 2,202 ms. All five were "an unnamed user-callback in hub.ts".
- **What runs.** `persist()` in `src/utils/hub.ts`: every change to any job waits 250 ms, then an anonymous `setTimeout` arrow ran `idbPut('hub:jobs', JSON.stringify(jobs))`. Every stored job is turned into text in one block, on the page's main thread. `flushJobs()` did the same, awaited.
- **Why it is the save.** The only other anonymous timer callbacks in `hub.ts` are the 8 s lease heartbeat (tiny synchronous work: it starts one small lease write) and a one-off rerun after a repair. Neither can take 2 to 4 s.
- **Not yet known.** How long the text step takes against the hand-over to IndexedDB and the commit. Part 1 measures that.

### Changes (no behaviour change; the work is the same)
1. `src/utils/hub.ts`: the save callback is now a named function, `hubSaveJobsAfterChange`. Chrome's Long Animation Frame `sourceFunctionName` will name it in the next receipt. The block write is `hubWriteJobsBlock()`, which times serialising, handing the value to IndexedDB (page thread) and the commit (wall time). `flushJobs` uses it too and stays fail-soft: a failed write is logged, as `idbPut` was. The start-up read is timed too.
2. `src/utils/idb.ts`: new `idbWriteBatch(puts, deletes)` (one readwrite transaction, strict, returns `queueMs` and `commitMs`) and `idbReadKeysAndPrefix` (one readonly transaction; used by part 2).
3. New `src/utils/hubSaveStats.ts`: a numbers-only row, suite `hub-save`, written to LocAI's local telemetry store at most once a second, with the freezes (`perf/longTasks.ts` `freezesBetween`) beside it. Fields: `format` (1 = one block, 2 = one record per job), `jobsStored`, `storedChars`, `saves`, `savesNothingToWrite`, `savesFailed`, `savesOver50Ms`, `savedCharsLast/Worst`, `recordsLast/Worst`, `recordsDeleted`, `serializeLast/Worst/Median/TotalMs`, `queueLast/Worst/MedianMs`, `writeLast/Worst/Median/TotalMs`, `saveWorstMs`, `loadFormat`, `loadJobs`, `loadChars`, `loadReadMs`, `loadDecodeMs`, `moved`, `movedJobs`, `movedChars`, `moveSerializeMs`, `moveWriteMs`, `moveVerifyMs`, `moveMerged`, `longTasks`, `longTaskWorstMs`. Never content, a name or an id.

### The probe stage
- `hub-save` in `scripts/probe/probe-list.json`: `kit-self-check`, `locai-launcher`, `hub-save-run`. Module `scripts/probe/probes/hub-save.mjs`. Marked `"freezes": true`, so the receipt carries the freezes the same way `hub-tai` does.
- One question, one `y`, about 2 minutes. No spend.
- The free action: Hub › Mission Control › job list › Recent › ⌫ (Archive) on an old finished job. Archiving is a flag. Artifacts, spend, checks and history are kept. No model call. There is no Unarchive button; the job moves under ▸ Archive.
- Codes. Pass: `SAVES_MEASURED_ONE_BLOCK`, `SAVES_MEASURED_ONE_RECORD_PER_JOB`. Fail: `NO_SAVE_AFTER_YOUR_ACTION` (no row written after the question), `SAVE_FAILED`. Not run: `LOCAI_NOT_RUNNING`, `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`.
- The receipt reports numbers. It does not judge them.

### Owner check for part 1
1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI. VM off.
2. Terminal, in the LocAI-Studio folder: `npm run probe -- --stage hub-save --sha <part 1 commit>`
3. When it asks, do the action: Hub › Mission Control › job list › Recent › ⌫ on an old finished job you do not need. Wait two seconds. Answer `y`.
4. About 2 minutes. No spend.

### Tests
- New and registered (`V688_REGRESSIONS` in `src/utils/bench/suites.ts`): `tests/hub-execution/v688-gateS.ts`, claims `v688.gateS.save_callback_named` and `v688.gateS.save_measured` (declared in `src/utils/bench/planIntent.ts`).
- New: `scripts/probe/hub-save.test.mjs` (4 tests). It is not imported by `scripts/probe/probe.test.mjs`, which is what `npm run probe:test` runs; run it with `node --test scripts/probe/hub-save.test.mjs`. Same as `freezes.test.mjs`.

## Part 2: one record per job

Being built.

## Test results

Part 1, builder's results (Linux):
- Typecheck: pass. Boot check: PASS, 62 views, 0 failed.
- `tests/hub-execution/v688-gateS.ts`: 2 of 2 pass. `node --test scripts/probe/hub-save.test.mjs`: 4 of 4 pass. `node scripts/preflight.mjs`: `PREFLIGHT_METADATA_PASS`.
- Pre-push quick lane (`npm run test:quick -- --pre-push`): **PRE-PUSH PASS**, the boot check and 153 test files; 329 left to the push (sandbox-ci, no budget). For the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`.
- Found and fixed before the push: the first run failed 8 files (benchmark canaries, `hub-artifact-presentation`, `economics-optimization-off`, `hub-spend-authority` and others) because the new row was posted to the telemetry store after every save, also in tests, and those tests count network calls. The row is now written only inside the running app (where the build defines `__LOCAI_SOURCE__`; a row without it names no commit, so the probe could never match it). Those files then passed.
