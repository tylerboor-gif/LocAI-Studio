# v6.8.7.5 Gate 7 - report (issue to draft PR as one conversation)

**Verdict: Gate 7 is built and verified on Linux on substituted transports. A GitHub issue can now be fixed from Hub › Work Queue as one conversation: Fix with the Hub, one consent sheet at Go, the checks and the diff in the thread, and a draft pull request at the end. NOT RELEASED · NOT QUALIFIED · Linux-verified only; no live remote run, no real provider call, no real native dialog, no real GitHub write; nothing here is owner-Mac acceptance.** Start tip `e3a0d126`. Code commits `a9e6ac11`, `87623274`, `51c52354`, `80237e95`, `da16086e`. Corrective commit `9cf703aa` (the draft PR's target; see the corrective section). Corrective 2 commit `6d84802a` (planning a repository job; see its section), plus its docs commit.

## What changed, by item

**Item 0. Provider-copy corrective (Gate 6b).**
- Cause, confirmed in code: `providerExecution.ts` reuses an Antigravity environment by sending `previous_interaction_id` from the saved state, and before reuse it reads `/interactions/{id}`. A 404 retires the runtime. Gate 6b's `deleteCopiesAfterUse` deleted the stored interaction after every completed run, so the second run in an environment found it gone, retired the whole environment and lost its history. The 6b test did not catch it because its fixture kept answering GET for an interaction it had been told to delete.
- Fix (one thing): in `providerCopy.ts` a Gemini stored interaction is a runtime kind. Nothing is deleted after a completed Antigravity run. The saved state keeps every interaction id of the environment (`interactionChain`). When LocAI retires the runtime it deletes each stored interaction, then the environment. OpenAI's stored response is still deleted once LocAI has the result.
- The Gemini retention line in `remoteLaneAdmission.ts` now says so ("deletes the stored interactions and the environment when it retires the environment").
- Test: `tests/provider-wire/v6875-provider-copy.ts`, new proof `v6875.gate7.antigravity_second_run_continues`. Two runs in one environment: the second sends `environment` and the first run's `previous_interaction_id`, no DELETE happens between them, no second environment is made. Then the provider reports the environment gone; the retirement sends one DELETE per interaction and one for the environment; a 500 is shown and not retried. The 6b proof `delete_after_result_on_the_wire` now proves the OpenAI stored-response path through `deleteCopiesAfterUse`. The new proof fails without the fix (checked).
- Record: OpenAI `DELETE /responses/{id}` and `/containers/{id}`, and Claude `DELETE /v1/sessions/{id}`, are confirmed. The Gemini delete addresses for a stored interaction and an agent environment are still unconfirmed against Google's reference.

**Item 1. Fix with the Hub.**
- Before: "Repair with Hub" routed through the preset `repair-ticket-backlog` into the hand set-up; a job from the one box was always Standalone.
- Now: in Hub › Work Queue, with one GitHub ticket selected (or open in the inspector), the button is "Fix with the Hub". It calls `requestWorkHandoff({ start: 'fix-with-hub' })`. `App.tsx` passes it to the Hub page with no preset and no composer. The Hub page calls `hubCommands.start({ ticket: { ticketId, rootId } })`.
- The brief is the issue (`ticketBrief` in new `src/utils/hubBuild.ts`). Title and body are the ask. The issue's task-list items (`- [ ]`) are the acceptance lines; if it has none, the lines of its "## Acceptance" section (what ＋ Ticket writes). Acceptance lines are not repeated in the ask.
- The job is a fix-mode code job on the ticket's repository (the one chosen in the Work Queue header, else the ticket's own, else this app's repository root `self`). The fixed copy is staged as part of starting, before the Lead plans (`stageBuildCopy`). The original is never written.
- Crew: the picked crew minus read-only workers. In the remote lane every worker task is a remote gate, and a gate needs a member that may write (`remoteExecutionCopies` refuses a read-only role).
- One ticket per job for now. With several selected, the bar says so and "Repair with Hub" keeps today's bundle flow (preset and hand set-up unchanged). A ticket that is not a GitHub issue also keeps "Repair with Hub".
- No job type, no preset, no phrase list. The job is an ordinary job with `job.build` (a record) and `job.codeJob`.

**Item 2. One consent sheet at Go.**
- `hubCommands.go` on a ticket job with no recorded consent returns `needsBuildConsent`. Both Go buttons (the plan reply and the sticky row) open the sheet (`src/components/HubBuildSheet.tsx`). That press enrols, grants and sends nothing.
- The sheet shows:
  - who runs it: a segmented choice of the lanes `remoteLaneAdmission` admits (OpenAI Hosted Shell, Claude Managed Agent); a lane whose provider is not connected is named with the reason; the line reads, for example, "OpenAI Hosted Shell runs it · <model> writes";
  - what is sent: the pack tick-list with its count against 2,000 and its size;
  - what the provider keeps: the Gate 6b retention line for the provider shown;
  - the checks each remote check runs: switches; the launcher's proposal for the copy is switched on, other scripts are offered, twelve at most;
  - what may change: the pack's ticked folders and top-level files; dependency and build files are refused unless a switch allows them;
  - the spend limit: segmented $2 / $5 / $10 / $20 plus the job's own target, default the job's target, with the sentence that provider-side limits are best effort and that approving also approves hosted runtime whose price LocAI cannot bound in advance;
  - one switch, "I approve exactly what this sheet shows".
- Binding (house rule 2): switching the approval on records a fingerprint of everything shown plus the plan. Any change (provider, pack, checks, paths, limit) clears it. `approveBuild` recomputes the fingerprint and reads the pack from the launcher again; if either differs it refuses and nothing is enrolled.
- Approve then does, in order, the steps the sheet replaces: seats the writer on the provider shown; approves the verification profile (the checks); enrols the remote lane (`setCodeJobRemoteLane`, unchanged); asks the launcher for the publishing grant (`authorize`, unchanged, with its native macOS dialog); then `go`.
- The native macOS dialogs for the publishing grant and the draft PR are unchanged (the dialog code in `scripts/github/publisher.mjs` was not edited; the corrective added one read-only action there, see below). A run has two: the grant, then the draft PR.
- If a grant already exists and the plan changed (or the job was stopped and reopened with a changed plan), the sheet opens again with the grant restated as fixed. Approving re-binds the approval to the plan now shown, with no new dialog.
- The old screen (More › Team › code workspace › `IssueJobPublishing`) still exists for jobs set up by hand.

**Item 3. In the thread, in order.**
- New `src/utils/hubBuildThread.ts` (types and one pure function; no runtime import of `hub.ts`) and one hook in `hubThread.jobThread`. New entry kinds: `build`, `receipt`, `diff`, `pr`, `provider`.
- Lines: repository copy staged; "You approved what leaves this Mac" (provider, pack count, checks, limit); "Publishing grant" (branch and expiry) or "Publishing grant not approved"; the plan and each worker turn (as before); "Remote check receipt · <gate>" (what ran, passed or failed, counts passed and failed, files changed, pushed or not); "Diff summary" (files changed, lines added and removed, from the launcher's diff of the copy against its base); "Draft pull request" with its link; "Provider copy not deleted" when a task has one; "Stopped at the provider" after a Stop.
- The launcher's lane status now carries counts per checkpoint (`checks: {scripts, passed, failed}`, `changed`) in `scripts/heal/remote-lane.mjs`.
- When the run ends and the last remote check passed and pushed, LocAI prepares the draft PR against the base branch (the branch the job's copy was staged from; see the corrective section) with the issue's title (`preview-pr`, then `approve-pr` with its macOS dialog). If that dialog is refused, no PR is opened, it is not raised again unasked, and the line carries "Open draft PR…". After a restart the conversation offers "Open draft PR…" instead of opening anything unasked.
- The ticket moves to Review when the draft PR exists: `markTicketReviewPr` stores `reviewPr` on the ticket (a local link field), and an open GitHub ticket with one reads Review, also after a refresh from GitHub. LocAI writes no label and never closes or resolves the issue.
- The Hub never merges, never marks the PR ready and never writes a closing keyword. `hubBuild.ts` calls only `authorize`, `preview-pr` and `approve-pr`; the publisher opens drafts only and refuses closing words (unchanged).
- A settled job may still record `build` (added to the Hub's history-writable fields): the diff summary and the draft PR happen after the job is done. It changes no task, evidence or spend.

**Item 4. Stop.**
- Before: Stop aborted LocAI's request. For Claude Managed Agent the session was already interrupted and its status read back. For OpenAI Hosted Shell nothing was sent to OpenAI; the container stayed until the next run retired it.
- Now, for a remote-lane job only (the Hub passes `onStopped`; every other surface is unchanged, and a test checks that): on Stop of a Hosted Shell run in flight, LocAI deletes the container the run works in (`DELETE /containers/{id}`), which ends the run. A confirmed delete retires the runtime record, so a reopened job starts in a fresh container. For Claude Managed Agent the existing interrupt is reported with whether Anthropic confirmed it. The outcome is recorded on the task (`providerStop`), logged and shown in the thread.
- What is left at the provider after a Stop, as the thread says it:
  - OpenAI, delete confirmed: nothing LocAI holds an id for. A stored response of the interrupted request, if OpenAI made one, stays for 30 days by default (LocAI never received its id).
  - OpenAI, delete failed: the container, which may still be running until OpenAI expires it. LocAI deletes it when the job next runs.
  - Anthropic, confirmed idle: the session, its environment and the uploaded files, which a reopened job reuses and LocAI deletes when it retires the session.
  - Anthropic, not confirmed: the same, and it may still be running and billing. The job cannot reuse that session until its state is known (existing rule).
- The job can be reopened. The Hub's own Stop and Reopen are unchanged (`stopJobByOwner`, `reopenStoppedJob`), and approval is required again.

**Item 5. The end-to-end test.** `tests/hub-execution/v6875-gate7.ts`, proof `v6875.gate7.ticket_to_draft_pr`.
- Real on LocAI's side: `hubCommands` (start, go, approveBuild), the sheet's binding, `planJob` and `runJob`, the remote lane (transfer, the actual `verify.mjs` helper, checkpoint ingest), the production publisher with its native-dialog seam, the ticket store.
- Substituted: the model providers (a Lead stream and a Hosted Shell replica), GitHub's Git Data API (a local bare repository, `tests/support/publisherFixture.ts`), the launcher's pack route.
- It proves: the brief from the issue; the copy staged at start; no preset; Go opens the sheet and sends nothing; a provider change clears the approval and a stale approval is refused; a pack change does the same; a refused native dialog leaves no GitHub write, no branch and no PR, and nothing runs; then grant, run, one remote check passed and pushed, draft PR against the base branch, `baseline` in the test (three native calls in all: one refused grant, one approved grant, one draft PR); the stored response deleted and the container kept; the thread order plan, consent, grant, worker turn, receipt, diff, draft PR; no closing keyword anywhere in the conversation; no merge, no ready-for-review, no issue write; the ticket in Review, and still in Review after a refresh.
- Second proof `v6875.gate7.stop_ends_the_provider_run` (item 4, on the provider wire).
- `tests/mounted-ui/v6875-gate7.tsx` proves the sheet on screen: the four things Ty should see, no native dropdown or raw checkbox, the switch clearing on a provider change and on a pack change, and Approve handing over exactly what is shown. That test found and fixed one fault: after unticking a folder the sheet kept the old pack count.

**Item 6. Probe stage `hub-build`.** Two parts, `hub-build-run` and `hub-build-pr`; see `docs/PROBE_KIT.md`. Row fields are written by the page in `src/utils/hubProbeRows.ts` (`buildRow`, same suite `hub-build` as before, new fields only). Tests: `scripts/probe/hub-build.test.mjs`, 6 cases.

## Corrective: the draft PR's target

- Cause (the planner, read in code): `src/utils/hubBuild.ts` set the draft PR's target to `main`, while the publishing grant's base was `staged-head`, the HEAD of the folder the copy is staged from. Ty's Mac is on the build branch, so a draft PR into main would have carried this whole build's diff plus the fix. The plan and the kickoff both said "main"; that was wrong.
- Fix 1: the draft PR targets the branch the job's staged copy was made from. When the copy is staged, LocAI reads the folder's branch name and commit through a new read-only launcher action (`base` in `scripts/github/publisher.mjs`: the branch, its HEAD, GitHub's tip of that branch, and how they relate; it writes nothing and needs no grant) and records them on the job (`job.build.base`). The grant's base is now that recorded commit, not whatever HEAD is at approval time.
- Fix 2: before the consent sheet can be approved, the same read runs again. Go stays blocked, and the sheet says what to do, unless the branch exists on GitHub and its tip there is the staged copy's commit. The lines:
  - "Push this branch first: <branch> is not on GitHub yet (GitHub Desktop › Publish branch)…"
  - "Push this branch first: this Mac has commits on <branch> that GitHub does not (GitHub Desktop › Push origin)…"
  - "Pull first: GitHub has commits on <branch> that this job's copy does not (GitHub Desktop › Pull origin). Then start a new job from the ticket so its copy matches."
  - A detached HEAD: "…is not on a branch (detached HEAD)… Switch to a branch in GitHub Desktop…"
  - The folder moved to another commit or branch since staging: start a new job from the ticket.
  - `approveBuild` repeats the check, so a stale sheet cannot get past it; nothing is enrolled and no dialog is raised when it fails. The check runs once more before the draft PR is prepared.
- Fix 3: the sheet has a first row "Where the pull request goes" naming the branch, and the target is part of the approval's fingerprint. The second macOS dialog shows the target the launcher is given, which is now that branch (the dialog code is unchanged).
- Fix 4: probe part `pr`: `prTargetsMain` is replaced. The row carries `prTargetsBase` (LocAI's record says the PR targets the recorded base branch) and `baseBranchKey`, a number made from the branch name (the name never leaves the Mac). The probe makes the same number from the PR's target on GitHub and compares. New fail codes: `NO_BASE_BRANCH_RECORDED`, `RECORD_SAYS_TARGET_NOT_THE_BASE_BRANCH`, `PR_TARGET_NOT_THE_BASE_BRANCH`. Its own test covers a PR into main from a job staged on another branch (fails) and main when the copy was staged from main (passes).
- Fix 5: `tests/hub-execution/v6875-gate7.ts` now stages the job from branch `baseline` while a different `main` exists on the stand-in GitHub. It proves: the branch and commit are recorded at staging; the sheet names `baseline`; with GitHub's tip moved ("Pull first"), the branch missing on GitHub ("Push this branch first") and a detached HEAD, the sheet is blocked, approval is refused, nothing is enrolled, no dialog is raised and no GitHub write happens; once GitHub matches it clears; the draft PR opens against `baseline`; the second dialog is given `baseline`; the job branch holds one commit on top of the staged copy's commit. `tests/mounted-ui/v6875-gate7.tsx` proves the row on screen and that the approval switch and Approve are disabled while the branch is not on GitHub.
- Everything else in Gate 7 is as it was.

## Corrective 2: planning a repository job

Evidence (Ty's Mac, job "Video: say what actually stopped", diagnostics read by the planner): "Fix with the Hub" started planning at once. Three Lead calls on claude-sonnet-5: 6,494 input tokens ($0.015), 192,342 ($0.387), 197,452 ($0.398); `cachedInputTokens` 0 on all three. A fourth was refused by the $2.00 turn ceiling. $0.80 spent, no plan. The plan button had said "est $0.05–$0.19". The header read "Standalone · 1 ticket", status draft, while the thread said a copy of 4,831 files was staged.

1. **Which tool answer was about 186,000 tokens.**
   - Cause: tool calls were logged on a task, and a planning turn has no task, so nothing recorded them. Now every file-tool call of a planning turn is kept on the job (`planToolLog`): name, argument summary, the size of the result in characters, about how many tokens the model received, and whether LocAI cut it. Worker turns record the same sizes on the task's tool log.
   - From the code path, two results had no real limit. A `workspace_list` with no folder returned up to 4,000 lines of "path (N B)" (the launcher's own limit); measured on this repository, 2,414 files are 116,197 characters, so 4,000 lines are about 193,000 characters. A `workspace_read` with no range returned the whole file, up to 2,000,000 bytes (`src/utils/api.ts`, the file Issue 1 names, is 153,325 bytes; `src/utils/hub.ts` is 501,543). About 186,000 tokens is roughly 650,000 characters, so it was one round carrying the listing plus whole-file reads, or one read of a very large file. The old diagnostics cannot say which call; the new log will on the next run. `workspace_diff` (60,000 characters) and `workspace_search` (20 hits) were already limited.

2. **No cap on tool results.**
   - Cause: the limits above were the launcher's, not the Hub's. Now one cap serves every role (`src/utils/hubToolResult.ts`, called from the Hub's one tool hook in `hub.ts`).
   - The cap is 24,000 characters per result (about 6,000 tokens). A result over it is cut at a line end, says how large it was, and says how to ask for a range ("from" and "to", at most 400 lines at a time) or one folder.
   - A listing of more than 200 files returns the folder level first: each folder with its file count and size, then the files directly there. A range is held to 400 lines.

3. **The Lead had nothing to plan from but the files.**
   - Cause: planning on a staged copy gave the Lead tools and no map, so it read to find out what exists. Now the Lead plans from the code map.
   - `scripts/heal/codeMap.mjs` gained `planMap`: for the files the brief names (file-like strings in the issue that exist in the copy), what they import and the tests that import them: each file's purpose line, exports and tests. Plus the tree at the folder level, as counts. No file contents. Served by a new read-only launcher route `heal/plan-map`.
   - `src/utils/hubPlanMap.ts` reads it when the copy is staged and again before planning if it is missing, and keeps the block on the job (`planMap`). `planJob` puts it in the planning prompt.
   - While planning, a read with no range returns the first 200 lines. The prompt tells the Lead to name files and tests in each task and let the worker read them.

4. **No cache hits: two causes, both in code.**
   - The Claude sender added cache markers only when the optimizer setting was "apply". The setting defaults to "advisory", so a Hub tool loop resent everything at the full input price. Now, on the Hub surface, a turn that offers tools marks its prefix and its newest block unless the setting is "off". Other surfaces keep the setting exactly.
   - The Lead was claude-sonnet-5, which is priced from the table with no exact cache rates, so the cache planner answered "rates are not published" and marked nothing even under "apply". On the Hub surface the planner is now given the multiples LocAI already settles that model's cache usage with (read 0.1x, 5-minute write 1.25x of input).
   - Proof: `tests/provider-wire/v6875-hub-cache.ts`, through the production sender on a substituted transport: three calls; each carries the marker on the system prefix; the second and third carry it on their newest tool result; the earlier turns are resent byte-identical; a non-Hub surface under "advisory" is unchanged; "off" is respected.

5. **Nothing limited what planning could spend.**
   - Cause: planning was checked only against the job's ceiling, one call at a time. Now there is a planning budget (`src/utils/hubPlanBudget.ts`).
   - The limit is twice the top of the estimate shown on the button, never above 25% of the job's ceiling. It is recorded on the job with the estimate (`planBudget`).
   - If the first call's estimate is over the limit, planning is not sent and says so. Every planning call of the attempt is then admitted against one hard budget of that size before it is sent, so the calls together cannot pass it. A refused call stops planning with what it would cost and why. Nothing is retried.
   - Not covered: the separate source-blind verifier turn that follows a parsed plan is not under this limit (it is one call with no tools).

6. **The estimate was too low ("est $0.05-$0.19" against $0.80).**
   - Cause: the figure did not count what a planning turn on a staged copy carries. For a job on a staged copy, the figure on Plan and on Retry planning now comes from what the turn carries: a fixed part of 23,000 characters (the plan shape, the capability sheet and the tool schemas; measured from Ty's first call of 6,494 tokens), the issue, the roster and the map block. The top of the range adds three range reads of 200 lines, each later call resending what came before at the list price with no cache assumed, plus the verifier turn.
   - Retry planning shows today's figure, not the one stored when it failed.

7. **Planning started at the click.**
   - Cause: "Fix with the Hub" staged the copy and called `planJob` at once. Now it stages the copy, reads the planning map and waits. The job shows the brief with one button, "Plan - est $X" (the top of the range). Planning starts only when it is pressed.
   - The one box still starts planning on Start, and its button now reads "Start - plan est $X".

8. **"Standalone · 1 ticket".**
   - Cause: the job was a code job on the staged copy, but the label looked only at the Project. The header now reads "Code job - staged copy of <repository> (N files)" (`jobPlaceLabel`).
   - The end-to-end test checks the label and that a ticket job reaches the consent sheet at Go.

9. **The failed job.** "Retry planning" calls the same `planJob`, which now reads the map if the job has none. Ty's existing job takes the new path: capped tools, the map, the limit, the honest estimate, the cache markers.

10. **No surprises on the remote run (`src/utils/hubRemoteCall.ts`).**
    - Cause: a remote worker call was sent with no price shown first. Now, before it is sent, LocAI works out from the request it has just built what the call carries (the instructions and tool definitions in tokens, the files and their size, the most tokens the provider's agent may read and write) and an estimate at the list price. It shows this in the thread ("Before the remote call") and checks it against what is left under the job's ceiling. Over that, the call is not sent and the line says why. Recorded on the job (`remoteCalls`).
    - Probe part `run` gained the numbers (see `docs/PROBE_KIT.md`).

Tests: `tests/hub-execution/v6875-gate7-planning.ts` (4 proofs: the cap, the listing and the range rules; the Lead plans from the map and the planning calls are recorded, with the estimate and the limit on the call; the limit stops planning before sending, twice, with nothing retried; the one box still plans on Start). `tests/hub-execution/v6875-gate7.ts` now also proves: the click sends no planning call and spends nothing; the header label; the estimate; Plan starts planning; the map is in the prompt; the remote-call line before the receipt; the new row numbers. `tests/provider-wire/v6875-hub-cache.ts` (item 4). `scripts/probe/hub-build.test.mjs` updated. Both new TypeScript tests are registered in `V6875_REGRESSIONS`, path lines only.

New: `src/utils/hubToolResult.ts`, `hubPlanBudget.ts`, `hubPlanMap.ts`, `hubRemoteCall.ts`. Changed: `hub.ts` (hooks: the tool hook, three job fields, `planRange` for a staged copy, the map and the limit in `planJob`, the remote-call preview before a remote worker call), `hubCodeJob.ts`, `hubCommands.ts`, `hubBuildThread.ts`, `hubProbeRows.ts`, `anthropic.ts`, `cacheWire.ts`, `healClient.ts`, `HubWorkspace.tsx`, `HubShell.tsx`, `HubSayIt.tsx`, `scripts/heal/codeMap.mjs`, `scripts/heal/session.mjs`, `scripts/dev-local.mjs`, the probe part and its test.

## Corrective 3: one planning request, one figure, tabs that answer

Evidence (Ty's Mac, tip `d518d89`, Gemini Flash Lead): planning stopped before its second call ("estimated at $0.13; with the $0.038 already spent it would pass the planning limit of $0.16"); the tabs stopped responding; More > Team showed the old code-workspace panel.

1. **Two estimators.**
   - Cause: the button used `hubCost.estimateTurn` through `hubPlanBudget.repoPlanRange`: characters / 4 as input tokens and an expected output (300 tokens for a middle call of the loop). The check before sending was the provider sender's reservation (for Gemini, `geminiRequestEstimate` in `gemini.ts`, then `reservationUsd`, admitted by `inferenceBroker` against the planning budget ref): the request's input plus the model's whole output allowance at the output rate.
   - A reservation is a worst case and a button figure was an expectation, so the second call "cost" several times the first call's settled price.

2. **Planning a repository job is one call with no tool schemas.**
   - `hub.ts` `planRequestFor` assembles the request; `runHubWorkerTurn` takes a new option `noTools`.
   - LocAI assembles: the issue; the code-map entries; the first 40 lines of each file the issue names; for each quoted string (in backticks or quotes, 4 to 120 characters, at most 8 strings) found by a plain fixed-string search in the mapped code files, 12 lines before and after each of the first 2 hits. The total is capped at 16,000 characters; lines over 240 characters are cut (`planExcerpts` in `scripts/heal/codeMap.mjs`; the launcher route `heal/plan-map` now takes the issue text).
   - The Lead may add a top-level "questions" list (at most 2) to the plan. They are shown in the job log and not acted on.
   - The cap on file-tool results and the tool log remain for worker turns.

3. **One figure.**
   - `hubPlanBudget.planCallFigure` prices the exact assembled request (characters / 3.5 as input tokens) at the output cap the call is sent with: 4,000 tokens times the model's thinking factor, 8,000 for Gemini. `hub.ts` `repoPlanFigure` adds the verifier call's estimate.
   - `planRange` (the button) and `planJob` (the check) call the same function; `job.planBudget.checkedUsd` records it.
   - The limit (twice the figure, never above 25% of the job's ceiling) is checked once, before the call. The per-call planning budget is removed.
   - If the reply is not a usable plan, the one repair call is priced the same way and is sent only if it fits what is left under the limit.

4. **Tabs.**
   - Cause: the Team sheet and the consent sheet render in place of the view (`HubWorkspace`), and a tab click, and Plan's own switch to the Board (`HubShell` `onShowBoard`), set the view without closing the sheet. Fix: `setView` closes those sheets.
   - NOT reproduced from Plan alone: with no sheet open the tabs worked in the mounted test during and after planning. The inference is that Team was open. Needs Ty's check on the Mac.

5. **Team sheet on a ticket job.**
   - It shows the crew only (member, model, ceiling, tools). The code-workspace panel is not drawn. The job row is not sticky while the sheet is open, so nothing draws over it (CSS not visually checked here). On a code job, a crew row in the side panel opens the Team sheet on that member.
   - Deviation to flag for Ty: a code job made by hand (not from a ticket: Build from Plan, Repair Ticket Backlog, "Make contained code job") has no consent sheet and cannot run without an approved check profile, so its workspace controls remain reachable, folded, below the crew ("Code workspace for this hand-made code job").
   - For a ticket job these now have no control: restage, upload ZIP, dependency readiness and prepare offline, target version, the issue-publishing consent block. Folder switches are on the consent sheet.
   - Three messages still mention the old panel: `HubWorkspace` ("Restage from the Code workspace panel"), `hubCodeJob.ts` (line about 103), and the "Contained code work" tip.

6. **A free check.** `node scripts/hub/plan-check.mjs --copy <folder> --issue <file.md> --lead provider:model [--builder provider:model] [--ceiling usd] [--json] [--print]`. No network; nothing is sent. It assumes the built-in Lead and Implementer presets; a Squad with other briefs changes the size by the length of those briefs. A model with no published price prints "Unknown".

Tests added or changed: `tests/hub-execution/v6875-gate7-planning.ts` (`v6875.gate7c3.repo_planning_is_one_request_with_no_tool_schemas`, `v6875.gate7c3.shown_estimate_is_the_checked_figure`); `tests/hub-execution/v6875-gate7.ts` (the wire body of the planning request has no tool schema); `tests/mounted-ui/v6875-gate7-tabs.tsx` (two mounted checks); `scripts/hub/plan-check.test.mjs` (2 cases, found by the quick lane's `scripts/**/*.test.mjs` rule). The two new TypeScript files are registered in `V6875_REGRESSIONS` in `src/utils/bench/suites.ts` (path lines only).

Item 7, added after the planner ran plan-check on Ty's ticket (it reported the quoted message as not found). Cause: `planExcerpts` searched each quoted string whole, and the issue quotes the message with an ellipsis in the middle. Fix: a quoted string not found whole is split on "…" and "..."; each part of 8 characters or more is searched, and the lines around the first match are shown. Product code is searched before tests. Test: `scripts/heal/codeMap.test.mjs` C3, with Ty's exact string. After this change: `codeMap.test.mjs` 6 of 6 pass, `plan-check.test.mjs` 2 of 2 pass, `tests/hub-execution/v6875-gate7-planning.ts` passes alone; the quick lane was not run again. On this repository plan-check now shows `src/utils/api.ts:752-776` for that string.

Results (Linux), measured at `c59b3938` plus the docs, before item 7:

- `npx tsc --noEmit -p .`: no errors. `npm run -s check:design`: "Design rules: PASS". `npm run -s check:artifacts`: "OK (2440 tracked files; 13 grandfathered; build folders at most 400 KB)".
- `node --test scripts/hub/plan-check.test.mjs`: 2 of 2 pass. `node --test scripts/heal/codeMap.test.mjs`: 5 of 5 pass. `npm run -s probe:test`: 118 of 118 pass.
- Each alone with `node scripts/run-suites.mjs <file> --no-cache`, each ending `Bench suites: all 1 files in 17 suites passed.` (7 of 7): `tests/hub-execution/v6875-gate7-planning.ts`, `tests/hub-execution/v6875-gate7.ts`, `tests/mounted-ui/v6875-gate7-tabs.tsx`, `tests/mounted-ui/v6875-gate7.tsx`, `tests/mounted-ui/v6875-gate8.tsx`, `tests/mounted-ui/mission-control-polish.tsx`, `tests/provider-wire/v6875-hub-cache.ts`.
- **Quick lane** (`npm run test:quick`): 211 changed files, 25 always-on, 219 change-impact selected, selection 1345 s against the 240 s budget (E4), ran 219, deferred 234. Verdict: `ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED, UNCOVERED, UNCOVERED, E1, E4). Not a pass.` UNCOVERED: `scripts/heal/remote-verify/verify.mjs`, `scripts/hub/plan-check.mjs`, `scripts/hub/planCheckEntry.ts` (no always-on or change-impact test reaches them). E1: `src/utils/bench/suites.ts`. E3: `scripts/github/publisher.mjs`, `src/utils/budgetErrors.ts`, `src/utils/hub.ts`, and four files under `src/utils/tai/capabilities/`. No test file failed. Three cases print FAIL lines that are NOT RUN for lack of a Swift toolchain (`v685.gate_d.senses_parses_browser_iso_dates`, `v685.gate_d.vision_tiles_plan_and_merge`, `v686.e.input_choice_sim`); `tests/live-session/tai-senses.ts` and `tests/live-session/v686-mic.ts` report NOT RUN (macOS only).

Not verified here: any real provider call; the real size and price of the request on Ty's ticket (the planner runs plan-check on it); whether an 8,000-token output cap is enough for a Gemini Flash Lead's thinking plus plan (a cut reply would fail as an unusable plan and take the one repair); the tab and Team sheet behaviour on the Mac; the CSS overlap fix by eye.

## Where the code lives

- New: `src/utils/hubBuild.ts`, `src/utils/hubBuildThread.ts`, `src/components/HubBuildSheet.tsx`, `scripts/probe/probes/hub-build-run.mjs`, `scripts/probe/probes/hub-build-pr.mjs`, `scripts/probe/hub-build.test.mjs`, `tests/hub-execution/v6875-gate7.ts`, `tests/mounted-ui/v6875-gate7.tsx`.
- Changed: `providerCopy.ts`, `providerExecution.ts`, `executionBinding.ts`, `remoteLaneAdmission.ts`, `hubCommands.ts` (start with a ticket, the sheet gate in go, `approveBuild`, `openDraftPr`), `hubThread.ts`, `hubProbeRows.ts`, `HubPackList.tsx` (reports changes), `HubThreadView.tsx`, `HubSayIt.tsx`, `HubShell.tsx`, `WorkQueue.tsx`, `workHandoff.ts`, `tickets.ts`, `healClient.ts` (type), `App.tsx` (the route, no preset), `scripts/heal/remote-lane.mjs` (counts on the checkpoint record), `scripts/probe/probe-list.json`, `src/styles/86-hub-packs.css`.
- Hooks only: `hub.ts` (two type fields `build` and `providerStop`, `'build'` history-writable, the `onStopped` callback beside `onProviderCopy`) and `HubWorkspace.tsx` (take a ticket request and start it; render the sheet; one argument on the probe row).

## New and moved tests

- New: `tests/hub-execution/v6875-gate7.ts` (2 proofs) and `tests/mounted-ui/v6875-gate7.tsx`, both registered in `src/utils/bench/suites.ts` (`V6875_REGRESSIONS`), path lines only. `scripts/probe/hub-build.test.mjs` (6 cases) is discovered automatically.
- Changed: `tests/provider-wire/v6875-provider-copy.ts` (new proof `v6875.gate7.antigravity_second_run_continues`; the 6b delete proof now covers the OpenAI path).
- No test was deleted or moved.

## Test results (Linux)

All of these are for the corrective tip `9cf703aa`. The block after them is for corrective 2.

- `npx tsc -b --pretty false`: no errors. `node scripts/check-design-rules.mjs`: PASS. `npm run check:artifacts`: OK (2413 tracked files).
- `node --test scripts/probe/*.test.mjs`: 350 of 350 pass, 0 fail.
- Run alone with `node scripts/run-suites.mjs <file> --no-cache`, each printing `Bench suites: all 1 files in 17 suites passed.` (10 of 10): `tests/hub-execution/v6875-gate7.ts`, `tests/mounted-ui/v6875-gate7.tsx`, `tests/work-queue/github-publisher.ts`, `tests/work-queue/remote-lane.ts`, `tests/work-queue/gate-d4-adversarial.ts`, `tests/work-queue/remote-lane-ui.tsx`, `tests/work-queue/github-mutations.ts`, `tests/provider-wire/remote-lane-hosted.ts`, `tests/provider-wire/github-service.ts`, `tests/mounted-ui/v6875-gate6b.tsx`.
- **Quick lane** (`npm run test:quick`): 157 changed files, 25 always-on, 217 change-impact selected, selection 1295 s against the 240 s budget (E4), ran 217, deferred 224. Verdict: `ESCALATED: the tests that ran passed, but this change needs a milestone run (UNCOVERED, E1, E4). Not a pass.` Codes: E1 `src/utils/bench/suites.ts`; E2 as before; E3 for `scripts/github/publisher.mjs` (4 protected tests), `src/utils/budgetErrors.ts` and `src/utils/hub.ts` (265 protected tests each); E4 as above; UNCOVERED `scripts/heal/remote-verify/verify.mjs`. No file failed. `tests/live-session/tai-senses.ts` and `tests/live-session/v686-mic.ts` report NOT RUN (macOS only).
Corrective 2, measured at `6d84802a` plus the two registration lines in `suites.ts`:

- `npx tsc -b --pretty false`: no errors. `node scripts/check-design-rules.mjs`: PASS. `npm run check:artifacts`: OK (2420 tracked files; 13 grandfathered).
- `node --test scripts/probe/*.test.mjs`: 350 of 350 pass. `node --test scripts/heal/codeMap.test.mjs scripts/quick-lane.test.mjs`: 22 of 22 pass.
- Run alone with `node scripts/run-suites.mjs <file> --no-cache`: 51 files, 50 print `Bench suites: all 1 files in 17 suites passed.` The 51: `v6875-gate7-planning.ts`, `v6875-gate7.ts`, `v6875-hub-cache.ts`, `anthropic-cache-wire.ts`, `cache-production-paths.ts`, `economics-optimization-off.ts`, `v682-pricing-economics.tsx`, `canonical-cost-authority.ts`, `hub-spend-authority.tsx`, `hub-spend-truth.tsx`, `remote-lane-hosted.ts`, mounted-ui `v6875-gate7.tsx`, `v6875-gate6a.tsx`, `v6875-gate6b.tsx`, the 12 mounted-ui files named hub, mission, thread, shell, draft or guided, all 8 in `tests/recovery-review/`, all 8 in `tests/planner-routing/`, all 9 in `tests/work-queue/`.
- **FAILED: `tests/mounted-ui/mission-control-polish.tsx`** (re-run alone: same result). First failing assertion: `v6664r.v.header_order`, `assert.match(textOf(kids[1]), /Standalone/)` at line 35. The header now reads "Code job - staged copy of <repository> (N files)" for a code job (item 8), so the test's expected word is out of date. Second failing assertion in the same file: `v6664r.v.per_crew_spend_kept`, `0 !== 3` (every crew member keeps a spend lane). Not yet looked into; it may have the same cause or a different one. Not fixed in this commit. **Moved after the lane:** the fixture in that file is a code job, so its header now reads "Code job" (item 8). The assertion checks that label, and that a job with no Project and no code workspace still reads "Standalone". The second failure was a knock-on of the first (the first case threw before it unmounted). The file now passes alone, twice. The quick lane was not re-run after the move.
- **Quick lane** (`npm run test:quick`): 172 changed files, 25 always-on, 217 change-impact selected, selection 1310 s against the 240 s budget (E4), ran 217, deferred 227. Codes: E1 `src/utils/bench/suites.ts`; E2 for several files with no direct test (`hubPlanMap.ts`, `hubRemoteCall.ts`, `hubCodeJob.ts` and others); E3 for `scripts/github/publisher.mjs` (4 protected tests), `src/utils/budgetErrors.ts` and `src/utils/hub.ts` (265 protected tests each); E4; UNCOVERED `scripts/heal/remote-verify/verify.mjs`. The lane did not reach ESCALATED: it ended `FAIL: tests/mounted-ui/mission-control-polish.tsx`, the file above and the only file that failed. `tests/live-session/tai-senses.ts` and `tests/live-session/v686-mic.ts` report NOT RUN (macOS only); three more Swift-toolchain cases report NOT RUN the same way.
- The Gate 7 results before the corrective (the wider list of files run alone, `node --test scripts/heal/codeMap.test.mjs scripts/quick-lane.test.mjs` 22 of 22) were measured at `3fc00917` and were not repeated here.

## Sandbox CI

Not read for this gate; the Gate 7 commits are not pushed. The newest finished `sandbox-ci` run on this branch is for `e3a0d126` (Gate 6c docs commit): conclusion success. That run says nothing about the Gate 7 code.

## Not verified

- Any live remote run; any real provider call; any real native macOS dialog; any real GitHub write or read.
- A real read of the branch tip from GitHub (the `base` action against the real remote).
- The real second macOS dialog naming the branch.
- The lag numbers (`openWorst`, `openHub`, `launcherWaitWorstMs`).
- A real provider delete on Stop.
- The look of the sheet and the Work Queue button in a real window.
- Not covered by a mounted test: the Work Queue button and the App to Hub-page hand-over that starts the job (the offer rule and `hubCommands.start` are tested).
- Real cached-token counts from Anthropic on a Hub tool loop.
- The real size of planning tool results on Ty's repository.
- The estimate against a real planning cost.
- The remote-call line on a real run.
- Unknown until Checkpoint 3: which checks the launcher proposes for LocAI's own repository and how long they take remotely; whether the Lead's plan for a real issue passes the plan check and approval blockers on a remote-lane code job.
- Note on `/context`: the builder cannot run `/context` from inside the session (it is a CLI command, not a tool), so no stop rule was invoked.

## Questions for Ty

- (d) updated: OpenAI `DELETE /responses/{id}` and `/containers/{id}` and Claude `DELETE /v1/sessions/{id}` are confirmed; the Gemini delete addresses for a stored interaction and an agent environment are still unconfirmed against Google's reference.
- (e) Stop on an OpenAI Hosted Shell run now deletes its container, because that request has no cancel address. A reopened job starts in a fresh container (it would have anyway: an interrupted container is never trusted again). Keep?
- (f) Approving the sheet also approves hosted runtime whose price LocAI cannot bound in advance (the sheet says so). The old screen left that to a separate setting. Keep it on the sheet?
- (g) A ticket job's crew drops read-only workers, because in the remote lane every worker task is a remote gate that needs a writer. A checker that reads the result without running a gate would need a lane change. Leave for a later gate?
- (h) Caching on Hub tool loops is now on unless the optimizer setting is "off"; before, it needed "apply". A cache write costs 1.25x input once and reads cost 0.1x after. For claude-sonnet-5 the admission estimate still prices new input at 1x (it has no exact cache-write rate), so the first call of a loop can settle up to 25% above its estimate on the part newly written. Add exact cache rates for claude-sonnet-5 to the table?
- (i) Answered by corrective 3: the planning limit is checked once, against one figure shared with the button; the per-call budget is gone.
- (j) A code job made by hand keeps the folded workspace controls under the crew on the Team sheet. Accept, or give them a different home?
- (k) A ticket job has no restage control now. Is restaging needed?
- (l) Is the output cap (4,000 tokens times the thinking factor; 8,000 for Gemini) right?

## Untouched

`scripts/github/publisher.mjs` gained one read-only action (`base`); its grant, checkpoint, preview and approve paths and both native dialogs are unchanged. Also untouched: workflows; the milestone grid; the quick lane's selection; Mini TAI; the multi-ticket "Repair with Hub" bundle flow.

## Checkpoint 3

```
CHECKPOINT 3 (about 15 minutes; a paid run)
 1. GitHub Desktop › this branch › Pull origin. Quit and restart LocAI. VM off.
 2. Top bar › ＋ Ticket: file Issue 1 from Appendix A of the build plan
    ("Video: say what actually stopped"), title, body and acceptance lines as written.
 (Before step 3 the planner runs plan-check on the ticket and reads its figure.)
 3. Hub › Work Queue › click the ticket › Fix with the Hub, read the estimate, press Plan. Answer the Lead if it asks.
 4. Read the plan reply. Press Go. On the consent sheet Ty should see:
    - Where the pull request goes: "The draft pull request will target claude/ecstatic-hopper-n3rktv, the branch this job's copy was made from (at <7 characters>; GitHub has the same commit)." If it says "Push this branch first" or "Pull first" instead, do that; Go stays blocked until it is clear.
    - Who runs it: "OpenAI Hosted Shell runs it · <model> writes" (or "Claude Managed Agent
      runs it · …" if that segment is chosen).
    - What is sent: the pre-ticked folder list with a line like
      "1,8xx of 2,000 entries · 2x.x MB" (the count against 2,000 and the size).
    - What the provider keeps: "OpenAI keeps the code and the results: stored responses for
      30 days by default, … LocAI cannot see that setting."
    - Spend limit: "$2" selected, and "Spend limit $2.00, recorded on the grant, which ends
      after 8 hours. Provider-side limits are best effort, not a hard cap: …".
    Also on the sheet: the checks each remote check runs (switch off any you do not want)
    and what a checkpoint may change. Then switch on "I approve exactly what this sheet
    shows" and press Approve and Go.
 5. Approve the macOS dialogs as they appear: two. The first names the publishing grant
    (the branch locai/issue-<n>-job-<id>, the paths, the spend limit and when it ends).
    The second, when the last remote check has passed, names the draft pull request
    (its title, its body and its target: the branch this job's copy was made from, which is the branch Ty's LocAI-Studio folder is on, claude/ecstatic-hopper-n3rktv).
 6. When the thread shows the draft PR link, open it and read the diff in GitHub.
    Do not merge yet.
 7. Terminal, LocAI-Studio folder: npm run probe -- --stage hub-build --sha <the new tip>
    Answer its two questions.
Passes when a draft PR exists that Ty would merge.
```
