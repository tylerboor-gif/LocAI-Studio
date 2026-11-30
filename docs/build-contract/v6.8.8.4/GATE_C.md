## Checkpoint 2 — Ty's steps (about 30 minutes, $0; private-cloud calls: about 6)

Session 2's two added steps come first, then the plan's steps, adjusted to what was built. The private-cloud calls are turn-1's only.

1. Start the CI VM. Pull the branch in GitHub Desktop, then:

```bash
npm install
```

Restart LocAI.

2. Run turn-1. This time say sentence 6 while she is still answering sentence 5 (about 6 minutes, about 6 private-cloud calls).

```bash
npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
```

3. Look at two things. Mini TIA's glass pill (it sits above the composer and moves with it). And a transcript export (TIA > Conversations > export) for the word "Qwen", on an Apple + Private Cloud conversation.

4. One time, on github.com, add Actions: Read-only to the "LocAI publisher" token. Go to your avatar, Settings, Developer settings, Personal access tokens, Fine-grained tokens, "LocAI publisher", Edit, Repository permissions, Actions, Read-only, then Update (at the bottom). Nothing else on the token changes.

5. Run build-0. Expected: REACHED_THE_GRANT_DIALOG, with the old folder copy shown not matching (`oldCopyMatchesCommit` false, plus the extra and changed counts). Your uncommitted files are allowed for this stage (it measures them). The receipt stays VALID as long as the probe changes nothing in your folder.

```bash
npm run probe -- --stage build-0 --sha $(git rev-parse HEAD)
```

6. In the Hub, on the one box: turn on the "LocAI's code" pill, type a trivial ask (for example "Fix a typo in a code comment in src/utils/hubCost.ts") and press Start. It stages the copy from your last commit, checks the base, then plans. A line in the conversation says which commit and branch it builds on, and how many uncommitted and untracked files are left out. Press Go and stop at the sheet. Read it: the commit and branch, what is left out, "Checked on your CI Mac", the limit. Do not approve.

7. Tell the planner what the sheet and the base line said, and anything unclear.

---

# v6.8.8.4 Gate C - the Hub's repository job, one path that works: built

**Status: built on Linux with tests. Not proven on Ty's Mac or the CI VM.** Only they can prove three things: that a branch written through the Git Data API starts the workflow, that Ty's token can read the runs (step 4 above adds the permission), and that the grant sheet and the base line read right on screen. Commits: `2bf605a2` (publisher.mjs reformatted to one statement per line, no behaviour change; the plan asks for it when a function there is touched, and C1 touched nearly all of them), `96feb796` (the Gate C code), and the test and fix commits after it.

## C1. Named refusals

- `scripts/github/service.mjs` has `REFUSAL_REASONS`: 27 codes. They are the plan's 16, plus GRANT_EXPIRED, PATH_OUTSIDE_ALLOWED, DEPENDENCY_PATH_NEEDS_GRANT, EXECUTABLE_FILE, ORIGIN_NOT_LOCAI, OWNER_DECLINED, NO_GRANT, LANE_NOT_ALLOWED, SECRET_IN_CANDIDATE, CI_NOT_GREEN and CI_NOT_FOUND.
- `GitHubFault` gains `reason`. It is the machine code only, not appended to the message. Unknown values are dropped.
- `publisher.mjs`: all 31 former `fail('conflict')` sites carry a reason. No bare conflict site remains. The forbidden sites that have a cause Ty can act on carry one too. `publisher_blocked` carries LANE_NOT_ALLOWED.
- `routes.mjs` passes `reason` in the JSON error. The remote coordinator's own REMOTE_ and TRANSFER_ codes keep their path. `src/utils/githubClient.ts` `GitHubClientError` has `reason`.
- `src/utils/hubBuild.ts` `REFUSAL_SENTENCE` is one table: one plain sentence per code, saying what Ty can do. `refusalSentence(e)` is used for the grant refusal and the draft PR refusal. A refusal with no code keeps the launcher's sentence.
- The mapping of the 31 sites is in the launcher mapper's report (rows 1 to 31). Each site now carries the code named there, except three. Site 6 split into GRANT_EXPIRED and JOB_BRANCH_EXISTS. Site 7 split into NO_RECEIPT and RECEIPT_MISMATCH. Site 13 split into CANDIDATE_MOVING and GATE_REUSED.

## C2. The copy is the commit

- New `scripts/github/gitCopy.mjs`: `git()` (hooks off, no system or global config, fixed identity; moved from the publisher), `checkoutCommit` (clone `--no-hardlinks --no-checkout`, then checkout `--detach`, the publisher's own way), `headOf`, `leftOut` (counts of uncommitted, untracked and ignored) and `executablePaths`.
- `scripts/heal/session.mjs` `stage(ws, source, { repository: true })` makes the copy from a detached checkout of the folder's HEAD, never its working files. `source.json` records `copyOf: 'commit'`, `baseSHA`, `branch` and `leftOut`. A folder that is not a git checkout is refused (NOT_A_COMMIT).
- The launcher's `/heal/stage` passes `repository`. `healStageRoot(..., repository)` and `stageBuildCopy` use it. Other stages (hand-made code jobs, ZIPs, stage-path) are unchanged.
- The publisher authorizes against `source.json`'s `baseSHA`. A caller `baseSHA` that differs is BASE_COPY_CHANGED. The exact fingerprint comparison is unchanged; it stays the guard that keeps untracked files off a provider.
- The sheet and the Plan button: the publisher's `base` read returns the recorded commit and branch and the left-out counts. `baseCheck`'s line names the commit and says "N uncommitted and M untracked files in your folder are not part of it". `hubCommands.plan` (and `start`) call `checkBaseForPlan` before any paid planning call. A refusal (not on GitHub, GitHub has more, detached HEAD) is written in the conversation with its sentence.
- Executable files: a change to a path the commit records as 100755 is refused with EXECUTABLE_FILE, because the publisher writes every entry as 100644.
- Fixture: `tests/support/publisherFixture.ts` gains the dirty-folder case (untracked, ignored and uncommitted edit, each present before staging, then authorized).

## C3. build-0

- Stage `build-0` is kit-self-check plus `scripts/probe/probes/build-0.mjs`. It needs no launcher.
- Parts: stage (`repository: true`, in a temporary folder); the copy against `git ls-files`; the copy against a clean checkout; the old folder copy against the same checkout (extra, changed and missing counts); the changed-path rules on a canary (`checkChangedPaths` in `publisher.mjs` is now an exported pure function the publisher also uses); origin; the branch against GitHub (GETs only; the service is wrapped so any write throws); and `authorize` on the CI lane with an owner-presence stand-in that records "reached" and stops. Nothing is saved.
- Codes: REACHED_THE_GRANT_DIALOG (pass); STAGE_FAILED, STAGED_COPY_NOT_THE_COMMIT, PATH_OUTSIDE_ALLOWED, ORIGIN_NOT_LOCAI, DETACHED_HEAD, BRANCH_NOT_ON_GITHUB, LOCAL_AHEAD_OF_GITHUB, GITHUB_HAS_MORE (added: "pull first"), NOT_CONNECTED (not-run), JOB_BRANCH_EXISTS, GRANT_NOT_REACHED.
- 24 metrics, counts and true/false only: `uncommittedFiles`, `untrackedFiles`, `ignoredFiles`, `stagedFiles`, `trackedFiles`, `copiedNotTracked`, `trackedNotCopied`, `copyMatchesCommit`, `oldCopyMatchesCommit`, `oldCopyExtraFiles`, `oldCopyChangedFiles`, `oldCopyMissingFiles`, the canary results, the branch facts, `reachedGrantDialog` and `grantSaved`.
- The declared allowance is new to the kit. `probe-list.json` has `stageAllowances: { "build-0": ["DIRTY_TREE"] }`. The kit validates it (only DIRTY_TREE, only a listed stage). It excuses a folder that was dirty before the stage only when its git status is identical after. A stage that dirties the folder is still INVALID. The probe list's hash, recorded on every receipt, covers the allowance.
- The builder's run, on the Linux container's checkout (23 uncommitted, 3 untracked, 2 ignored files; a stand-in GitHub whose branch tip is HEAD): REACHED_THE_GRANT_DIALOG. 2,608 files staged = 2,608 tracked. The copy matches the commit; the old folder copy does not (5 extra, 23 changed, 0 missing). The grant was reached and nothing was saved.
- `hub-build-run` and `hub-build-pr` stay for after a real job.

## C4. The lanes

- Latch at staging: `remote-lane.mjs` `latchRepositoryJob` (lane `ci-verified`, written to the job's marker and the one-way latch) is called by `stage(..., repository: true)` before the copy is made. `remoteLaneOf` accepts a lane value (`LATCHED_LANES`: remote-verified, ci-verified) instead of calling any other value corrupt.
- `enrollRemoteLane` moves a `ci-verified` job to the provider sandbox (more restriction). `requireLane` (the remote coordinator) needs `remote-verified`. A refused or cancelled grant on the CI lane leaves the job exactly as it was. On the provider-sandbox lane, which is not on the proof path, enrolment still happens just before the grant.
- Lane `ci-verified` ("Checked on your CI Mac") is the sheet's first and default choice. The job's own writer edits the contained copy with the file tools. `workspace_run_check` is not offered (`hubCodeJob.codeJobToolsFor`).
- The code-profile check (`hub.ts` `runTaskChecks`) is satisfied by the CI result (`src/utils/hubCiLane.ts` `ciVerifyCodeChange`). The publisher pushes the candidate as a work-in-progress checkpoint. `sandbox-ci.yml` runs on `locai/**` too. A read-only publisher action `ci-run` reads the run for exactly that commit (GET `/actions/workflows/sandbox-ci.yml/runs?head_sha=...`, GET `/actions/runs/<id>/jobs`). Those are the only `/actions` paths `service.mjs` allows, GET only.
- Green is a pass ("green, N not run: ..." when steps were skipped). Red is a fail, with the failing steps' names and the run link as repair evidence (the job's repair limit, `maxRepairs` 2); then it waits for Ty. Cancelled, not found, or still running after 40 minutes is inconclusive: not a failure, nothing claimed. Each run is recorded on `job.build.receipts` with `ci`.
- The draft pull request on the CI lane is offered only when the run is green for exactly the pushed commit (`draftPrOffer`). The publisher checks again at preview and approve (CI_NOT_FOUND, CI_NOT_GREEN). The PR body names the run and any steps not run.
- The dependency-path refusal applies on both lanes.
- Branches: a ticket job keeps `locai/issue-N-job-<id>`. A job with no ticket uses `locai/job-<id>` and needs no issue. That touched BRANCH, active, authorization, `service.mjs`'s ref path, the PR body ("No ticket"), `hubBuild`'s fallback name and the sheet header. There is no third dialog to create an issue.
- Unchanged: `allowedPaths`, `safePath`, the secret scans, the base fingerprint, Git Data API writes only, no merge, no force, no closing keyword, both native dialogs.
- Only the Mac and the VM can prove that a branch written through the Git Data API starts the workflow, and that Ty's token can read runs. Step 4 of Checkpoint 2 adds the permission.
- **Limit, named:** the bounded tail of the run's output is not returned for a red run. Reading a job's log needs GET `/actions/jobs/<id>/logs`, which redirects to blob storage and is not allowed by the publisher's service. The failing steps' names and the run link go back instead. See Question 1.

## C5. What proves a repository job

- No page verifier. `planJob` and `runTaskChecks` no longer call `containedAcceptanceSnapshot` (the whole copy, 128 KB cap) for a repository job (`job.build`). Acceptance reads the change (`snapshotDiff`: changed paths and the diff).
- `leadSheet` (`hubCapabilitySheet.ts`) tells the Lead that a repository job exists, its two lanes, its three proofs, and that its criteria use `reviewer` and `owner` only (`host-script` is for pages).
- The checker reads the diff as a read-only seat on a different provider from the writer. With none on the crew, review is BLOCKED: "The checker must be a seat on a different provider from the writer. Add one to the crew, then recheck."
- Three proofs are shown: the CI result for the commit (the receipt line), the checker's read of the diff, and Ty's review of the draft PR.

## C6. One start

- `StartBrief.repository { rootId, ticketId? }`. `start()` makes the same repository job whoever asks: a Work Queue ticket (the old `ticket` field still works), the one box with the "LocAI's code" pill (`rootId: 'self'`), or a New models card (Gate D).
- A repository start plans on the same press as any other job (the box shows the estimate first): stage from the commit, base check, plan map, the Lead plans. A ticket job used to wait for a separate Plan button (Gate 7 corrective 2). That wait is gone.
- TIA's executor (`src/utils/tai/controls/taiHub.ts`) is unchanged. Nothing in the path needs the Hub screen (the commands-only test in the page-side report).
- A role's limit is clamped to the job's ceiling at start (C7).
- KNOWN_FAILING: both entries were rewritten or retired and removed. The list is now empty.

**Overlapping paths, listed.** Nothing new is built on them. They retire in .5.

| Path | Where it is used |
|---|---|
| `selfbuild-locai` preset (`hub.ts:1369`) | `src/components/IntegrationBatchCard.tsx:91-92` (`requestHubJob` with presetId `selfbuild-locai`); `tests/benchmark-canaries/runtime-verifier-truth.tsx:123-124`, `:189` |
| `repair-ticket-backlog` preset (`hub.ts:1373`) | `src/App.tsx:2015` (the Work Queue's self-heal hand-off with `ticketIds`); `HubWorkspace.tsx:1777` (`seed.presetId`) |
| `src/components/IssueJobPublishing.tsx` | Imported by `src/components/HubCodeJobUI.tsx:1`, used at `:234` and `:296`; tests `tests/work-queue/remote-lane-ui.tsx`, `tests/mounted-ui/v6875-gate6b.tsx` |
| Hand-set-up code-job controls | `CodeWorkspacePanel` (`HubCodeJobUI.tsx:77`, "Make contained code job" at `:114-116`); `CodeChangeCard` (`:239`); mounted in `HubWorkspace.tsx` at `:1296`, `:2492`, `:2592` |

## C7. Money that fits the task

- `hubModelContract.ts` has `HubTaskClass` and `OUTPUT_CAP_BY_CLASS`: planning 16,384, check-script 8,192, review 8,192, code-edit 32,768, generation the model's whole allowance. A task that declares `requiredOutputTokens` (its `outputRequirement`) gets that instead. `resolveHubRequest` takes the class. The wallet still caps it. Hard Stop is unchanged.
- `hub.ts` passes the class for every call (review, planning, check-script for the verifier turn, code-edit on a code job, generation otherwise). It asks effort `low` on check-script and review turns (dropped, with a reason, on a model without that rung).
- `hubOutputRequirement`: the writer's minimum follows the class (code-edit on a code job), not the model's whole allowance.
- `remoteCallPreview` prices input and output separately (`inputUsd`, `outputUsd`) and the line names both.
- The class only ever lowers a reservation. With no wallet, a model whose production default is already below the cap keeps its default. The test owner found the first version raised claude-sonnet-5's 8,192 default; that is fixed.

**Reservations, before and after** (computed by the page-side test owner). The list output rate is $10 per million tokens on both models. The Lead preset is claude-sonnet-5. The Implementer preset is gpt-6.1-sol, with a native 128,000 allowance. A wallet is set, which is how the Hub always calls when the job has a budget.

| Call | Model | Before | After |
|---|---|---|---|
| planning | claude-sonnet-5 | 64,000 tokens, $0.640 | 16,384, $0.164 |
| planning | gpt-6.1-sol | 128,000, $1.280 | 16,384, $0.164 |
| code edit | claude-sonnet-5 | 64,000, $0.640 | 32,768, $0.328 |
| code edit | gpt-6.1-sol | 128,000, $1.280 | 32,768, $0.328 |

## Found by the tests and fixed before push

- A CI-lane job never ran after its grant. `codeJobRunProblems` still required a local verification profile.
- The sheet's provider-sandbox lane had no check switches after switching lanes. They are now offered from the proposal.
- The dirty-folder allowance could miss an untracked file edited in place. It now compares the status, the uncommitted diff and the untracked files' contents.
- Also caught and fixed in C7: the class cap raised claude-sonnet-5's 8,192 default (see C7).

## Tests

Full dispositions are in `docs/TEST_DISPOSITION.md` ("v6.8.8.4 Gate C"). `KNOWN_FAILING` is now empty.

**New files.**
- `tests/work-queue/v6884-gate-c-publisher.ts`: the dirty folder staged from its commit; the old working-folder copy refused STAGED_COPY_NOT_COMMIT; BASE_COPY_CHANGED; NOT_A_COMMIT; EXECUTABLE_FILE; named reasons through the publisher and `routes.mjs`; the CI lane (latch, declined grant, wip checkpoint, `ci-run`, draft PR only on a green run).
- `scripts/probe/build-0.test.mjs`: the verdict codes, the file comparison, the read-only guard, and a full run on a dirty scratch repository (reaches the grant dialog, nothing saved, old copy differs, numbers and booleans only, GETs only, folder untouched).
- `tests/hub-execution/v6884-gate-c-hub.ts`: `refusalSentence`, `baseCheck`, the lanes and sheet lines, `ciVerifyCodeChange`, `draftPrOffer`, `leadSheet`, `resolveHubRequest` by class, the writer's minimum, `remoteCallPreview`, and the before and after reservations.
- `tests/hub-execution/v6884-gate-c-drive.ts`: a ticket-less repository job through `hubCommands` alone on the CI lane, from start to CI result and checker; plan refuses before any planning call when the base refuses; a role's limit never above the job's. It is the case that caught the missing-profile bug.
- `tests/mounted-ui/v6884-gate-c-box.tsx`: the one box's "LocAI's code" pill toggles and Start passes the target.

**Rewritten under rule 19.**
- `tests/support/publisherFixture.ts` (options added; older tests unchanged).
- `scripts/probe/probe.test.mjs`: the DIRTY_TREE allowance cases.
- `tests/hub-execution/v6821-contained-profile.ts`: the old whole-tree 146 s build retired, with its `KNOWN_FAILING` entry; replaced by `v6884.c2.contained_profile_authority_and_an_unchanged_copy_on_both_stage_paths`.
- `tests/hub-execution/v6875-gate7.ts`: a repository start plans on the same press; the CI Mac is first on the sheet.
- `tests/hub-execution/v6875-gate8.ts`: pinned the $0.25 planning wallet removed in v6.8.7.5, with its `KNOWN_FAILING` entry; rewritten around today's limit.
- `tests/mounted-ui/v6875-gate7.tsx`: the sheet opens on the CI lane first.
- `tests/mounted-ui/v6875-gate7-tabs.tsx`: the `base` answer is substituted (fixture).

**Before-state failures (as the test owners reported them).**
- `v6821-contained-profile.ts` and `v6875-gate8.ts` were the two `KNOWN_FAILING` entries. The first pinned a 146 s whole-tree build from the working folder; the second pinned a $0.25 planning wallet that no longer exists. Both are removed.
- `v6875-gate7.ts`: a repository start no longer waits for a second Plan press, so the old flow failed against the new start.
- `v6875-gate7.tsx`: the sheet no longer opens on the provider sandbox, so the old first-choice case failed.
- `v6875-gate7-tabs.tsx`: Plan now reads the base first, so it needed the launcher's `base` answer.
- Before the fix (a worktree of 3302e43a, the A5 tip):
  - `tests/work-queue/v6884-gate-c-publisher.ts`: does not compile there (REFUSAL_REASONS, CI_LANE, latchRepositoryJob not exported); a shimmed copy failed all 17 proofs on their own assertions (for example "owner-untracked.txt is not in the staged copy", "Invalid GitHub data or request.", "latched before any grant").
  - `scripts/probe/build-0.test.mjs`: fails to load (no `probes/build-0.mjs`). `scripts/probe/probe.test.mjs`: "dirty before a declaring stage is VALID" and the allowance validation fail.
  - `tests/hub-execution/v6821-contained-profile.ts` (rewritten): "the staged copy is the commit, not the dirty folder". `tests/hub-execution/v6875-gate7.ts` (rewritten): "a repository start plans on the press that started it".
  - `tests/hub-execution/v6884-gate-c-hub.ts`: does not build (no `src/utils/hubCiLane`). `tests/hub-execution/v6884-gate-c-drive.ts`: all 5 fail (for example `build.ticket.number` undefined, not 0; the repository start does not plan; a $3 role stays $3 on a $2 job). `tests/mounted-ui/v6884-gate-c-box.tsx`: both fail ("the pill is in the box").
- A test-isolation fault, found and fixed in the test: a job left running by one proof wrote into the next proof's copy (every heal path mapped to the current fixture), which tripped the start-of-run continuity check. Each drive now stops its job and waits until it is idle.

All touched files pass on Linux (final run before push).

## CI

- Sandbox CI run 46465972452 on ff45ab4d: failed on one quick-lane file. Receipt VALID: 7 pass, 1 fail, 1 not run (evals-package-build, NEEDS_FULL_XCODE). Typecheck, build, native build, browser-sim (32 of 32), Swift tests (15 of 15) and design lint passed. Quick lane: 385 files, 384 passed, 1 failed, 1 escalation (E1), 17 deferred.
- The one failure: `scripts/probe/open-1.test.mjs` pinned stage `talk-1` without `talk-turns`, which v6.8.8.3 corrective G1 added. It was not selected before; Gate C changed the probe list, so the quick lane ran it. Rewritten under rule 19 (the expectation includes `talk-turns`); listed in TEST_DISPOSITION.md. Not a product fault.
- Sandbox CI run 46470632142 on 9c1c6295 (the fix): success. Receipt VALID: 7 pass, 0 fail, 2 not run: evals-package-build (NEEDS_FULL_XCODE, runs in Ty's check-up probe) and the quick lane's verdict, ESCALATED (code E1, one escalation, base the last green run 3302e43a): 385 files, 385 passed, 0 failed, 17 deferred. Swift tests 15 of 15; browser-sim 32 of 32. https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/46470632142

## Questions for Ty

1. A red CI run returns the failing steps' names and the run link, not the tail of the log (the log GET is not on the publisher's allowlist). Add GET `/actions/jobs/<id>/logs` (it redirects to a signed blob URL) in .5?
2. Ticket jobs now plan on Start (one press, estimate first), as the plan's C6 says. The separate Plan button after staging is gone. OK?
3. The checker must sit on a different provider from the writer. A repository job whose crew is all one provider gets "BLOCKED: add a seat on another provider". OK, or fall back to the Lead with a warning?
4. The task check waits up to 40 minutes for the CI run, reading it every 30 seconds (one GET each). OK?
5. The probe-list allowance (`stageAllowances`, only DIRTY_TREE, only a listed stage) is a new mechanism in the kit. It lets build-0 run on a folder with uncommitted files, because measuring them is its point. OK to keep, or should build-0 require a clean folder?

## Carried to .5

- The log tail for a red CI run (Question 1).
- TIA's wiring onto the one start (the plan puts it in .5).
- Retire `selfbuild-locai`, `repair-ticket-backlog`, `IssueJobPublishing` and the hand-set-up code-job controls onto the one path.
