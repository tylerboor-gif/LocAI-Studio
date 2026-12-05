# Gate X (session 5): the Hub's entry lag measured, a Lessons Learned entry per job, Carry's cost shown, a browser lane for the CI VM, small items

Code: `40e1c693`, `93595008`, `79cc67a8`, `ae70acba`, `636f4891` (all [skip ci], work in progress), then the gate's code push `88ceb8e8`, the corrective `2513b88d` (X5) and the kickoff addendum `620c7853`. Kickoff: [SESSION_5](SESSION_5.md). Previous gate report: [GATE_D](GATE_D.md).

CI:
- Run 47437029890 on `88ceb8e8`: green. Receipt VALID, 9 pass, 0 fail, 3 not run. Quick lane: 596 files, 595 passed, 0 failed, 1 flaky (`tests/mounted-ui/v6873-replicator.tsx`: it failed beside other files and passed alone). Verdict ESCALATED with code UNCOVERED: a changed file no test reaches, left to the milestone grid.
- Run 47440124304 on `2513b88d`: green. VALID, 10 pass, 0 fail, 2 not run.
- The gate's push was held, at Ty's word, until the Sol and Astra job's CI run 47426986154 had finished. It finished 22:17 UTC and failed (see the last section).

**Nothing in Gate X is verified on Ty's Mac.**

Cost for Ty: paid $0. Private-cloud calls 0. The one new spend Ty will see is the planning turn on "Carry onto the new tip…", shown on the button first (X4).

## X1: Hub lag on entry (measured; nothing changed in the Hub)

### The seams, re-read at this tip against `888bf8b7`

Unchanged:
- `ensureJobsLoaded` (`src/utils/hub.ts`) still hydrates every wallet in sequential groups of 32, archived jobs included (no `archivedAt` filter), and sets `loaded` only after.
- `hydrateBudgets` (`durableBudget.ts`).
- `hubMissionControl.ts`.
- The Ledger loads on its own path: `ensureLedgerLoaded` calls `readLedgerHotTail`, a cursor over every `ledger:` row that keeps the newest 4000. It is called app-wide at mount and the Hub does not wait for it.

Changed since `888bf8b7`:
- Jobs are no longer one `hub:jobs` blob. There is one record per job, read in ONE IndexedDB transaction (`loadStoredJobs`, `src/utils/hubJobStore.ts`, v6.8.8 Gate S) and JSON-parsed one by one.
- `reopenReportedRemaining` now scans every task's result on load (its REMAINING and FOR LATER regular expressions).
- A task that was `doing` becomes `todo` with a holdpoint.

### The measurement

`scripts/hub-entry-measure.mjs` builds the app with source maps and serves it with a stand-in launcher that holds long polls as the real one does, so the browser's six connections per host are real. It writes a MADE-UP store of Ty's shape: 60 jobs (20 active and recent, 40 archived), 275 MB of job records, 240 wallets with settled requests, 8,000 Ledger rows. No data of Ty's. It opens the Hub in Chromium three ways:
- cold-direct: the app starts on the Hub.
- cold-click: the app starts on Projects, settles, then the Hub tab is pressed. This is Ty's case.
- warm-click: away and back.

It records the time to the first usable Hub screen, long tasks, the main thread's CPU profile mapped to source files, held launcher requests, and each IndexedDB transaction between entry and usable. It also times the reads one by one in a fresh browser.

Numbers: **this Linux container, software rendering. NOT the CI Mac.**

Reads timed one by one:
- Job records, 275 MB in one transaction: 780 to 859 ms. One long task of 922 to 952 ms on the main thread (the browser handing 275 MB to the page). Parsing them: 257 to 304 ms.
- All 240 wallets, 8 groups of 32: 65 to 67 ms.
- The Ledger cursor over 8,000 rows: 106 to 125 ms.

Cold-click (Ty's case):
- First usable Hub screen 10.6 to 11.5 s after the press.
- Long tasks before it: 1.9 to 2.3 s in total, the longest 1.4 to 1.6 s.
- IndexedDB trace: the job-record transaction opens 0.1 s after the press and completes at 7.7 s. The wallet groups run after it, 9.3 s to 10.6 s (about 1.4 s).
- About 70% of the wait is reading every job record (archived included). About 13% is the wallets.
- Giving the app 20 s instead of 5 s to settle before the press changed nothing (11.5 s). So it is not contention with the app's own start.

Other entries:
- Cold-direct: usable 4.3 to 5.2 s from navigation (this includes the app's own start). Longest task 1.3 to 1.7 s.
- Warm-click: 0.66 to 0.77 s, no long task before usable.

Launcher connections: at most 3 of the 6 held at once at entry (the capture-shield poll, the remote inbox poll, the trigger runner poll). The Hub's entry itself reads IndexedDB, not the launcher.

### Conclusion for Ty

His reading is corrected. The lag is reading and parsing every job record, archived ones too, all at once before the Hub shows (about 275 MB on his Mac, per the 11-19 note). The wallets are about a tenth of it.

### X2: the launcher's one connection

The connections are not a cause (3 of 6 held). So the single stream is not among the designs. Not built.

### The CI Mac measurement did not run

The VM cannot download Chromium: `https://cdn.playwright.dev/builds/cft/153.0.8010.12/mac-arm64/chrome-headless-shell-mac-arm64.zip` timed out (run 47440124304). The measurement runs on the next push that changes the measurement or its lane, once Chromium is on the VM (steps in RESUME). Until then the numbers above are from Linux and say only where the time goes, not how long it takes on the Mac.

### Designs (Ty rules: this build or v6.8.8.6; default v6.8.8.6)

**A (recommended): the job list first, full records when needed.**
- What it does: a small summary per job (name, status, archived, updated, spend total, what needs Ty) is kept beside the records. At start the Hub reads the summaries and the full records of jobs that are not archived. Archived jobs' full records are read after the Hub is usable, in the background, and before anything opens, unarchives, exports or projects one.
- Wallet authority: unchanged. Every wallet, archived included, is still hydrated before the Hub says it is ready (about 70 ms).
- Archived jobs: their records are not changed or moved on disk; they are read later. Unarchive and open wait for the full record.
- Receipts: unchanged (the wallets and their settled requests are read as now).
- Ledger: unchanged (its own path).
- Telemetry: unchanged.
- What it needs: a second readiness flag, "history read", that the Global Ledger's per-job views, the diagnostics export and the economic projection wait for; a summary written on every job save, and rebuilt from the full record when missing.
- Expected effect on this store: the entry reads 20 of the 60 records (on Ty's store, the active ones only), so most of the 7.6 s wait and of the 0.9 s freeze goes. To be measured on the CI Mac before and after.

**B: the same reads in small slices.**
- What it does: read and parse the records a few jobs at a time with a pause between, so no freeze over 50 ms.
- Authority, archived jobs, receipts, Ledger, telemetry: all untouched.
- Lowest risk. The screen stays responsive, but the wait to a usable Hub is the same or slightly longer.

**C: slim the records.**
- What it does: move each job's bulky history (tool logs, turn reports, results, log lines) out of its record into its own keys, read when a job is opened.
- The biggest saving: the records Ty's Mac reads at start shrink from about 275 MB.
- But every stored job is rewritten once (written, read back, compared, then the old form removed, as v6.8.8 Gate S moved the old block). It is the one design that touches history on disk. Wallet authority, receipts, the Ledger and telemetry are not touched; archived jobs are rewritten like the rest.

## X3: a Lessons Learned entry per job (built)

- `src/utils/hubLessons.ts` (`lessonOf`, `jobEndingOf`) writes one entry per job when it ends (done, stopped by Ty, or its draft opened). It is made from the job's own record, with no model call, in three parts: when it applies, what happened and what fixed it, where to look.
- It is stored as one more kind of telemetry record (`telemetry:lesson:<jobId>`, `src/utils/telemetry.ts` `recordJobLesson`), not a second store.
- It is shown in the Global Ledger's Lessons view in a "From each job" block beside the statistics (`[data-job-lessons]`). No new page.
- It is not fed into any prompt. That is a v6.8.8.6 question.
- The estimate at Go is now kept (`goEstimate`) so spend can be said against it. The diagnostics export now carries `goEstimate` and a `build` block (CI runs with each check, the pull request, a moved target), which Ty's Neon export lacked.

Neon rehearsal: fixture `tests/hub-execution/fixtures/v6885-s5-neon-lesson.json`, from Ty's export plus a hand-written build block from the public CI runs. The moved target's from and tip commits are placeholders (36 commits, from GATE_F1). The entry reads:
- Task 2 ("Add exact Neon contract controls and pricing") reached its turns per task 3 times (4, 6 and 8 turns; 66 tool calls) and was accepted as written. The kickoff calls it "the turn cap on task 1": the task's id ends in `_1`, but it is the second task.
- It was held by the spend limit twice before a request was sent, and Ty raised the limit to $7.00.
- CI run 47249206037 (commit `836a5967`) was red on ci-quick-lane: `v67.authority.matrix_matches_official_table` in `tests/exact-models/gemini-capability-authority.tsx` and `v6668.pp.no_known_rate_unknown` in `tests/pricing/canonical-registry.ts`.
- The repair (task 4) changed `tests/exact-models/gemini-capability-authority.tsx` for $0.34 and run 47250958988 passed.
- It spent $5.52 against $1.92 estimated at Go, 2.9 times.
- Draft #122 opened although the target had moved.

## X4: "Carry onto the new tip…" shows its cost first (built)

The button now shows the planning turn's cost ("· plan est $X": `carryEstimate` in `src/utils/hubCommands.ts`, the same planning figure the one box shows). Its tooltip says the press pays for the planning turn only; the work waits for its own sheet and Go. It refuses a job that cannot be carried.

## X5: the browser lane for the CI VM (built; Chromium not yet installed there)

Probe steps `ci-browser-ownership` and `ci-browser-hub-entry` (`scripts/probe/probes/ci-browser.mjs`, in the sandbox-ci stage) run the lock's browser test and the Hub measurement on a push that changed their files. The first run installs a pinned Playwright (1.63.0) and its headless Chromium into `~/.locai-playwright` on the runner. A failed install is NOT RUN with its reason, never a pass.

On the VM the npm install worked and the Chromium download did not (cdn.playwright.dev timed out). Size if installed: Chromium's headless shell, about 100 MB to download and about 280 MB on disk (283 MB measured on Linux; the Mac figure is not confirmed). Ty's one command is in RESUME.

## X6: small items

- **Roundtable's ticket banner (#63).** One compact row with "Attach this reply", "Attach the room's findings" and "Unlink". The findings are each seat's latest reply named by model and reply number, the seats not heard from named, and "NEEDS_MORE_EVIDENCE"; not a synthesis (`src/utils/roundtableFindings.ts`). Each attach shows exactly what it adds before adding it, to LocAI's local ticket record, never GitHub.
- **Trip-preparation test.** Its dates are offsets from one fixed time.
- **Grok 4.7 batch** now covers cached input: $0.40 per 1M (`src/data/exactModelContracts.ts`), citing Ty's screenshot of docs.grok.com/docs/models/grok-4.7 with "Show batch API pricing" on (12-04). A planner subagent read the page on 12-04: its text shows only "billed at a 20% discount to standard rates", no batch table, so the toggle is the source.
- **Intake price modes.** The card and brief carry four optional modes (cache write, long-context tier, Batch, Fast) with their source (`PRICE_MODE_FIELDS` in `src/utils/modelDiscovery.ts`; a "Price modes" group in `modelIntake.ts`). They are never needed for Mark ready. The brief tells the writer how to write each into the record.
- **Q20** (Ty, 12-04: "model charge can stay as is"). The Antigravity receipt line says it is priced at the seat's model, that Antigravity does not report which model its agent ran, and that Google's page (aistudio.google.com/docs/antigravity-agent, read 12-04: "Pricing follows a pay-as-you-go model based on the underlying Gemini model tokens and the tools the agent uses") names no environment charge. The page was not read to its end, and a charge after the preview could not be confirmed (`ANTIGRAVITY_BASIS`, `src/utils/servicePricing.ts`).
- **Gate D's outside facts** (read by a subagent 12-04):
  - DeepSeek's and Z.ai's documentation sites and Alibaba's help pages could not be reached from the builder's container (blocked), so their list addresses stay unconfirmed.
  - Alibaba's documented paging may use `page_no` and `page_size`, which LocAI's code does not read. This is from a search summary, not the page.
  - Google's Antigravity page names the agent only as a request parameter of the Interactions API, so the account check's address (`GET /v1beta/models/antigravity-preview-09-2026`) is not documented there and is unconfirmed.
  - Ty's New models screenshot after his pull is the first live answer.
- "Use my own change": not built.

## From Ty's GPT-6.2 Sol and Astra job (job_mx9fic89_l0dw)

1. **The "N picked" bar.** It slid behind a card whose switch was on. A focused card rises to layer 3 (so its open list draws over neighbours) and the bar was at 2. The bar is now at 4.
2. **The job's name.** A several-model job is now named for its models ("Integrate 2 models: GPT-6.2 Sol and GPT-6.2 Astra"). The box dropped the request's name and the job was named from the first line of its ask. The export file takes the job's name.
3. **Estimates.** The shown per-task figure was $0.61 and $0.62 against $2.04 and at least $1.17. The tool calls a task was assumed to make came from the files its text names (about seven calls, one turn), while a repository writing task on Ty's Mac makes 30 to 66 calls over several turns, each re-sending the turn so far. The "comparable local tasks" evidence was only a label. A writing task in a repository job is now estimated on real turns: the median calls of this Mac's finished writing tasks, or three full turns with none (`src/utils/hubJobLimits.ts` `estimatedTaskCalls`, `observedWriterCalls`). With Sol's task size this gives about $1.48 at 42 calls (was $0.29 at the old count in the same model). The Gate L rehearsal's l7 was rewritten under rule 19: its three writing tasks are now estimated 2.3 to 3.5 times their scripted cost. The proof now requires never under the cost and at most 4 times (4 is the test writer's choice; Q22 in RESUME).
4. **The job ceiling.** In job settings it is picked in one press ($2, $5, $8, $10, $20), and a typed amount applies once, on Enter or leaving the field. (The eight logged changes were eight $0.50 arrow presses, each applied at once.)
5. **The two new records** list the long-context tier, cache write, Batch and Fast as unknown. Once this is merged, Ty enters those modes on each card ("Add what you found" now also shows for a wired-in model) and presses "Update its record with the Hub (N)". That starts a job on LocAI's own code through the one box (crew and estimate shown, nothing spent before Start) that writes them into the record with their sources and re-cites his hand entries as his (`recordUpdates`, `recordUpdateJob`, `src/utils/modelIntake.ts`).
6. **Hand entries.** A fact Ty types in now reads "Ty's own entry, typed in by hand (the place he names: …)" on the card and in the brief, and the brief tells the writer to cite it as his.
7. **Untouched:** the caret dropdown in "Add what you found" and the "More ways to do this" fold (v6.8.8.6 design review).

### The job itself

Ty's export of 20:51 UTC was mid-run: status running, task 2 in progress, $3.22 spent. Its CI runs on its branch:
- 47421832717 failed.
- 47425541068 passed.
- 47426986154 (repair commit `4170ec00`) failed on one test: `tests/exact-models/frontier-contracts.ts`, `v6665.b.roster_and_provenance` ("Expected values to be strictly equal"). Both models' request-shape tests passed in that run.

No pull request yet at 22:50 UTC. Its full export and pull request link are Ty's step 1 in RESUME; this report does not yet account for its result.

## Tests added or rewritten

Detail and reasons: `docs/TEST_DISPOSITION.md`, "v6.8.8.5 session 5" (both sections).

New:
- `tests/hub-execution/v6885-s5-lessons.ts` (with `tests/hub-execution/fixtures/v6885-s5-neon-lesson.json`)
- `tests/hub-execution/v6885-s5-carry-estimate.ts`
- `tests/hub-execution/v6885-s5-estimate-basis.ts`
- `tests/exact-models/v6885-s5-price-modes.tsx`
- `tests/mounted-ui/v6885-s5-antigravity-basis.tsx`
- `tests/mounted-ui/v6885-s5-sol-astra-items.tsx`
- `scripts/probe/probes/ci-browser.test.mjs`

Rewritten (rule 19):
- `tests/mounted-ui/v6854-ticket-context.tsx` (the banner)
- `tests/exact-models/v6885-s4-gate-p.tsx` (Grok batch cached $0.40)
- `tests/hub-execution/v6885-gate-b-wire-fields.ts` (the "Price modes" group)
- `tests/live-session/v687-trip-preparation.ts` (dates as offsets)
- `tests/hub-execution/v6885-gate-l-rehearsal.ts` (l7)

## What is left

- The close (Gate Z) waits for the Sol and Astra job: pass or carried.
- Ty's rulings on Q21 and Q22 (RESUME).
