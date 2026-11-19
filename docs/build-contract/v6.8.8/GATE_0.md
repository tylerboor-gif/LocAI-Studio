# v6.8.8 Gate 0 - report (what v6.8.7.5 left behind)

**Status.** Gate 0 is built on branch `claude/zealous-lamport-joay5y` (code at `177689fe`). It is checked on Linux only. Nothing here is owner-Mac acceptance; the owner check at the end is still to be run. The version is still 6.8.7.5, because Ty names builds. Not released, not qualified.

Where the cause turned out different from the kickoff's guess, it says so below.

## Items 1 to 18

### 1. "Needs you" shows other jobs' items
- **Cause.** The "Needs you" strip in `HubShell.tsx` was given the open job's id only to put that job's items first. It never filtered, so other jobs' items followed.
- **Fix.** With a job open, the strip shows only that job's items.
- **Files.** `src/components/HubShell.tsx`.
- **Proof.** `tests/mounted-ui/v688-gate0.tsx` (needs-you proof). Three older tests asserted that other jobs' pills follow (the promise Ty reversed in issue 31); they are rewritten, see "Tests that changed".

### 2. Yellow card for jobs that need you
- **Cause.** A job's row in the list only had a mark for crew questions (`waitingOnOwner`). Nothing marked a job from the "needs you" list.
- **Fix.** Each job in that list gets a yellow border, background and bar (class `needs-you`, attribute `data-job-needs-you`).
- **Files.** `src/components/HubWorkspace.tsx`, `src/styles/88-v688-gate0.css`, `src/index.css`.
- **Proof.** The same test as item 1 (the list is yellow for those jobs).

### 3. Spend chip reads "Hub $0.00"
- **Cause.** Different from a settle or ledger fault. `App.tsx` keeps a spend table per space (xai, gpt, and so on, alibaba). The Hub has no entry, so it fell to the last line, which is the active space's name with `money(0)`. It always said "Hub $0.00", whatever was spent.
- **Fix.** In the Hub space the side panel's spend group is a new `HubRailSpend`. It reads the open Mission Control job through a small id store (`hubOpenJob.ts`, set by `HubWorkspace`) and shows the same figure the job panel's Money row shows (`spendTruthLabel(jobSpendTruth(job))`). With no job open it says so instead of showing a number. `App` does not subscribe to jobs, so no extra re-renders.
- **Files.** `src/App.tsx`, `src/components/HubRailSpend.tsx`, `src/utils/hubOpenJob.ts`, `src/components/HubWorkspace.tsx`.
- **Proof.** `tests/mounted-ui/v688-gate0.tsx` (spend chip is the open job's settled amount).

### 4. "Review success criteria" does nothing useful
- **Cause (as the kickoff said).** `resolveApproval` sends every blocker it does not special-case to the resolver sheet. That sheet draws controls for a verification blocker only when the blocker names a task. Success-criteria blockers (id `acceptance:<i>`) name no task, so only the message showed.
- **Fix.** A success-criteria blocker with no task opens the Checks sheet (the acceptance panel, where the checkboxes are). Blockers tied to a task keep the resolver sheet.
- **Files.** `src/components/HubWorkspace.tsx`.
- **Proof.** `tests/mounted-ui/v688-gate0.tsx` (review success criteria opens the Checks sheet).

### 5. Old draft cockpit flashes on first entry
- **Cause.** `HubWorkspace` draws the old composer whenever it is composing, has no jobs, or has no open job. On first entry the jobs store reports "not ready" until every job's wallets are loaded, so there are no jobs and no open job: composer. Then for one more draw after ready, no job is chosen yet: composer again.
- **Fix.** While jobs are not ready, or a job is about to be chosen, it shows a plain "Loading your jobs..." line. The strip and batch cards wait too.
- **Observed, not changed.** The wait itself is the sequential loading of every stored job's wallets (archived ones included), in waves of 32 refs, before the store says loaded. It grows with the number of stored jobs. Related to issue 53.
- **Files.** `src/components/HubWorkspace.tsx`.
- **Proof.** `tests/mounted-ui/v688-gate0.tsx` (first render is a loading line, not the composer).

### 6. A removed file stays in the job's goal
- **Cause.** Start records the box's files on the brief and builds the goal from it, naming every file. Removing a held file dropped it from the job's attachments and the held store only; the brief and the goal kept its name, and the thread's Brief entry and the crew read that goal.
- **Fix.** Removing a held file also drops it from the brief and swaps only the attached-files sentence in the goal (the Lead may have revised the rest). The first attempt rebuilt the whole goal; `tests/hub-execution/v6875-gate9.ts` (a held file can be removed, then Go) caught that the success criteria keep the goal they were written for, so the changed goal raised "Success criteria describe a different goal" and refused Go. That is not cosmetic. Final fix: the same sentence swap is applied to the success criteria's goal only when it was identical to the job's goal and not yet approved, so no goal drift is created or hidden. Criteria, tasks and approvals are untouched. Plan text the Lead already wrote is not rewritten.
- **Files.** `src/utils/hubJobFiles.ts`.
- **Proof.** `tests/hub-execution/v688-gate0.ts`; `tests/hub-execution/v6875-gate9.ts` still passes.

### 7. TAI says "waiting on you" while planning (the untrue line)
- **Cause.** Not a wrong reading of a settled state; a moment between a command and its background work. TAI's own commands hand a job to the Hub, and the Hub tells every listener at once, TAI's bridge included, before the work the command started has claimed the job.
  - Start: the job is added, then planning is started in the background and claims the job a moment later. In that window the job reads as a draft with no tasks, so TAI said "Waiting on you: the job needs setting up." That is the transcript's line, said while the Lead was being started.
  - Go (found by this gate's test, same cause): between recording consent and the run claiming the job (longer with held files, which are released first), the job reads as "team" and the same line follows.
- **Fix.** TAI's executor marks its own command in flight (`startInFlight`, cleared when start returns; `runDue`, the job it pressed Go on, until the run shows or a Stop). While marked, the job reads "Starting it in the Hub." or "The crew is starting." (both state running) and neither is announced.
- **Same shape, not fixed.** After Ty answers a Lead's brief question, the answer starts planning in the background; between the answer and the claim the job is a draft with no open asks, so the same line could be shown or said. Not TAI's command and not observed. Carried to Block U.
- **Files.** `src/utils/tai/controls/taiHub.ts`.
- **Proof.** `tests/hub-execution/v688-gate0.ts` (start-in-flight proof). It fails on the old code with exactly the transcript's line, and passes on the fix.

### 8. Job name cut mid-word
- **Cause.** Start named a job with the first 60 characters of the ask, cut wherever they ended. TAI reads that name in each update.
- **Fix.** `jobNameFrom` (`hubBrief.ts`): first line; up to 40 characters kept whole; otherwise cut at the last space inside 40, trailing `, ; : -` stripped, "..." added. No word lists. Applies to box jobs too.
- **Left as is.** The rest of the spoken updates' wording (the path repeating the name, the sentence lengths) is pinned by `v6875-gate8.ts`; the brief said no test string changes except item 18. Block U item 5 owns the updates.
- **Files.** `src/utils/hubBrief.ts`, `src/utils/hubCommands.ts`.
- **Proof.** `tests/hub-execution/v688-gate0.ts`.

### 9. Probe numbers
- **9a, `soundOnMedianMs`.** Cause: every finished qwen-apple turn with a speech end and a first sound was counted. A line TAI speaks about a job update is recorded with the end of Ty's last sentence, minutes earlier, so each update became another sample (82,211 ms). Fix: only the first turn per end of Ty's speech counts; the store key moved to v2 so the wrong samples already on the Mac are not reported again. It now means: median over the last 20 sentences Ty spoke (Hub switch on), from the end of his speech to TAI's first sound in reply. Files: `src/utils/tai/controls/speed.ts`.
- **9b, `estimateCents`.** Cause: the probe row wrote the Go rule's figure (spent so far plus estimate). After the run that held the run's spend, giving 43 cents for a $0.27 plan. Fix: it writes the plan's estimate alone, the figure TAI says. `estimateInsidePerJob` is unchanged (spent so far plus estimate within the per-job limit); it is read after the run, so it also includes run spend. Reported, not changed. Files: `src/utils/hubProbeRows.ts`, `src/utils/tai/controls/probeRow.ts`.
- **Proof.** `tests/hub-execution/v688-gate0.ts`; `tests/live-session/v6875-gate8-router.ts` (see "Tests that changed").

### 10. Mini TAI badge does not clear
- **What it counts.** `TaiJobsBadge` counts TAI board rows from a conversation that are not seen and are waiting on you, or done or failed and not delivered by voice. A Hub job TAI started is mirrored onto that board.
- **Cause.** The mirror marks a row unseen whenever its state changes to waiting-on-you or to an end state. When Ty accepted the job in the Hub, the row went waiting-on-you to done, became unseen again, and counted as "1 finished job to look at" for work he had just accepted himself.
- **Fix.** A mirrored row that reaches done (only Ty's acceptance in the Hub does that) is seen. Waiting-on-you still counts until he looks or acts.
- **Files.** `src/utils/tai/jobs/queue.ts`.
- **Proof.** `tests/hub-execution/v688-gate0.ts`.

### 11. What LocAI says it deletes at Gemini
- **Found.** Four places state it. (a) The remote-lane retention line, shown on the ticket consent sheet and in the issue publishing panel, said "LocAI deletes the stored interactions and the environment". That is untrue for interactions. It now says LocAI deletes the agent environment; Google's API lists no delete for a stored interaction, so LocAI cannot promise to, and expect them to stay for that period. (b) The provider stop line lists what is left, promises no delete: true, unchanged. (c) The failed-delete copy: true. (d) Interact uses `store:false`: a different path, true.
- **Behaviour unchanged.** LocAI still sends `DELETE /interactions/{id}`.
- **Found, not changed.** `deleteProviderCopies` counts a 404 as "deleted (already gone)". On a route Google does not offer, a 404 would be recorded as deleted (the probe's `providerCopiesDeleted`). It is behaviour and the remote lane is out of scope. Carried to the later Hub build.
- **Files.** `src/utils/remoteLaneAdmission.ts`.
- **Proof.** Existing remote-lane tests pass (see Test results).

### 12. Claude Sonnet 5.5 cache-read rate
- **Which model.** Claude Sonnet 5.5 (`claude-sonnet-5-5`), in two places that must agree (`tests/surface-parity/exact-contract-parity.ts` checks it): `src/data/exactModelContracts.ts` (cached input 0.20) and `claudeCacheReadMultiplier` in `src/utils/anthropic.ts` (no Sonnet 5.5 case, so the 0.1 default, $0.20 on $2).
- **Source.** Anthropic's pricing table (https://platform.claude.com/docs/en/about-claude/pricing, read 2026-11-19): Sonnet 5.5 cache hits and refreshes $0.10 per million (0.05 times). Also read there and already right in LocAI: Sonnet 5 $0.20, Opus 5.5 $0.20, Fable 5.2 $0.20, Fable 5.1 $0.25, Haiku 5.5 $0.01.
- **Fix.** Contract 0.10 and multiplier 0.05, each with source and date. `src/data/priceChangeLog.ts` gets the entry its header requires (0.2 to 0.1, 2026-11-19).
- **Effect.** LocAI over-stated Sonnet 5.5 cache-read cost (estimates and LocAI-derived settled figures). The provider's bill is the authority.
- **Files.** `src/data/exactModelContracts.ts`, `src/utils/anthropic.ts`, `src/data/priceChangeLog.ts`.
- **Proof.** `tests/surface-parity/exact-contract-parity.ts`, `tests/provider-wire/anthropic-cache-wire.ts`, `tests/exact-models/v687-fable52-terra-contracts.ts`, `tests/hub-execution/v688-gate0.ts`; `tests/provider-wire/economics-optimization-off.ts` still matches its golden (see "Tests that changed").

### 13. Boot check
- **What it is.** `scripts/boot-check.mjs` loads the built app in a real browser (Playwright) and visits every top-bar space, every side-list page and all 8 TAI areas in Hub > Test Lab, failing on any "Something in this view failed to render" panel or page error. Run it as `node scripts/boot-check.mjs`. It is not added to `package.json` scripts (that would escalate the quick lane). TESTING.md has a section on it.
- **Design notes.** Playwright's pointer clicks waited forever on Test Lab's area buttons (an animated stage over them kept the renderer busy), so the check clicks through the page (`el.click()`); it is a boot check, not a layout test. Every step has a 20 s "page stopped answering" limit. Escape is pressed twice after each view to close sheets (a locked provider's Connect sheet covered the bar).
- **Limit.** `cfc910c9` (the Gemini settings panel) sits behind a Gemini key, so the check cannot reach it without one.
- **Files.** `scripts/boot-check.mjs`, `docs/TESTING.md`.
- **Proof.** See Test results: it passes on the tip and fails on a deliberately broken commit.

### 14. Quick lane proposal (PROPOSED, not built; Ty decides)
- **Measured on this gate's diff** (`npm run test:quick:plan` against origin/main): 34 changed files gave 25 always-on and 215 change-impact tests, selection 1,328 s against the 240 s budget (rule E4). What blows the budget: E3 (a protected module changed: `exactModelContracts.ts` reaches 265 protected tests) and E2 (a new file with no direct test runs its whole transitive set: `longTasks.ts` through `launcherPool` reached 448). On every v6.8.7.5 gate the same happened (about 1,300 to 1,400 s), so no builder ever got a verdict before pushing.
- **Option A, a fixed pre-push verdict, the rest on push.** Pre-push = typecheck + build + boot check + the 25 always-on + the tests that import a changed file directly (no transitive E2/E3 expansion), capped at 240 s. The verdict says PASS (direct) and lists what it deferred. On push the sandbox Mac's CI runs the deferred set (it already runs on every push) and its verdict is what Ty reads before pulling. Cost to Ty: no extra time. A fault in a deferred (transitive) test is found minutes after the push, not before, and the builder names the CI run in the session report. Builders can no longer say "quick lane passed" for transitive coverage. Change: a flag in `quick-lane.mjs` and TESTING.md.
- **Option B, a complete verdict, paid for in wall time.** Keep today's selection and raise the budget to what it costs in the Linux container (about 25 minutes), run in the background while the builder writes docs. E2 and E3 still run in full. Cost to Ty: every gate session is about 25 minutes longer per verdict (time and tokens), and a second verdict after a fix costs the same again. No new apparatus and no deferred risk. A cheaper variant: split the things that depend on `hub.ts` and `exactModelContracts.ts` so E3 picks fewer files; that is a refactor, not a setting.
- **Recommendation: A.** Ty decides.
- **Ty chose A (2026-11-19); built as its own commit.** `npm run test:quick -- --pre-push`: hygiene, the boot check (its build runs the typecheck), the 25 always-on tests and the direct tests inside 240 s; E2/E3 transitive sets and over-budget tests are listed as left to the push; E1, UNCOVERED and deleted code are listed for the milestone run; verdict PRE-PUSH PASS / FAIL / NOT COMPLETE. On the push, sandbox-ci's quick lane runs with `--no-budget` (scripts/probe/probes/ci-quick-lane.mjs), so what was left is run there. Proof: `scripts/quick-lane.test.mjs` 20/20 (3 new); `scripts/probe/ci-stage.test.mjs` 14/14; the real run on this branch: **PRE-PUSH PASS**, the boot check and 113 test files, 280 left to the push, E1 suites.ts and UNCOVERED boot-check.mjs listed for the milestone run.

### 15. Screen freezes measured
- **Done.** `src/utils/perf/longTasks.ts` has its own long-task observer (`long-animation-frame` only where long tasks are missing), started with the launcher wait observer. It keeps the start and length of each task over 50 ms (5,000 at most). The chess build row and the TAI row carry `longTasks` (count since the job started) and `longTaskWorstMs`. The probe parts list them; they are reported, never judged. The Test Lab stall badge is untouched.
- **Files.** `src/utils/perf/longTasks.ts`, `src/utils/launcherPool.ts`, `src/utils/hubProbeRows.ts`, `scripts/probe/probes/hub-chess-build.mjs`, `scripts/probe/probes/hub-tai-lib.mjs`.
- **Proof.** `tests/hub-execution/v688-gate0.ts`; probe script tests (see Test results).

### 16. Luna and Alibaba (not done, see below)

### 17a. The five Shelf tests on macOS
- **Cause (as GRID_RESULT said).** Four tests stood in for the location rule but not the drive check; the Shelf's default drive check fails closed on macOS without LocAI Senses.
- **Fix.** They also pass the drive-check stand-in `v6866-shelf-local` already used. In `v6866-shelf-local` line 46 the real test folder read through the Linux rule must be "local", which is impossible on APFS; it now asserts that the folder was read and is not a network drive on any host, and "local" on Linux as before. Shelf behaviour is unchanged.
- **Files.** `tests/storage-integrity/v6865-shelf.ts`, `v6866-shelf-local.ts`, `v6866-shelf-meaning.ts`, `v6866-shelf-scale.ts`, `tests/mounted-ui/v6865-shelf-panel.tsx`.
- **Proof.** All 5 pass on Linux and with Node reporting darwin inside the test processes.

### 17b. Known failing tests registered
- `tests/hub-execution/v6875-gate8.ts` and `tests/hub-execution/v6821-contained-profile.ts` are in `KNOWN_FAILING` (`src/utils/bench/suites.ts`), each with a reason and "Carried by Ty to the later Hub build".
- `v6875-gate8.ts` fails the same on main: one proof, "timed out waiting for the Hub stopped planning at its limit".
- `v6821-contained-profile.ts`: its failure line was not obtained (see below).

### 18. Release label told the truth
- **Cause.** The v6.8.7.5 row in `src/pages/Releases.tsx` said "Qualification in progress (milestone grid not run)". The grid ran (run 44570297618 on `5836ba7b`) and failed on 8 of 528 files, 7 blocking, and Ty merged with them recorded.
- **Fix.** It now says "Qualification failed (milestone grid: 8 of 528 files failed, 7 blocking; merged with them recorded by your decision)".
- **Test.** `tests/mounted-ui/app-root.tsx` was not changed. It pins a pattern (`/qualification (?:failed|in progress|blocked)/`, "candidate, not released", no "qualified" or "officially released"), not the untrue words, so the true label already satisfies it. It passes.

## Not done, and why

- **Item 16, Luna and Alibaba. Left for Ty (by the rule "only if small"). Ty, 2026-11-19: Alibaba no; Luna held.**
  - Luna: `CandidateSpeeds.tsx` already says why it is absent. Luna runs in the cloud and its receipts carry one whole-call time, not separate reading and writing times. Adding it means a different measure (whole-call time) or timings the provider does not report. That is a design choice for Ty, not a fix.
  - Alibaba (issue 48, G10k): the scheduled model check (`modelCheck.ts`, started from `App.tsx`) has no Alibaba job, because Alibaba's model list belongs to a profile (region and workspace). What it would take: when an Alibaba profile is active (`providerConnections.activeAlibabaProfile()`), add a check job that lists that profile's catalog the way Squad > Alibaba > Inspect catalog does, label results with the profile, and skip (not fail) with no active profile; plus a test. About one small change in the model-check jobs and a test. Left for Ty to say yes.
- **The untrue line after Ty answers a Lead's brief question** (item 7, same shape). Carried to Block U.
- **Gemini 404 counted as deleted** (item 11). Carried to the later Hub build.
- **Contained-profile failure text not obtained** (item 17b). The GitHub connector gave the artifact's download address, but this container's proxy refuses that host (CONNECT 403); the job log carries PASS/FAILED lines only; the check run's output is empty. The text is in the run page's step summary ("First assertion message"): https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/44570297618
- **cfc910c9 not reachable by the boot check** without a Gemini key (item 13).

## Tests that changed and why

- `tests/exact-models/sonnet-5-5-contract.ts`: three pins of Sonnet 5.5's cache read, $0.20 → $0.10 (item 12; found by the quick lane).
- `tests/mounted-ui/v6875-hub-shell.tsx`, `tests/mounted-ui/v6875-say-it.tsx`, `tests/mounted-ui/v6875-hub-next-step.tsx`: they asserted that other jobs' pills follow on the open job's row, the promise Ty reversed in issue 31. They now assert only the open job's items and the yellow list.
- `tests/live-session/v6875-gate8-router.ts`: the four sample turns now end at four different speech ends (same differences, same expected numbers), because only the first turn per speech end counts now.
- `tests/provider-wire/anthropic-cache-wire.ts` and `tests/exact-models/v687-fable52-terra-contracts.ts`: Sonnet 5.5 read multiple 0.1 becomes 0.05.
- `tests/provider-wire/economics-optimization-off.ts`: compares against a golden made on 2026-10-11 with the old rate. Its setup now prices the golden's frozen models as `priceChangeLog` says they stood on that date, then restores. The comparison itself is unchanged.
- The five Shelf tests: the drive-check stand-in (item 17a).
- `tests/mounted-ui/app-root.tsx`: NOT changed; its pattern already accepts the true label.

## Test results

Builder's results (Linux):
- `npm run typecheck`: pass. `npm run build`: pass (run inside the boot check).
- Boot check, `node scripts/boot-check.mjs` on `177689fe`: BOOT CHECK PASS, 62 views visited, 0 failed, 0 problems (every top-bar space, every side-list page, all 8 TAI areas in Hub > Test Lab). On the deliberately broken local commit `c2f0fb406fb0b999d781d8da575956711b3b58af` (never pushed; `bbdd6e7c`'s fix reversed): BOOT CHECK FAIL, exit 1, "launch: Something in this view failed to render ... Application root - Illegal invocation" and "no top-bar spaces were found".
- Focused run of 36 touched or affected files (v688-gate0 both; v6875 gate8, gate8-router, gate8 mounted; hub-shell both; say-it both; hub-next-step both; gate6c; gate7; gate9 both; gate6a mounted; hub-thread; anthropic-cache-wire; exact-contract-parity; v6875-gate10-cache-rates; economics-optimization-off; execution-cost-composition; the 5 Shelf files; v6874-jobs-board; v6875-provider-copy; v6875-gate7 mounted; app-root; hub-product-truth; approval-resolvers; v687-fable52-terra-contracts; canonical-registry; v6875-conversation-engine) plus service-prices, published-exact-667, v6834-model-intake, durable-hub-economics, interrupted-hub-economics, v6872-gemini-carbon-hydrogen, v6875-hub-cache: all pass except `tests/hub-execution/v6875-gate8.ts` (the registered known failure).
- The new tests fail on the old code: `v688-gate0.tsx` all 4 proofs fail with `HubShell.tsx` and `HubWorkspace.tsx` reverted; the start-in-flight proof fails with `taiHub.ts` reverted, showing exactly the transcript's line "Waiting on you: the job needs setting up".
- Shelf files with Node reporting darwin inside the test processes: all 5 pass; on Linux all 5 pass.
- `npm run probe:test`: 118 pass, 0 fail. `node --test scripts/probe/desk-2.test.mjs`: pass.

Closing run (Linux):
- Registering the two new tests in `src/utils/bench/suites.ts` (`V688_REGRESSIONS`, in the first release manifest). `node scripts/preflight.mjs`: exit 0, `PREFLIGHT_METADATA_PASS` (530 tests; native and product grid `NOT_RUN`). Before the change it reported only "unregistered new executable" for the two files.
- `npx tsc --noEmit -p .`: pass (no output).
- `node scripts/run-suites.mjs tests/hub-execution/v688-gate0.ts tests/mounted-ui/v688-gate0.tsx`: "all 2 files in 17 suites passed", exit 0 (the mounted file's 4 proofs and the hub-execution proofs all PASS).
- `npm run test:quick` (once, vs origin/main), as it printed. It ran to the end (about 30 minutes) and **FAILED**:
  - Header: `Quick lane vs origin/main: 43 changed file(s) · 25 always-on · 216 change-impact · ~247 s`
  - `E2 scripts/probe/probes/hub-tai-lib.mjs: no direct test; running 1 transitive`
  - `E2 src/components/HubShell.tsx: no direct test; running 50 transitive`
  - `E3 src/data/exactModelContracts.ts: protected module; running 265 protected tests that reach it`
  - `E2 src/utils/bench/planIntent.ts: no direct test; running 57 transitive`
  - `E2 src/utils/tai/controls/probeRow.ts: no direct test; running 1 transitive`
  - `UNCOVERED scripts/boot-check.mjs no always-on or change-impact test reaches this file`
  - `E1 src/utils/bench/suites.ts broad change: every test may be affected`
  - `E4  selection 855 s > 240 s budget; ran 216 protected tests, deferred 103`
  - Counts: 43 changed, 25 always-on, 216 change-impact (ran 216, deferred 103). No REGISTERED lines printed.
  - Final lines: `══ Quick lane ══` then `FAIL: tests/exact-models/sonnet-5-5-contract.ts`. The lane's rule makes a failed file exit 1 (the exit code itself was not captured; the run was in the background).
  - **FAIL: `tests/exact-models/sonnet-5-5-contract.ts`** (failed, rerun once, failed again the same). First message: `v67.sonnet55.exact_contract_facts`: Expected values to be strictly deep-equal, `+ actual 0.1  - expected 0.2` in `[2, 10, cachedInput, 2.5, 4]`; the second proof `v67.sonnet55.no_borrowed_prices` says "cache read at the contract rate: 0.1 !== 0.2". Cause: this file still pins Sonnet 5.5's cache-read rate at the old 0.2 (lines 26, 34 and 67). Item 12 changed the rate to 0.1 and the builder's focused run did not include this file. It is not in the "Tests that changed" list above because it has not been changed. The fix is to update those three pins to 0.1; it was not made here (closing run, no test edits).
  - Swift tests printed `NOT RUN (needs macOS)` (`v685.calendar`, `v685.vision_sources`, `v686.mic_picker`; `tests/live-session/tai-senses.ts` and `v686-mic.ts`), as expected in this container.
  - `tests/hub-execution/v6875-gate8.ts` printed no FAIL line (it is registered in `KNOWN_FAILING`).

## After the quick lane (builder)

- **Fixed:** `tests/exact-models/sonnet-5-5-contract.ts` pinned the old $0.20 Sonnet 5.5 cache read in three places (contract facts, priced rates, a cost check). They now read $0.10 (item 12; Anthropic's pricing table, read 2026-11-19). The file passes alone.
- **The 116 tests the lane deferred** (its own `--plan-only` list on the same diff), run with `node scripts/run-suites.mjs` after that fix: 627 proofs passed. 8 files did not pass: `tests/hub-execution/v6875-gate8.ts` (the registered known failure, same proof as on main) and 7 Swift simulations that cannot run here ("Swift toolchain missing: LOCAI_SWIFTC not set, and no swiftc on PATH"): `tai-ambient.ts`, `tai-voice-bargein.ts`, `tai-voice-yield.ts`, `v686-shortcuts.ts`, `v6861-scribe-capture.ts`, `v6861-tts-playback.ts` and `v6862-apple-tools.ts` (`run-suites` prints these as FAIL when called directly; the quick lane reports them NOT RUN). They need the sandbox Mac.
- So every protected and deferred test that can run in Linux passed, except the known failure. This is not a quick-lane PASS: the lane was not run a second time (E1 and E4 would escalate again).

## Owner check

OWNER CHECK (about 8 minutes; one small paid job, a few cents)
1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI. VM off.
2. Top bar › Hub. On first entry the old draft cockpit should not flash.
3. Hub › Mission Control › open a job that needs you. The sticky row's "Needs you" shows only that job. In the Active list, each job that needs you has a yellow indicator.
4. Mission Control side panel (right) › Spending and the spend chip match the job's settled amount.
5. Open a job with approval blockers, if one exists › Review success criteria: the Checks sheet opens with the checkboxes.
6. TAI › What TAI can do › Discover capabilities › The Hub › on. By voice: "Make me a small web page that flips a coin, and check that it works." Listen: TAI must not say anything is waiting on you while it is planning, and the updates should be short. Afterwards the Mini TAI badge should clear once you accept the job. Switch the Hub off again.
7. Terminal, LocAI-Studio folder: npm run probe -- --stage hub-tai --sha <the candidate>
