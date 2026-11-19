# v6.8.8 Gate 0b: three things Gate 0 left, and one measurement

**Status.** Built on branch `claude/zealous-lamport-joay5y`, builder session. Base `89b2064e089f35744eb91177c671c5a2c96a08d7` (the branch tip was `6c00353e0f99cc26f60c36b5514f55f4d8d978bb` at start). Checked on Linux only. Nothing here is owner-Mac acceptance; the owner check at the end is still to be run. The candidate is the branch tip, named by the builder in the session report. Not released, not qualified.

**Scope.** Hub cosmetic only. Nothing in self-build, ticket jobs, the remote lane, the publisher, `scripts/github`, `scripts/heal`, Desk Lab, Senses or `scripts/tai-native` was touched.

## Items 1 to 5

### 1. "Waiting on you" drawn over the card's second line
- **Cause.** The job card `.hub-job` is a two-column grid, `grid-template-columns: 8px 1fr` (`src/styles/16-hub.css:29`). The "Waiting on you" mark (`WaitingMark` with className `in-list`, `src/components/HubThreadView.tsx:46`, rendered in the job list row in `HubWorkspace`) had no grid placement. The grid put it in the next free cell: row 2, column 1, the 8 px dot column. It overflowed from there across `.hub-job-meta` (the status-and-spend line).
- **Correction to the brief.** The mark is not from Gate 0 item 2. It was added in v6.8.7.5 Gate 2 (commit `e01a40f5`). Gate 0 item 2 added the yellow card style and `data-job-needs-you`, which made those cards stand out.
- **Fix.** `src/styles/89-v688-gate0b.css` (imported in `src/index.css` after `88-v688-gate0.css`): name on row 1, status line on row 2, the mark on row 3, all in column 2. The `HubWorkspace` markup is unchanged.
- **Check.** Measured in headless Chromium with the built stylesheet (dist): a list at 236 px (the list's width) and at 200 px (its narrow width, `16-hub.css:179`), light and dark (the app follows `prefers-color-scheme`). Before: on every card with the mark, it overlapped the status line, in all four. After: no overlap with the status line or the name, and the mark sits inside the card, in all four.
- **Test.** `tests/mounted-ui/v688-gate0b.tsx`, `v688.gate0b.waiting_on_you_has_its_own_line_on_the_card`. It reads the placement from the stylesheet. jsdom has no layout engine, so this is source-static evidence, not behaviour.

### 2. Two "Needs you" pills for one job
- **Cause.** `needsYou()` (`src/utils/hubShell.ts:193`) returns one item per reason (question, plan, decision, result). `NeedsYouStrip` (`src/components/HubShell.tsx`) drew one button per item. Gate 0 item 1 limited the strip to the open job but kept one pill per reason, so a job with a question and failed checks showed "1 question waiting" and "checks failed · your call".
- **Fix.** `NeedsYouStrip` groups items by job: one pill per job that states its reasons together ("Coin flip · 1 question waiting and checks failed · your call"; three or more: "A, B and C"). The pill's own kind (`data-need`, and what a click opens) is the one the next step pulses, else the most pressing. `data-need-kinds` lists all. `data-needs-you` counts pills. The strip shown with no job open is the same: one pill per job.
- **Files.** `src/components/HubShell.tsx`.
- **Test.** `tests/mounted-ui/v688-gate0b.tsx`, `v688.gate0b.two_reasons_one_pill` (real `HubWorkspace`, Ty's case: failed checks waiting on his call plus an open question gives one pill with both reasons; also the no-job-open strip and the pulse). The claim `v688.gate0b.one_pill_per_job` is declared for it.

### 3. An accepted job announced again after a restart, and listed under "What TAI is working on"
- **Cause.** TAI's Hub bridge (`src/utils/tai/controls/bridge.ts`, `syncTaiHub`) mirrors every job in `taiHubJobs()` (every job TAI ever started that is not archived) onto TAI's job board (`src/utils/tai/jobs/queue.ts`, `mirror`) on each pass. After a restart the board is empty, so an accepted job came back as a new row: state done, `endedAt` now (`prev?.endedAt ?? now()`), origin "conversation" (You asked), result = the crew's summary or "Accepted.". The standing layer (`src/utils/tai/standing/live.ts`, `startStanding`'s `taiJobs` subscription) speaks any done "You asked" row with a result that it has not said in this run of LocAI, when no conversation is live: "About Hub job: ...". Its `said` set is in memory and empty after every restart. Today > What TAI is working on (`src/components/TaiJobs.tsx`) lists the board's rows, finished ones too, so it showed "Done · Accepted by you". It showed on first navigation to the Hub because the Hub's jobs load when the Hub mounts, and that load runs a bridge pass.
- **Not the cause.** Neither Gate 0 candidate. Item 10 (`queue.ts` marks a mirrored "done" row seen) only affects Mini TAI's badge; before it the same row was spoken and the badge also showed 1. Item 9 (the speed store key moved to v2) is only the speed measurement.
- **Fix.** The bridge does not put on the board a job whose TAI reading has already ended (done or cancelled) when it has no row there, that is, a job that ended before this run of LocAI first saw it. A job that ends while its row is up still moves to done there (Gate 8, tested), which is the one time it is said. Jobs stopped before a restart no longer come back either. A job still waiting on Ty comes back.
- **Note for Ty.** Within one session, a job accepted while LocAI is open still shows once on Today as "Done · Accepted by you". That is Gate 8's design, tested in `tests/hub-execution/v6875-gate8.ts` and `tests/mounted-ui/v6875-gate8.tsx`. After a restart it is gone. Taking it off the list the moment it is accepted is his decision.
- **Files.** `src/utils/tai/controls/bridge.ts`.
- **Test.** `tests/hub-execution/v688-gate0b.ts`, `v688.gate0b.ended_jobs_are_not_put_back_on_the_board_at_boot`. Real Hub commands with a canned engine; TAI start and Go; one job accepted and one stopped while open; one left waiting. Then a "restart" (fresh board, bridge memory cleared): the accepted and stopped jobs have no row, there is no finished row with a result for the speaker, the delivery watcher says nothing, and the waiting job comes back. With the fix reverted, this test fails. The claim `v688.gate0b.accepted_not_announced_after_restart` is declared for it.

### 4. What was running in the freezes (measurement only, no behaviour change)
- **Why.** Ty's `hub-tai` receipt on `89b2064e`: 93 long tasks during one Hub job, longest 4,825 ms; longest launcher wait 2,666 ms; at most 5 connections held. The receipt does not say what ran.
- **Change.** `src/utils/perf/longTasks.ts`: the same `PerformanceObserver` that counts Long Tasks also observes `long-animation-frame` where Chrome offers it (entries told apart by `entryType`; the counts are unchanged). Each slow frame is kept at once as names and numbers only: the script's file name (no scheme, host, folder, query or fragment), `sourceFunctionName`, `invokerType` and duration, the three longest scripts per frame. Never `invoker` (it can carry an element's id or a URL), never source text or positions. `freezesBetween(from, to)` gives the five longest freezes since the job started, each with how many Long Animation Frames overlapped it and the three longest scripts they named, and one fixed source word: `LOAF_SCRIPTS`; `LOAF_NO_SCRIPTS` (frames overlapped, every script list Chrome returned was empty); `LOAF_NO_FRAMES`; `LOAF_UNSUPPORTED` (with `entryTypes`: the entry types Chrome offers); `NO_FREEZES`; `NOT_MEASURED`. With no attribution, this is exactly what Chrome returned.
- **Where it goes.** On the same stored probe row as the counts, as a `freezes` field beside `metrics` (`src/utils/hubProbeRows.ts` `probeRowWriter` extra; written for `hub-build` by `HubWorkspace` and for `hub-tai` by `src/utils/tai/controls/probeRow.ts`). The row's `metrics` stay numbers and flags, which five existing tests require. The probes `hub-tai-start`, `hub-tai-answer` and `hub-chess-build` pass it on (`scripts/probe/probes/hub-rows.mjs` `freezesOf`). `scripts/probe/probe-list.json` marks those three `"freezes": true` and their titles say so. `scripts/probe/receipt.mjs` `sanitizeFreezes` keeps only the fixed shape (anything else is dropped), in any status, only for marked probes. `receiptShapeProblems` checks it. When a comment is over budget, freezes are dropped first. The comment lists them in words. `scripts/probe/kit.mjs` checks the flag.
- **House rule 1.** Receipts carried counts, timings, codes and scrubbed failure detail. For these three probes they now also carry script file names and function names: names from the page's own code, never content. The owner sees the exact post first, as before.
- **Tests.** `tests/hub-execution/v688-gate0.ts`: one expectation changed. The observed entry types are now `['longtask', 'long-animation-frame']` (was `['longtask']`). This is stricter, not weaker; the counts it checks are unchanged. New: `tests/hub-execution/v688-gate0b.ts`, `v688.gate0b.longest_freezes_carry_the_scripts_chrome_named` (claim `v688.gate0b.freeze_attribution`); `scripts/probe/freezes.test.mjs` (4 tests: the probe list marks, a probe passing it on, the receipt's shape and dropping, the rendered comment and the privacy check).

### 5. `goPressed` false and `goByTai` true after a Stop
- **What each flag means.** `goByTai` is TAI's own count of Go presses on the job (`bridge.ts` `goIfAllowed`, `hubJobStats` `goByTai`), so it stays true after a stop. That is right. `goPressed` should say Go was pressed on this job at some point, by Ty or TAI (the probe's `STARTED_AND_YOU_PRESSED_GO` reads it that way).
- **Cause.** `goPressed` read `!!job.consentAt`. The Hub's Stop (`hub.ts` `stopJobByOwner`) clears `consentAt`, because a reopened job needs a fresh Go. So after a stop it read false. `goPressed` was wrong.
- **Fix.** `src/utils/hubProbeRows.ts` `goWasPressed(job)`: `consentAt`, or the approval's authority envelope (`approvedAt`, never cleared), or a `plan.approved` event. `taiRow` uses it.
- **Test.** `tests/hub-execution/v688-gate0b.ts`, `v688.gate0b.go_pressed_says_go_was_pressed_after_a_stop` (real start, TAI's Go, the Hub's own Stop: `consentAt` is cleared, `goPressed` and `goByTai` are both true). The claim `v688.gate0b.go_pressed_survives_stop` is declared for it. With the fix reverted, this test fails.

## Seen, not touched (carried)

In the test environment, pressing Stop while TAI's plan was still being made led to an uncaught "Stopped by the owner." from the Hub's lease guard (`src/utils/hubOwnership.ts:37` throws inside an IndexedDB update callback). That is Hub engine code, outside this gate's cosmetic scope. The tests stop a job after its run instead. Worth a look in the later Hub build.

## Tests

New and registered (`V688_REGRESSIONS` in `src/utils/bench/suites.ts`): `tests/hub-execution/v688-gate0b.ts`, `tests/mounted-ui/v688-gate0b.tsx`. New and run by `npm run probe:test`: `scripts/probe/freezes.test.mjs`. Gate 0's new tests have no rows in `docs/TEST_DISPOSITION.md` or `scripts/quick-lane-data.json`, so none were added.
Changed: `tests/hub-execution/v688-gate0.ts` (one expectation, item 4).

## Test results

Builder's results (Linux):
- Typecheck: pass. Build: pass.
- Touched tests pass: `tests/hub-execution/v688-gate0.ts`, `v688-gate0b.ts`, `v6875-gate6c.ts`, `v6875-gate7.ts`; `tests/mounted-ui/v688-gate0.tsx`, `v688-gate0b.tsx`, `v6875-hub-shell.tsx`, `v6875-hub-next-step.tsx`, `v6875-say-it.tsx`, `v6875-gate8.tsx`; `tests/live-session/v6875-gate8-router.ts`.
- `tests/hub-execution/v6875-gate8.ts` fails the same known way as on main (in `KNOWN_FAILING`: "timed out waiting for the Hub stopped planning at its limit").
- All probe kit script tests pass: 360 of 360.
- `node scripts/preflight.mjs`: exit 0, `PREFLIGHT_METADATA_PASS`, no unregistered tests. `node scripts/check-no-artifacts.mjs`: OK.
- Boot check and pre-push quick lane: PRE-PUSH PASS in this container (`npm run test:quick -- --pre-push`): the boot check (build, then 62 views, 0 failed) and 113 test files; 265 left to the push (sandbox-ci, no budget); for the milestone run: UNCOVERED scripts/boot-check.mjs, E1 src/utils/bench/suites.ts. One script test I did not touch, scripts/probe/onit-close.test.mjs, failed once and passed on its rerun (reported FLAKY). After merging the Desk Lab session's D0 commits (936a2336), run again: PRE-PUSH PASS, boot check 62 views, 113 test files, 287 left to the push; probe kit script tests 364 of 364 (onit-close.test.mjs again timing-sensitive under load in one full run; 9 of 9 alone).

## Not verified

Anything on the Mac. The measurement in item 1 is headless Chromium on Linux. The freezes in item 4 are only recorded when a hub-tai receipt next runs on the Mac.

## Owner check

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI. VM off.
2. Top bar › Hub. TAI must say nothing about old jobs. TAI › Today › "What TAI is working on" must not list accepted jobs.
3. Hub › Mission Control › Active list: every "Waiting on you" label is readable and covers nothing. Open a job that needs you for two reasons: one pill.
4. Next time a Hub job runs while you use TAI: Terminal, LocAI-Studio folder: npm run probe -- --stage hub-tai --sha <the commit>
