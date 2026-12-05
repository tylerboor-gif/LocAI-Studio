# v6.8.8.5 "Intake": plan and session 1 kickoff (2026-12-02)

Saved as given by Ty (formatting restored; wording unchanged).

## Kickoff

Start LocAI v6.8.8.5 "Intake" on a new `claude/…` branch cut from `main`. `main` holds v6.8.8.4 "Turn" (merge `bad3468c`) plus the housekeeping merge after it. The milestone grid passed on v6.8.8.4 for the first time (run 46799722763: 625 of 625 files, all native simulations passed). That is your baseline: anything red after this is yours.

Read `AGENTS.md` and what it tells you to read, then `docs/build-contract/v6.8.8.4/CLOSEOUT.md` (its carried list). Save this message as `docs/build-contract/v6.8.8.5/PLAN.md` and push.

### Ty's goal for this build [T]

"A functioning new model intake workflow that can be launched by TIA … the Hub can produce a new version of LocAI that has integrated identified new models (multiple new models in one job) correctly through their necessary tool/pricing/capability registries, listed in the global ledger and Squad areas and anywhere pricing/receipt/telemetry is shown or stored, and available on every applicable surface in the same manner every other model is … Same rules for new generative models."

The first model is Gemini 4 Neon. Do not integrate it by hand. The Hub does it.

### Where it stands

A Hub job has never changed LocAI's code. In v6.8.8.4 the publishing half was proven on Ty's Mac (staging from the commit, the grant, the push, the check on the CI Mac, the draft pull request). The first real job, a one-line typo fix, stopped at the writer for $0.05. Every layer of this path has been found broken by Ty running it, one fault per attempt, an hour or more each.

This build stops that. Faults are met in CI and by reading the assembled turn. Ty is asked to run a Hub job only when Gate A is green.

### The sessions

| Session | Gate | What |
|---|---|---|
| 1 (this one) | 0, A | CI covers what the grid covers; the single job made true; stop for Checkpoint 1 |
| 2 | B | Several models in one job, each with its own outcome; the three older paths retired |
| 3 | C | TIA notices new models and launches the job |
| 4 | D, E | One source for a model's facts; generative models; discovery; the smaller carried items |
| last | Z | Close |

Only session 1 is specified here. The planner writes each later kickoff after reading the code at that tip.

### Rules

- You (Opus) write code. Sonnet subagents read and map code, run tests, write and register tests, write the paperwork and read CI.
- Before each push: `npx tsc -b`, `node scripts/preflight.mjs`, and the quick lane's own computed list for the diff (rule 20).
- A push that carries code never ends on `[skip ci]`. Never end your turn while a subagent is working.
- "Done" is a green sandbox CI run number on the tip, and RESUME.md opening with Ty's steps.
- Never merge. Never dispatch the milestone grid.
- No bolted-on fixes [T]. No workaround in Ty's steps [T]. Fix the cause where the thing is made, once.
- Never raise a timeout to make a test pass.
- Never read `src/utils/hub.ts` (7,087 lines) or `HubWorkspace.tsx` whole.
- The one firm rule [T]: nobody works on Ty's Mac. The CI VM is the exception.
- Questions for Ty go in RESUME.md, each with your default. Do not stop for them.
- Every file and line below was read by the planner at `bad3468c`. If a line moved, find it. If a finding is not there, say so in RESUME.md and stop on that item only.

### Gate 0: CI covers what the grid covers

The sandbox CI run on the v6.8.8.4 candidate ran 38 test files (run 46792453656). On an over-budget selection the quick lane runs its protected set and defers the rest. Two things only the grid ran: `node scripts/preflight.mjs`, and the four native simulations (bargein, ambient, voice-input, shortcuts). The v6.8.8.4 close found two unregistered tests only at the grid.

- **Preflight in the lane.** Sandbox CI runs `node scripts/preflight.mjs` on every push, as its own named check in the receipt.
- **Native simulations in the lane.** When a push touches `scripts/tai-native/`, sandbox CI runs the four simulations (`runPreflight({ native: true, collectNative: true })`, `scripts/run-suites.mjs:73-79`), each a named check. Not on other pushes.
- **First push:** sandbox CI green. Record the run number and the lane's time in GATE_0.md.

### Gate A: one job, true

#### What happened to the typo job (Ty's Mac, 12-01, job `job_mx58ut6l_or0u`)

- The writer (gpt-6.1-sol) answered only: "No project files are in scope for this job, so I could not read or edit src/utils/hubCost.ts. No files were changed." It asked the Lead to "enable access … in the job settings". The only tool it used was memory.
- The workspace tools were on its tool list. `toolsForRole` (`hub.ts:2970-2980`) gives a contained code job the workspace tools through `codeJobToolsFor` (`hubCodeJob.ts:130-137`).
- Its prompt said two opposite things:
  - `filesIndex` (`hub.ts:1754-1761`) tells every job with no Project files: "No project files are in scope for this job. Say so rather than guessing at file contents — the user chooses which files a crew may see, in the job settings." Only `settings.output === 'repo'` gets other wording, and a repository job's output is `'job'` (`hubCommands.ts:153`).
  - The code-job briefing says "CONTAINED CODE JOB. The repository is a FIXED COPY. Read with workspace_search … workspace_read" (`hub.ts:4246`; the Lead's copy is at `:3562`).
  - The model obeyed the first, in that sentence's own words. `filesIndex` is called from `hub.ts:1818`, `:3069`, `:3560` and `:4290`.
- Then: "script ci:push · Not run · The candidate could not be pushed to the job branch: Rem…" on a candidate with no changed files (`hubCiLane.ts:99`), and "Needs review · 1 of 1 check could not run".
- Why no test saw it: fixture F1 (`tests/hub-execution/v6884-gate-f-path.ts:119`) uses `scriptedEngine`, which replaces the writer's turn. The prompt and the tool list are never assembled in it.

#### A1. Read the turn the way the model does

- With the product's own functions, assemble the full writer turn and the full checker turn (system text, briefing, files line, tool list) for two jobs:
  - started from the Hub's one box with "LocAI's code" on;
  - started from Hub › Squad › New models › "Integrate with the Hub". This one attaches a file, `wire-in-<model>.md` (`integrationJob`, `modelIntake.ts:309-322`), so `filesIndex` takes its other branch and tells the writer to use `read_file`.
- A Sonnet subagent reads each one whole, as the model would, and lists:
  - every sentence that contradicts another;
  - every tool named that is not on the list, and every tool on the list never named;
  - every instruction that sends the model to Ty or to "the job settings" for something the job already has.
- Put the list in GATE_A.md. This is a reading, not a test.
- Fix what it finds where the text is made, once. One description of a job's workspace feeds both the prompt and the tool list (Astra's H11): one function says what a job's files are and how they are read, and every caller uses it.

#### A2. A prompt-contract test

For both ways of starting the job and for each seat, on the real assembled turn (not a copy of its strings):

- it never says no files are in scope when the job has a staged copy;
- every workspace tool the briefing names is on the tool list, and the reverse;
- the task names the file or the model.

#### A3. The real engine against a scripted provider at the wire

- A new test drives the same no-ticket path as F1 with the real engine. The provider's HTTP is the stand-in, as the provider-wire tests already do by assigning `globalThis.fetch` (`tests/provider-wire/blind-acceptance-hub.ts:26`).
- The scripted reply is a model's: tool calls to `workspace_search`, `workspace_read`, `workspace_edit`, then a final message.
- It must show: the request the writer's provider receives carries the workspace tools; tool calls run against the contained copy; the change reaches the candidate, the push, the CI read, the checker (also at the wire, on another provider) and the draft.
- Cases: the writer changes one file; the writer changes nothing (A4); the writer calls a tool that is not offered; a revoked grant; the checker blocks.
- Keep F1 for what it proves (the sheet at real size, reopening, the probe's classifier). Each test's header says what it does not prove.

#### A4. What the writer did is recorded and said (H11)

- Each writer turn records: the tools offered, the grant, the staged commit, and the count of changed files.
- A readback before any push: the candidate's diff is read; an empty diff is never pushed.
- A writer that changed nothing is said as that. The thread says the writer made no change and quotes its last message; the job offers the next valid step. No "could not be pushed … Remote issue changed".
- No repair call is spent while a tool the repair needs is unavailable.

#### A5. The publisher's reads wait their turn

- On Ty's Mac the sheet's first box read "LocAI could not read this job's branch or GitHub (Remote issue changed. Reload and review both versions.)" on three opens over an hour. A page reload and one more try cleared it. The launcher was not restarted. GitHub answered 200 for the ref throughout.
- On the `base` action that sentence can only be `PUBLISHER_BUSY` or a 409/412/422 from GitHub (`service.mjs:133`). The publisher has one flag for every action, reads included (`publisher.mjs:99`, `:758-759`, released at `:789`).
- Suspects, not findings. Three callers can reach the publisher when a repository job opens:
  - `HubThreadView.tsx:192` → `commands.recover` → `recoverBuild` → `status` (`hubBuild.ts:512`, `:542`);
  - `IssueJobPublishing.tsx:56` → `status`, re-run whenever the job's change record updates (mounted from `HubCodeJobUI.tsx:235` and `:297`);
  - the sheet → `loadSheetFacts` → `checkBase` → `base` (`hubBuild.ts:258`, `:63-65`). Find what held the publisher across an hour and what a reload ended. Name it in GATE_A.md.
- Read-only actions (`status`, `base`, `ci-run`) are never refused because another action is in flight. They wait, bounded.
- The sheet shows the publisher's named reason, not only its sentence (`checkBase` keeps `message(e)` and drops the reason, `hubBuild.ts:65`).
- A3 and F1 drive the real publisher's one-at-a-time rule.

#### A6. Start is governed by readiness (H12)

- Today "Integrate with the Hub" is enabled, and only its hover text says the job cannot finish (`NewModelsSpace.tsx:174-175`). Pressing Start begins paid planning.
- One readiness check decides whether Start is offered, for both ways of starting. When it is not ready, the reason is shown at the card, at the estimate and at Start, before any paid call.
- The hover text about v6.8.8.5 goes when Gate A is green.
- The sheet's spend limits are $2, $5, $10 and $20. Anything shown or written for Ty names only an amount he can choose.

#### A7. Required checks by kind of change (H13)

- `ciVerdict` is green when the receipt is trusted and no check failed (`hubCiLane.ts:52-57`). `ciGate` refuses only a failed check or missing evidence (`publisher.mjs:529-533`). A check that did not run passes both.
- Each kind of change names the checks that must have run and passed on the candidate. A model integration requires its request-shape test (`REQUEST_SHAPE_TESTS`, `modelIntegration.ts`) and the completeness suite. A required check that did not run is not green, in the page and in the publisher.
- Wording: "1 not run: ci-quick-lane (ESCALATED)" (`ciCoverageLine`, `hubCiLane.ts:64-69`) reads as a failure for a lane that ran its selection and passed. Say how many files ran and how many were deferred. Never say or imply the lane ran everything when it deferred files.

#### A8. Cancel means cancel (H14)

- `ciVerifyCodeChange` calls the publisher's checkpoint before looking at its signal (`hubCiLane.ts:90-96`). A cancelled job must not push.
- `wait` (`hubCiLane.ts:84-87`) does not handle a signal that is already aborted, and leaves its listener when the timer wins. Fix both.
- Tests: cancel before the push, cancel during the CI wait, cancel after green.

#### Built in v6.8.8.4, never seen on Ty's Mac

Do not rebuild these. Checkpoint 1 is where they are first seen: reopening recovers the job (`recoverBuild`); per-check results from the receipt; "cannot read CI" is not "still waiting"; the checker avoids the provider of the writer that ran; the draft names the writer, the checks and the spend; a repair limit of 0 means zero.

### Push. Stop for Checkpoint 1

RESUME.md and the top of GATE_A.md open with Ty's steps, exact commands one per line, with the cost of each step:

1. Start the CI VM. Pull this branch in GitHub Desktop. `npm install`. Restart LocAI.
2. The typo job, from the Hub's one box ("LocAI's code" on; "Fix a typo in a code comment in src/utils/hubCost.ts"; limit $2). The sheet, dialog 1, then during the CI wait reload the page and continue, then the draft (dialog 2). He closes the pull request and deletes its branch.
3. Only if step 2 reached the draft: the Gemini 4 Neon job from Hub › Squad › New models ($2 a job, $6 in all). He merges its pull request into this branch, pulls, restarts, sends one message to Neon in Interact, and runs the closing probe.
4. He exports each job's diagnostics, pass or fail. If a step fails he stops and sends the export.
5. He notes any lag or stutter while the job runs with the VM on (measured properly in session 4).

No private-cloud calls. Paid calls: the two jobs only.

### Carried inside this build (later sessions; do not build now)

**Session 2, several models in one job.**

- An array of typed targets as the one input (today `integrates` is one `{ provider, model }`, `modelIntake.ts:320`). One job, one grant, one branch, one CI run, one draft. Each model has its own outcome, so a retry redoes only the open ones.
- A two-model rehearsal with one passing and one failing.
- The message proof is tied to the build revision (today it is written once per model and never updated, `modelIntake.ts:73-79`).
- Mixed attachments under cancellation (the rest of H14).
- Retire `selfbuild-locai`, `repair-ticket-backlog`, `IssueJobPublishing`, the old batch ending (`IntegrationBatchCard.tsx`) and the hand-set-up code-job controls onto the one path.
- Carbon and Hydrogen as the first two-model job (their two records disagree; they read not "Wired in").

**Session 3, TIA launches it.**

- She notices new models and says so. She starts an intake job with a full brief, not only Ty's words.
- A spoken fragment can start a paid job before the turn settles, and a re-read turn can start a second (Astra's T6).
- A spoken job number can land on the wrong job; an answer goes to the oldest open question (T7).
- Her status covers only jobs she started, four at most, six hours back; a held job always reads "waiting for the owner" (T8).

**Session 4, model truth and the rest.**

- One source for a model's facts (prices restated two or three times; defaults in four places).
- The price log's modes: Fast Mode and long-context rates (Opus 5.5, Grok 4.7).
- Generative models: a shared contract; an image or video id is classed as chat unless its name says so; Compare lags.
- Scheduled discovery for Alibaba, DeepSeek and Z.ai.
- The Antigravity lane.
- Lag and stutter with the VM running: measure, then fix.
- A Lessons Learned entry per job, from real outcomes, at no extra spend.
- Small: issue #63; the launcher's one connection; the .3 list's toggle rows, 13 caret folds and grandfathered checkboxes and selects; the check-up misses listed in CLOSEOUT.
- Not to build unless Ty says: "Use my own change".

**Moved to v6.8.8.6 [T]:** the voice carry-overs (Smart Turn re-run, a recogniser trial, retiring the page's five older echo rules, the echo canceller and gate level question). Do not build them in this build.
