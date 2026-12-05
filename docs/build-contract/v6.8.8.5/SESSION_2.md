# v6.8.8.5 "Intake": session 2 kickoff (2026-12-03)

Saved as given by Ty (formatting restored; wording unchanged).

---

Continue LocAI v6.8.8.5 "Intake" on claude/trusting-bardeen-2ywdhk. Tip 2fabf68c; code tip 7812483e, green on sandbox CI run 46966228760. Read AGENTS.md and what it tells you to read, then docs/build-contract/v6.8.8.5/PLAN.md, GATE_A.md and GATE_L.md. Save this message as docs/build-contract/v6.8.8.5/SESSION_2.md.

## Where it stands (Ty's Mac, 12-02)

For the first time a Hub job changed LocAI's code and the CI Mac judged it. Job job_mx6nj1lw_072l ("Integrate gemini-4-neon"), $1.40:

- The writer (gpt-6.1-sol) finished four of five tasks inside the new limits: 11 files, +156/-15, pushed to locai/job-job_mx6nj1lw_072l (fa57c7a4).
- Sandbox CI ran on each of three pushes (46979917164, 46980560174, 46981117236). All three failed on one line: `src/data/exactModelContracts.ts(1,1): error TS6133: 'GEMINI_NEON' is declared but its value is never read.` Receipt each time: 1 pass, 1 fail, 13 not run.
- Two automatic repairs ($0.24, $0.21) never touched that line, because the writer was never shown it. Then the repair limit stopped the job. No draft.
- The planner checked the Hub's branch: with that one line removed, tsc -b is clean and both tests/exact-models/v6884-integration-gaps.ts and tests/provider-wire/gemini-neon-request.ts pass.

## Order of work, and what gives way [T]

1. Gate 0, small: how this session tests. Cap it at about 45 minutes.
2. Gate R: a job that goes red on CI gets itself to green. Needed by every job.
3. Gate B: several models in one job. This is the planned work of this session and it takes precedence over anything that only serves the one blocked job above.
4. One checkpoint for Ty at the end.

## Rules

- You (Opus) write code. Sonnet subagents map code, write and register tests, write paperwork, read CI.
- Testing, effective now (replaces rule 20; your first commit rewrites rule 20 in docs/HOUSE_RULES.md and AGENTS.md to say this):
  - While coding: npx tsc -b and only the test files you are writing or changing.
  - Before a push: npx tsc -b, node scripts/preflight.mjs, and the tests you wrote or edited. Do not run the quick lane in the container. The CI Mac is the lane.
  - One code push per gate. Paperwork after a green code tip goes up with [skip ci]; "done" is the green run on the last code commit, named by SHA.
  - A push made to learn something from the Mac runs nothing in the container beyond typecheck.
  - Read a red run once and fix from its output. No plain re-runs. A test that fails must say why in its own message.
  - No outer timeouts on a lane or a test run. Never raise a test's timeout to pass it.
  - No test may depend on today's date.
- A rehearsal at real size is required for any change to what a job does (extend tests/hub-execution/v6885-gate-l-rehearsal.ts).
- Never end your turn while a subagent is working. Never merge. Never dispatch the grid.
- No bolted-on fixes [T]. No workaround in Ty's steps [T]. Do not integrate any model by hand and do not cherry-pick the Hub's branch.
- Never read src/utils/hub.ts or HubWorkspace.tsx whole.
- The one firm rule [T]: nobody works on Ty's Mac. The CI VM is the exception.
- Questions for Ty go in RESUME.md with your default. Do not stop for them. Already answered: Q1 keep the per-request Keychain read; Q2 keep the "not ready" draft; Q3 trim the Lead's web-page material on repository jobs (do it in Gate B); Q4 keep 16 calls and 4 turns; Q5 seat wallets follow the spend limit.
- Lines below were read by the planner at 2fabf68c. If one moved, find it; if a finding is not there, say so in RESUME.md and stop on that item only.

## Gate 0: how this session tests (cap: about 45 minutes)

- Rewrite rule 20 as above.
- A focus run on the CI Mac. workflow_dispatch on sandbox-ci.yml with an input listing test files: it runs typecheck and those files only, prints a receipt marked as a focus run, and is never counted as a gate's green or as a job's CI evidence. Use it for Mac-only failures instead of a full lane.
- Balance the lane's three groups by recorded duration (they ran 381, 443 and 531 s in run 46914450356).
- Only if time is left in the cap: the two slowest tests (tests/recovery-review/owner-decision.tsx 99 s, tests/surface-parity/gemini-surfaces-projects-ledger.tsx 80 s). Otherwise carry them.

## Gate R: a red CI run is repaired from what CI said

### R1. The repair turn is given the failing checks, in CI's words

- Today a red run reaches the job as "The failing job's log, last 40 lines" (service.mjs:90 jobLogTail; publisher.mjs:559-563; hubCiLane.ts:186). Those lines are the upload step that runs after the probe. On 12-02 they held nothing about the failure.
- The receipt already holds it. A failing probe result can carry a detail map (scripts/probe/receipt.mjs:119-134); the typecheck row's was firstError: src/data/exactModelContracts.ts(1,1): error TS6133: …. sandboxEvidence (publisher.mjs:595-621) keeps each row's id, result, code and counts and drops detail.
- Carry each failed check's detail through sandboxEvidence → CiCheckRow (hubCiLane.ts:30) → the code-change record → the repair prompt. codeRepairEvidence (hubCodeJob.ts:219-230) reads only rec.checks (scripts run in the copy), which is empty on the CI lane (failingScripts: [] in the export).
- The repair prompt on the CI lane says: which checks failed on the CI Mac, each with its file, line and message; which did not run because an earlier one failed; and that CI on the next push is the check. It does not say "run the failing script with workspace_run_check" (hubCodeJob.ts:228); that tool is not offered there.
- The thread and the "blocked" popover show the same failing checks in the same words, not the log tail.
- Typecheck's detail must carry every error, up to a sensible number, not only the first.
- The repair prompt was 24,000 characters with the diff cut at 20,000 (hubCodeJob.ts:226). Send the diff of the files the failing checks name, then a list of the other changed files.
- Rehearsal case: a candidate with an unused import goes red on typecheck and is green after one repair, with the scripted writer editing only the line the prompt names. It fails on 2fabf68c.

### R2. Repair state

From job job_mx6nj1lw_072l after Ty raised Repairs from 2 to 3 and pressed "Repair again":

- A third repair task was created (artifact.repair-requested repair 3/3) and never ran. repairAgain (hubCommands.ts:394-402) queues it and then runs the job only if (canContinueJob(jobId)). The earlier 2/2 repair task is still blocked with "Repair ceiling reached (2/2)" (hubRepair.ts:46-63). Find why the job did not continue and fix it where it is decided.
- The card then said "1 of 1 check failed after 3 repairs" and "The repair limit is reached (3 of 3)" with the third not run. A queued repair is not a used one.
- Raising the limit makes "Repair again" available at once, from the card, without a visit to Settings: the stop offers "Allow one more repair" as a choice (hubStops.ts).
- The estimate went from $4.03 to $12.18 when the repair was queued, and "Repair again" read "est $1.31" for repairs that cost $0.21 to $0.24. Estimate a repair from what the earlier repairs of this job cost.
- A message the owner sends to a seat before a repair is in that repair's turn. Show that it was.

### R3. What the screen says while this happens

- The header said "checks failed · your call" and "Needs you" while automatic repairs were still running and pushing. While the Hub is repairing on its own it says so, with the count.
- "Open the draft pull request in GitHub" (hubBuildThread.ts:90) was shown under a failed CI receipt when no pull request existed. Label a link by what it opens.
- The sheet's "Each seat's wallet" row showed 1.5 selected with the spend limit at $5, against its own sentence.
- diagnostic.invariant revision-without-change: Code change · self is revision 8 but no file-changing revision event was recorded. Find the cause or remove a false alarm.

### R4. Tools offered, visible [T]

Ty: "how do I see what tools are enabled for them? Is there a way to have that included in the receipts/telemetry data?"

- Per turn, the tools a seat was offered are shown on the task card beside the tools it used, and are in the diagnostics export and the Ledger's row for that turn.
- Gate A's writerTurns is recorded (hub.ts) and is not in the export (hubDiagnostics, the tasks map near line 218). Fix that as part of this.

### R5. The blocked job: bounded [T]

Ty left job_mx6nj1lw_072l blocked on purpose and would like to continue it. He also ruled that this must not shape the session.

- Required: jobs saved before this session still load and show their state truthfully after your changes. Add a fixture built from that job's shape and a test that loads it.
- Expected to fall out of R1 and R2, at no extra design: opening that job, its queued repair runs with CI's words, pushes to its own branch, and CI judges it.
- Do not build anything whose only purpose is this job: no rebasing, no re-staging onto a moved branch, no migration tooling. The job's copy was staged from 2fabf68c and this session moves the branch. If the job cannot finish because its target has moved, it says so in one plain sentence and Ty runs a fresh job. Say in GATE_R.md which it is.
- Do not touch, close or reuse that job or its branch yourself.

## Gate B: several models in one job

Ty's goal: "multiple new models in one job … correctly through their necessary tool/pricing/capability registries, listed in the global ledger and Squad areas and anywhere pricing/receipt/telemetry is shown or stored, and available on every applicable surface."

### B1. One input: a list of typed targets

- Today a job integrates one model: integrates?: { provider, model } (hubBrief.ts:279, hubCommands.ts:57 and :160, hubBuildThread.ts:64, HubSayIt.tsx:35, HubWorkspace.tsx:370-400, modelIntake.ts:323, hubProbeRows.ts:146-195).
- Make it a list. One job, one grant, one branch, one CI run per push, one draft. integrationJob takes the picked models; the brief file carries each model's facts in its own section.
- The New models bar ("1 picked · Send 1 to Model Integration") becomes "Integrate N with the Hub" and opens the Hub's one box prefilled, the same path as a single model.

### B2. Each model has its own outcome

- The plan, the checks and the result are per model: which models are wired with zero gaps, which are not and why. requiredChecksFor (hubCiLane.ts:64-65) and the ci-model-integration check name each model's request-shape test.
- A retry or a repair redoes only the models still open. A model that is done is not re-read or re-written.
- The draft's text and the job's summary list each model's outcome. A job where one model passed and one failed offers the draft for the passing one only if that is honest about the other; say in GATE_B.md what you chose and why, with your default in RESUME.md.
- The "sent one real message" proof (recordProvenMessage, modelIntake.ts:73-79) is written once per model and never updated. Tie it to the build revision the model was wired in.

### B3. The cost of several models

- Every round re-sends the whole transcript; nothing is compacted (GATE_L's inventory). One model cost $1.40. Between tasks and between models, carry the seat's notes, not the raw tool results, and do not have a later task re-read files an earlier task already summarised unless it must edit them.
- The estimate shown before Go is per model and in total. Report the rehearsal's numbers for two models.

### B4. Retire the older paths

Onto the one path, in the same gate (rule 19: retire the tests pinned to what you remove):

- selfbuild-locai (src/utils/hub.ts, src/components/IntegrationBatchCard.tsx);
- repair-ticket-backlog (src/App.tsx:2015, src/utils/hub.ts);
- the integration batch: src/utils/integrationBatch.ts (329 lines), src/components/IntegrationBatchCard.tsx (160), useIntegrationBatchRunner and both IntegrationBatchCards mounts in HubWorkspace.tsx, onBatch in App.tsx:4425;
- src/components/IssueJobPublishing.tsx (141 lines) and the "Hub Model Integration preset" route under "More ways to do this".

Ticket jobs keep working through the one path. If retiring one of these would strand saved jobs of that kind, say so and keep them readable.

### B5. Intake carries every parameter the transport can send [T]

Ty: "the new model intake workflow must include temperature, adaptive thinking, effort levels, etc. any parameter that can be sent on the transport should be included. That way we don't end up patching it as I notice later, which happened with Gemini Hydrogen."

- The packet already has 18 fields (PACKET_FIELDS, modelDiscovery.ts:370-374): input and output kinds, context, longest reply, effort levels, default effort, thinking, temperature, function calling, structured output, hosted tools, transport restrictions, four prices, aliases, retirement.
- The card's fact list (factsChecklist, modelIntake.ts:120-170) shows six and the hand-entry select offers six (FACT_FIELDS, NewModelsSpace.tsx:30-38). On 12-02 TIA had found "default thinking level: high"; the brief did not carry it and the Hub wrote the default as unknown.
- Every field is shown on the card, each known with its source or "not known yet"; every field can be entered by hand; every field goes into the brief. "Mark ready" requires the ones the model's transport sends (decide the list from the provider's request builder, not by hand); the rest may be "unknown, with the reason".
- Keep the card readable: group the fields; do not hide any behind a caret.
- TIA's own fact gathering (what she finds and keeps) is session 3. Do not change it here.

### B6. Rehearsal

Extend the L7 rehearsal: a two-model job where one model passes and one fails its request-shape test. It must show the per-model outcome, a repair that touches only the failing model, and the draft. Report per-model cost.

## Push. Stop for Checkpoint 2

RESUME.md and the top of the gate report open with Ty's steps, exact commands one per line, with the cost of each from the rehearsal's numbers:

1. Start the CI VM. Pull claude/trusting-bardeen-2ywdhk in GitHub Desktop. npm install. Restart LocAI.
2. Gemini 4 Neon. Either open the blocked job job_mx6nj1lw_072l and continue it (only if GATE_R says it can finish), or start a fresh one from Hub › Squad › New models. Spend limit $5.
3. Send the planner the pull request link before merging. Then merge into this branch, pull, npm install, restart, one message to Neon in Interact, and npm run probe -- --stage hub-build --sha $(git rev-parse HEAD).
4. Only if Gate B is built: pick two models on New models (Carbon and Hydrogen if they still read not "Wired in"), "Integrate 2 with the Hub", spend limit from the rehearsal's number.
5. Export each job's diagnostics, pass or fail. If a step fails, stop and send the export.

No private-cloud calls.
