## Ty's steps (Checkpoint 1)

If a step fails, stop and send the export (step 3). No step makes a private-cloud call. Never type a SHA. Paid calls: the two jobs only, $4 at most in all ($2 for step 1, $2 for step 2; $6 if you run the Neon job a second time).

**0. Set up.** Cost: $0, about 5 minutes.

Start the CI VM (the sandbox Mac, runner `locai-sandbox`). In GitHub Desktop pull this branch, `claude/trusting-bardeen-2ywdhk`. Then:

```bash
npm install
```

Restart LocAI:

```bash
npm run dev
```

**1. The typo job, from the Hub's one box.** Cost: at most $2 (planning was $0.05 last time), about 30 to 40 minutes, most of it the CI wait.

1. Turn "LocAI's code" on. Type "Fix a typo in a code comment in src/utils/hubCost.ts".
2. Press Start. If it shows "Not ready to start: ..." instead, the crew cannot finish the job: change the seat it names.
3. Read the plan. Go opens the sheet (dialog 1: the publishing grant, which now lists the checks this change requires). Set the limit to $2 (the sheet's limits are $2, $5, $10 and $20).
4. During the CI wait, reload the page and continue (reopening recovers the job).
5. The draft appears (dialog 2).
6. On GitHub, close the pull request and delete its branch.

**2. The Gemini 4 Neon job.** Only if step 1 reached the draft. Cost: $2 a job ($6 in all if you run it again), about 40 minutes, plus about 15 minutes for the probe.

1. Hub > Squad > New models > Gemini 4 Neon > "Integrate with the Hub" > Start. Follow the sheet as in step 1.
2. Merge its pull request into this branch (`claude/trusting-bardeen-2ywdhk`, not `main`).
3. In GitHub Desktop pull this branch. Then:

```bash
npm install
```

4. Restart LocAI:

```bash
npm run dev
```

5. In Interact, send one message to Neon.
6. Run the closing probe:

```bash
npm run probe -- --stage hub-build --sha $(git rev-parse HEAD)
```

**3. Export diagnostics.** Cost: $0, 2 minutes per job. For each job, pass or fail: Hub > the job > Export diagnostics > Export safe diagnostics. If a step fails, stop and send the export.

**4. Lag.** Cost: $0. Note any lag or stutter while a job runs with the VM on. It is measured properly in session 4.

**What you should see that is new:**

- The sheet's first box no longer says "Remote issue changed". A read waits its turn. A refusal names its reason, for example PUBLISHER_BUSY.
- The writer reads and edits the copy.
- A writer that changes nothing is said as that, with its last message. Nothing is pushed.
- The CI line says how many files the quick lane ran and how many it deferred.
- A required check that did not run is not green.
- The New models card no longer says "cannot finish until v6.8.8.5".

---

# Gate A: one job, true (session 1)

**Gate A: built, CI green, waiting for Checkpoint 1 (run 46918862246 on `271955e3`).** Nothing here is verified on Ty's Mac. The steps above are the first time a Hub job runs there with these changes.

Base: v6.8.8.4 "Turn" at `bad3468c` on `main`. Gate 0 is in [GATE_0](GATE_0.md).

## A1. Read the turn the way the model does

Turns assembled by `tests/hub-execution/v6885-gate-a-prompt-contract.ts` (env `LOCAI_DUMP_TURNS`) with the product's own functions: `planRequestFor` (Lead), `workerTurnFor` and `workerToolsFor` (writer; new exports in `hub.ts`), `checkerTurnFor` (checker; new export). A Sonnet subagent read each turn whole, after the first fix, for both ways of starting.

One function now says what a job's files are and how they are read: `jobWorkspace(job, seat, projectFiles)` in `src/utils/hubJobWorkspace.ts`, returning `{ kind, line, briefing, tools, inputs }`. `filesIndex`, the code-job briefing and `toolsForRole` (via `codeJobToolsFor`) all use it.

**Findings fixed where the text is made (12):**

1. The job's goal told every seat, the checker included (it gets no tools), "the crew lists them with list_files and reads them with read_file ... Plan tasks that read them" (`hubBrief.ts` `attachedLine`). The A2 test found it first. The goal now carries only which files are attached; the planning instruction is in the Lead's block (`attachedPlanningLine`, no tool named).
2. A job with attached files and no Project was told "No project files are in scope ... Say so" (any job). `jobWorkspace` now lists a job's readable input files for every job.
3. The writer's system text and briefing repeated one tool paragraph. The files line now says how the copy is read and changed; the briefing does not repeat it.
4. Two reports (a short final report and `job_report_write`). The final message is the report; `job_report_write` only when the task asks for a report file.
5. `list_files` and `read_file` said "this roundtable's project" on a code job. They now say "this job's input files" and point to `workspace_list` and `workspace_read`.
6. The Lead's example plan showed mechanism "host-script" where the sheet allows "reviewer" or "owner" only. It now shows "reviewer"/"content".
7. "Output target: the project files." on a code job is now "the job's contained copy of the repository".
8. "CONTAINED CODE JOB (fix)" is now "(it changes the copy)" or "(a read-only audit)".
9. "Nothing of it runs on the owner's Mac" beside "Checked on your CI Mac" is now "Nothing of it runs on the Mac LocAI runs on (the CI Mac is a separate machine)". The sheet adds: the writer runs no checks; the CI run on the pushed commit is the check.
10. A roster line for a seat with no brief ended in a dangling ": ".
11. `search_sources` is no longer offered to a code job; `list_files` and `read_file` only when the job has input files.
12. "every file of the repository is in the copy" is now "the copy holds the repository's files at that commit".

**Fixture artifacts (not product faults):** the fixture repository has none of LocAI's real files (`src/utils/gemini.ts` and others), so the integrate Lead's map says "nothing the brief names was found". The checker's diff is a placeholder. AC-1 "The model is wired in" is the scripted plan's. On Ty's Mac the copy is LocAI itself.

**Not changed, carried (none contradicts the workspace or the tool list):**

- The Lead's capability sheet carries web-page material (host abilities, "a page may call only these", `packageInstall`) on a repository job. Long and not applicable, not contradictory. Carried to session 2 with the one-path work (Q3).
- "Rules: 1-12 tasks" in the plan request against "TASKS. 1-40, normally 1-12" in the sheet; "3-8 success criteria" for a two-line brief.
- The Lead may add questions for the owner. By design: the brief may ask once.
- "anything the Lead should know" in the worker's closing line. The Lead is a seat of the job, so it stays.

**Not so in the code:** the PLAN said the integrate job's attached file makes `filesIndex` take its other branch and tell the writer to use `read_file`. It did not. `scopedFiles` reads only Project files, so a job with no Project got "No project files are in scope" in both ways of starting. The attached file was readable with `read_file` (`fileToolFor`'s job inputs) but was never named in the files line. Fixed by finding 2.

## A2. A prompt-contract test

`tests/hub-execution/v6885-gate-a-prompt-contract.ts`. For both ways of starting and for each seat, on the real assembled turn: it never says no files are in scope when the job has a staged copy; every workspace tool the briefing names is on the tool list and the reverse; the task names the file or the model.

## A3. The real engine against a scripted provider at the wire

`tests/hub-execution/v6885-gate-a-wire.ts`, 6 cases on the real engine, with each provider's HTTP stubbed at the wire. The scripted reply is a model's: tool calls to `workspace_search`, `workspace_read`, `workspace_edit`, then a final message. Cases: one file changed through push, CI, checker and draft; no change; a tool that is not offered; a revoked grant; checker FAIL; checker BLOCKED. The request the writer's provider receives carries the workspace tools, and tool calls run against the contained copy.

## A4. What the writer did is recorded and said

- Each writer turn of a code job is recorded on its task (`HubTask.writerTurns`): time, tools offered, grant branch, staged commit, count of changed files.
- In the CI-lane code branch of `hub.ts` the candidate is read back (`snapshotDiff`) before any push. An empty change gives the check result `ci:no-change` (`CI_NO_CHANGE`) with `noChangeLine(last message)`, which quotes the writer's last message. It is logged to the thread. No push, no CI wait.
- A repository job's acceptance review is not sent (no paid checker turn) when the change is empty.
- The publisher refuses an empty candidate's checkpoint: `EMPTY_CANDIDATE` (new `REFUSAL_REASON`; sentence in `hubBuild.ts`). `ciVerifyCodeChange` maps it to `ci:no-change`.
- `verificationDecision` says "The writer made no change", does no recheck (nothing was pushed), and disables repair, with the reason, when the writer's last turn had no tool that changes the copy. No repair call is spent while the tool it needs is unavailable.

## A5. The publisher's reads wait their turn

What held the publisher. This is known from the code, not from Ty's Mac; the job's diagnostics export was not available to this session.

- The publisher had one flag for every action, reads included (`publisher.mjs` `busy`).
- Every GitHub request reads the token from the Keychain by spawning a fresh `/usr/bin/swift scripts/github/keychain.swift read` (`credentials.mjs`; no cache; 15 s limit). Seconds per request.
- A `ci-run` read makes 3 to 4 such requests. Any CI wait polls `ci-run` every 30 s for up to 40 minutes (`CI_POLL_MS`, `CI_WAIT_MS`), in the page (`ciVerifyCodeChange`) or in the build-1 probe. The flag is held for a large share of every 30 s.
- The sheet's `base` read landing in such a window was refused `PUBLISHER_BUSY`, whose message is the generic "Remote issue changed. Reload and review both versions." `checkBase` dropped the reason.
- A page reload ends every page-side loop. That matches "a reload and one more try cleared it" with the launcher not restarted.
- Named: a CI wait's `ci-run` polling, holding the one flag across each poll's Keychain reads, is the holder.
- Not provable from what this session has: which job's wait it was on Ty's Mac (most likely an earlier job left waiting on CI in the open page).
- The three suspects in the PLAN: `recoverBuild` is one quick `status` read, then `ci-run` only for a pushed CI-lane job. `IssueJobPublishing` reads `status` on each change update, for a remote-lane job with a ticket only. The sheet's `base` is the victim, not the holder.

Fixed whichever wait it was:

- Read-only actions (`status`, `base`, `ci-run`) never take the one flag. They wait for a change in flight (bounded: `READ_WAIT_MS` 120 s, then `PUBLISHER_BUSY` with "waited 120 s for ...") and run beside each other.
- A change refuses only another change, and waits for reads in flight. Reads queue behind a waiting change so they cannot starve it.
- The sheet shows the named reason: "LocAI could not read this job's branch or GitHub (PUBLISHER_BUSY): The publisher was answering another request. Try again in a moment." (`BaseCheck.reason`).
- The Keychain read per request is not changed (Q1).

## A6. Start is governed by readiness

- `repositoryReadiness(roles)` in `hubCiLane.ts`. Not ready when there is no seat, no seat that writes, or a writer with no seat on a different provider to check it (the checker would block every criterion after the spend).
- The box's Start is disabled when not ready. The reason shows above Start as "Not ready to start: ..." and on Start's hover. The estimate is not shown while not ready. `commands.start` refuses before a job is made. Both ways of starting go through the box ("Integrate with the Hub" opens it prefilled).
- The card cannot see the crew (it is chosen in the box). Its sentence now says the box shows the crew, the estimate and whether the job can finish, before anything is spent. The v6.8.8.5 hover text and the stage-3 sentence are gone.
- Spend limits are $2, $5, $10 and $20 (unchanged). Ty's steps name only those.

## A7. Required checks by kind of change

- New probe step `ci-model-integration` (in the `ci` and `sandbox-ci` stages). It runs the completeness test (`tests/exact-models/v6884-integration-gaps.ts`) and every `REQUEST_SHAPE_TESTS` file by name, read from the pushed commit, on every push. Locally: 4 files, 4 passed.
- `requiredChecksFor(job)`: `ci-typecheck`, `ci-build`, `ci-preflight` for any change, plus `ci-model-integration` when the job integrates a model.
- The list is bound to the grant (authorize `requiredChecks`, validated, shown in the dialog's review) and added by the publisher to each CI read (`required`). `ciVerdict` judges it ('incomplete': not green, not red) and so does the publisher's `ciGate` (`CI_REQUIRED_NOT_RUN`).
- Wording. A lane that ran its selection and escalated reads "1 ran with an escalation: ci-quick-lane (552 files ran and passed, none deferred; ESCALATED: the milestone grid covers what it cannot)". When files were deferred: "500 of 552 files ran ... 52 deferred". The receipt rows carry files, passed and deferred into the page (`sandboxEvidence`).

## A8. Cancel means cancel

- `wait()` in `hubCiLane.ts`: an already-aborted signal rejects at once; the timer's listener is removed when the timer wins.
- `ciVerifyCodeChange` reads the signal before the push (a cancelled job never pushes), before each poll, and after the wait (a job cancelled as it goes green settles nothing).

## Tests

New:

- `tests/hub-execution/v6885-gate-a-prompt-contract.ts` (A2). Proves the assembled Lead, writer and checker turns agree with their tool lists for both ways of starting. Does not prove what a real model does with them.
- `tests/hub-execution/v6885-gate-a-wire.ts` (A3, 6 cases). Proves the real engine, the real tool loop and the real publisher's one-at-a-time rule work end to end with providers stubbed at the wire. Does not prove a real model's choices, the real GitHub, the real CI VM or the Keychain dialog.
- `tests/hub-execution/v6885-gate-a-lane.ts` (A4 to A8, 18 cases). Proves the empty-change path, the publisher's read/change rule and named reasons, readiness, required checks and wording, and cancellation before the push, during the wait and after green. Does not prove timing on Ty's Mac.
- `tests/support/repositoryJobRig.ts`. Shared rig used by F1, A2 and A3. Not a test.

Rewritten under rule 19 (code they were pinned to changed):

- `tests/hub-execution/v6884-gate-f-path.ts` (F1). Now uses the rig. Its green receipt also carries `ci-preflight` and `ci-model-integration`. Still proves the sheet at real size, reopening and the probe's classifier. Still does not prove a real writer turn (A3 does that).
- `tests/work-queue/v6884-gate-c-publisher.ts`, `tests/work-queue/v6884-session5-g2.ts`, `tests/mounted-ui/v6872-new-models.tsx`, `tests/hub-execution/v6884-gate-c-drive.ts`. Updated for the read/change rule, the required checks, the readiness sentence on the card and the empty-candidate refusal.

## Built in v6.8.8.4, first seen at Checkpoint 1

Do not rebuild. These are first seen on Ty's Mac in the steps above:

- Reopening recovers the job (`recoverBuild`).
- Per-check results from the receipt.
- "Cannot read CI" is not "still waiting".
- The checker avoids the provider of the writer that ran.
- The draft names the writer, the checks and the spend.
- A repair limit of 0 means zero.

## CI

Run 46918862246 (green, 16m48s: 15:47:20Z to 16:04:08Z) on `271955e3`.

Run 46918862246 receipt (sandbox-ci, VALID, 14 pass, 0 fail, 0 not run, 1 not applicable: `evals-package-build`, needs full Xcode): quick lane 566 of 566 files passed, 0 failed, 0 flaky, 10 deferred, 679 s; ci-preflight 628 tests passed; ci-model-integration 4 of 4 files passed; ci-typecheck 0 errors; ci-swift-tests 16 of 16; browser-sim-mac 32 of 32; the four native simulations also ran and passed (bargein 149, ambient 44, voice-input 26, shortcuts 22).

The first Gate A push, `b1d5fc86`, ran as 46914450356 (17m54s; quick lane 666 s, 566 files, 10 deferred): every check passed (ci-preflight 628 tests; ci-model-integration 4 of 4 files; ci-native-bargein 149 scenarios, ambient 44, voice-input 26, shortcuts 22: the four native simulations' first run as named checks) but one quick-lane file, `tests/live-session/v6863-ask-tai.ts`. Its fixture asked for a calendar event "on December 2, 2026 at 3 PM"; on 12-02 after 15:00 that time had passed, and TIA answered "has already passed" instead of asking for approval. It fails the same way at `bad3468c`. The dates are now 30 and 31 days after the run date. `tests/mounted-ui/v6821-roundtable-conversation.tsx` failed beside other lane processes and passed alone (FLAKY), as before.

Before the push (rule 20): `npx tsc -b` clean; `node scripts/preflight.mjs` PREFLIGHT_METADATA_PASS; the quick lane's own list since the last green commit (`scripts/quick-lane.mjs --base d9bd3369 --no-budget`, 565 files) passed but for three files that fail in this Linux container at `d9bd3369` too, which was green on the VM (run 46903751670): `tests/live-session/v6881-shape-math.ts` (no Swift toolchain here), `tests/live-session/v6863-ask-tai.ts` (fails here at `d9bd3369` as well), `tests/mounted-ui/gallery-radial-preview.tsx` (a commit this checkout's history does not hold). A fourth, `tests/hub-execution/v6875-gate9.ts`, pinned the attachment wording "read its text as …"; the wording was kept and it passes.

## Questions for Ty

Do not stop for these. Each has the builder's default.

- **Q1.** Every publisher GitHub request reads the token through a fresh `swift keychain.swift read` (seconds each). Keep it (the token is never held in the launcher's memory), or keep the token in memory for the length of one action? Default: keep as is. Reads no longer block, so the cost is time, not refusals.
- **Q2.** A checker that says FAIL or BLOCKED still opens a draft marked "Offered as a draft, not ready" (v6.8.8.4 design, `hubCandidate.ts`). Keep, or offer no draft? Default: keep (Ty reviews it; it never merges itself).
- **Q3.** The Lead's planning sheet still carries web-page material on a repository job (host abilities, page call limits). Trim it for repository jobs in session 2? Default: yes, in session 2 with the one-path work.
