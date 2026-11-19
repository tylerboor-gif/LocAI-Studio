# v6.8.8 Gate S: the Hub's save must not freeze the screen

**Status.** Built on branch `claude/zealous-lamport-joay5y`, builder session. Part 1 (measurement only, pushed as `bf4fae4c`) and part 2 (the fix, one stored record per job) are built. Checked on Linux only. Nothing here is owner-Mac acceptance. Not released, not qualified. The candidate is the branch tip, named by the builder in the session report.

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

### What changed
- New `src/utils/hubJobStore.ts`. Keys in the same IndexedDB store: one record per job, `hub:job:<id>` (the job's JSON exactly as before), and a small index, `hub:jobs:index` (`{v:1, ids in order, moved: the one-time move's numbers}`). The old single block `hub:jobs` is moved once.
- **Save.** Writes only the jobs whose object changed since the last write that landed (the store already replaces a job object on every change: `patchJob`/`setJobs`; nothing mutates stored jobs in place), plus the index only when the job list or its order changed, plus deletes of removed jobs. All in one IndexedDB transaction (`idbWriteBatch`), so all land or none do. A failed write marks nothing written, so the next save writes those jobs again. A change that changes no job writes nothing (counted as `savesNothingToWrite`).
- **Order of saves.** Saves run one after another. `flushJobs` runs behind any save in flight and, when it resolves, the jobs as they are now are stored. It stays fail-soft (logs, never throws into the risky step). Its promise holds: write now, before any risky step, so a crash cannot lose finished paid work.
- **The move** (in load, once): read the old block; write every job as its own record (serialising in slices that yield to the page about every 25 ms); read the records back and compare with what was written; only then write the index and delete the old block in one transaction.
  - A crash before that leaves the old block and no index, so the next start moves again.
  - If the move cannot be verified, the old block is kept and that run saves the old way (whole block), so nothing is lost.
  - An old block found beside an index (an older build wrote it after the move, a downgrade) is merged: its jobs win for their ids, the others are kept, then moved the same way.
  - An unreadable old block is never deleted.
  - Records the index does not list are appended on load, never dropped.
  - The move's numbers (jobs, characters, time to serialise all jobs = what each old save cost, write, verify) are kept in the index, so every `hub-save` receipt reports them beside the new per-save numbers: old and new side by side.
- **Load.** One readonly transaction reads the index, the old block (if any) and every record (`idbReadKeysAndPrefix`). Load normalises a few fields as before (running/planning becomes stopped, doing tasks become todo, settings defaults). A job that normalisation changed is written at the next save, as the old whole-block save did; others are not rewritten (`hub.ts` `sameAfterLoad`, settings compared with sorted keys).
- `src/utils/hub.ts`: `ensureJobsLoaded` reads through `loadStoredJobs`; `hubSaveJobsAfterChange` and `flushJobs` call the store's `saveJobs`; the `KEY` constant is gone. Nothing else in `hub.ts` changed. Planning, running, checks, self-build, ticket jobs, the remote lane, the publisher and wallet loading are untouched.

### Item 7: loading speed, and showing the list early
- Reading per-job records is not slower than one block. Linux test: 200 jobs (9.5 M characters) read, parse and normalise in 23 ms, against 21 ms for one block read and parse (fake IndexedDB). The Mac numbers come from `loadReadMs` and `loadDecodeMs` in the part 1 and part 2 receipts.
- The Hub's wait at start is not the job read. It is wallet hydration (every job's wallets, archived included, in waves of 32) before `loaded`, issue 53. Unchanged here.
- Showing the job list before wallets load would take: (1) a separate "listed" state in the job store, published after the read and before hydration, beside `loaded`; (2) `useJobs` and the rail in `HubWorkspace` drawing the list from "listed", while every action (Go, Stop, archive, edits, spend display) stays disabled until `loaded`, because spend authority comes from the wallets; (3) optionally, a summary in the index (name, status, archived), now possible because jobs have their own records, so the list could draw without parsing every job. That is not needed for 200 jobs. Not built (#53 is out of scope).

### Expected on Ty's Mac
- The longest save on the page's thread (`saveWorstMs`) should be the size of the one job that changed, not of the whole store: a few ms for an ordinary job, under 50 ms (the test's bound). Roughly the old 2 to 4 s times (that job's characters / `storedChars`).
- `recordsLast` 1 (2 when the job list changes).
- `moved` true, with `moveSerializeMs` about what one old save cost (2 to 4 s, once, at the first start after pulling, in slices).

### Owner check for part 2
1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Quit and restart LocAI. (This start does the one-time move.)
3. VM off.
4. Terminal, LocAI-Studio folder: `npm run probe -- --stage hub-save --sha <commit>`. When it asks: Hub › Mission Control › job list › Recent › ⌫ (Archive) on an old finished job you do not need. Wait two seconds. Answer `y`. About 2 minutes, no spend.

The part 1 check can be skipped if not yet run: the part 2 receipt carries the old numbers through the move.

### Tests
`tests/hub-execution/v688-gateS.ts` (registered), 9 claims, all pass:
- `save_callback_named`; `save_measured` (now format 2: 3 jobs plus the index in one write; a debounced save writes the new job plus the index; a no-change save writes nothing).
- `one_job_one_record`: 200 stored jobs of about 40,000 characters (8 to 9.5 M characters); renaming one job writes exactly 1 record, of exactly that job's size. The bound: under 50 ms on the page's thread (serialise and hand-over). Measured: serialise 0 ms rounded, against 27 ms to serialise every job; load 23 ms against 21 ms.
- `reload_exact` (byte for byte, key order included); `flush_before_risky_step` (flush with the debounced save pending writes everything, nothing written twice after; with a save in flight it still writes the newest change; a crash right after keeps it); `delete_removes_record` (record gone, index updated, not back after reload).
- `move_from_block` (records joined with commas inside `[]` equal the old block exactly; old block deleted only after verification; move numbers reported and kept in later runs); `move_survives_crash` (stop after the records and after the check: jobs readable, old block untouched, no index, the run saves the old way and keeps a change, the next start moves with it; downgrade merge; unreadable block never deleted); `load_normalisation_written`.

Existing tests changed, no assertion weakened: `tests/artifact-runtime/runtime-ii-reissue.ts`, `tests/artifact-contracts/owner-verification-exceptions.ts` and `tests/hub-execution/recovery-bounds.ts` read the stored jobs with `readStoredJobsForTests()` from `hubJobStore` instead of parsing the old `hub:jobs` key. Same assertions on the same stored jobs. They pass, as do `v6842-cold-hydration` (seeds the old block: now moved at load) and `mounted-ui/app-root`.

## Test results

Part 1, builder's results (Linux):
- Typecheck: pass. Boot check: PASS, 62 views, 0 failed.
- `tests/hub-execution/v688-gateS.ts`: 2 of 2 pass. `node --test scripts/probe/hub-save.test.mjs`: 4 of 4 pass. `node scripts/preflight.mjs`: `PREFLIGHT_METADATA_PASS`.
- Pre-push quick lane (`npm run test:quick -- --pre-push`): **PRE-PUSH PASS**, the boot check and 153 test files; 329 left to the push (sandbox-ci, no budget). For the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`.
- Found and fixed before the push: the first run failed 8 files (benchmark canaries, `hub-artifact-presentation`, `economics-optimization-off`, `hub-spend-authority` and others) because the new row was posted to the telemetry store after every save, also in tests, and those tests count network calls. The row is now written only inside the running app (where the build defines `__LOCAI_SOURCE__`; a row without it names no commit, so the probe could never match it). Those files then passed.

Part 2, builder's results (Linux): `tests/hub-execution/v688-gateS.ts` 9 of 9 pass; the changed and neighbouring tests above pass.

Part 2, builder's results (Linux): typecheck pass; preflight `PREFLIGHT_METADATA_PASS`; pre-push quick lane **PRE-PUSH PASS**, the boot check (62 views, 0 failed) and 144 test files (1 NOT RUN, needs macOS: `tests/live-session/tai-senses.ts`, no swiftc here); 342 left to the push (sandbox-ci, no budget). For the milestone run: UNCOVERED `scripts/boot-check.mjs`, E1 `src/utils/bench/suites.ts`. The sandbox-ci verdict for this push had not landed when this was written; Ty reads it before pulling.
