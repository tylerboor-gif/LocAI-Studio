# v6.8.8.5 "Intake": session 3 kickoff (2026-12-03)

Saved as given by Ty (formatting restored; wording unchanged). Attached: the diagnostics export of job `job_mx7mlc44_6mv6` ("Integrate gemini-4-neon", 2026-12-03 14:31:23).

Continue LocAI v6.8.8.5 "Intake" on claude/trusting-bardeen-2ywdhk. Tip 9b59a307; code tip f9e61e91, green on sandbox CI run 47018737811. Read AGENTS.md and what it tells you to read, then docs/build-contract/v6.8.8.5/PLAN.md, GATE_L.md, GATE_R.md, GATE_B.md. Save this message as docs/build-contract/v6.8.8.5/SESSION_3.md.

## How this session runs [T]

Gate 0 first, alone, fast. Three faults that stop every Hub job. Push it as soon as it is green, write Ty's retest steps at the top of RESUME.md, and tell him in your message that Gate 0 is ready to test. A job of his is waiting on it with a grant that ends about 5:09 pm ET on 12-03.

Then carry on with Gate U and Gate C, also at that pace, without waiting for his result. If he reports a failure, it comes first.

One code push per gate. Paperwork with [skip ci].

## Rules

Testing as rule 20 now reads: npx tsc -b as you go; before a push tsc -b, node scripts/preflight.mjs and the tests you wrote or edited; the CI Mac is the lane; no plain re-runs; no outer timeouts; never raise a test's timeout.

You (Opus) write code; Sonnet subagents map code, write and register tests, write paperwork, read CI. Never end your turn while one is working.

Rehearsal seats are written from a real export's tool log, not invented. Three times a scripted rehearsal passed where a real model failed on behaviour the script did not copy.

No bolted-on fixes [T]. No workaround in Ty's steps [T]. Do not integrate any model by hand. Do not touch jobs job_mx7mlc44_6mv6, job_mx6nj1lw_072l or their branches.

The one firm rule [T]: nobody works on Ty's Mac. The CI VM is the exception.

Never merge. Never dispatch the grid. Never read src/utils/hub.ts or HubWorkspace.tsx whole.

Questions for Ty go in RESUME.md with your default; do not stop for them.

Lines below were read by the planner at 9b59a307.

## Gate 0: three faults that stop every job

### What happened (Ty's Mac, 12-03, job job_mx7mlc44_6mv6, $1.11)

Lead gpt-6.1-sol, writer claude-opus-5-5, checker gemini-3.8-flash, spend limit $5. Three tasks.

Writer task 1: 15 tool calls, then a report ending REMAINING: (1) … (6) …. Marked done after one turn.

Writer task 2: 15 tool calls, then "Do not commit or run CI on the current state. The test list now names a test file that doesn't exist yet", ending REMAINING: with five items. Marked done; the change was minted and pushed (locai/job-job_mx7mlc44_6mv6, 5dc2ab75); sandbox CI run 47125524445 went red on it.

Ty walked away from the Mac during the CI wait. He did not reload and pressed nothing. About nine minutes in: scheduler.stopped, reason "stopped by owner", then doing-without-scheduler. The job read "Paused", and its only action was "Plan · est $0.31".

### 0.1 A seat that obeys the warning is never continued

judgeTurn (src/utils/hubJobLimits.ts:264-270):

```ts
const reached = a.ended ?? (a.budget.spent ? 'tool-calls' : undefined);
if (!reached) return { done: true };
```

The seat is told "LocAI tells you when 2 are left: then stop calling tools and write your report" (hubJobLimits.ts:212). It stops at 15 of 16, budget.spent is false, and the turn is judged done before REMAINING is looked at.

- A report with a REMAINING: line continues the task, whether or not the last call was spent, up to the turns-per-task limit. The same for the checker's seat and for a repair.
- While a writer's last report has a REMAINING: line: the task is not done, no code change is minted, nothing is pushed. At the turns limit the job stops for Ty with that report and "Give it N more turns".
- Rehearsal case built from this job's export: two writer tasks, each stopping one call early with REMAINING:. It fails on f9e61e91.

### 0.2 A job dies when Ty walks away

Each running job holds a lease with a 30-second life (src/utils/hubOwnership.ts:20, ttlMs), renewed by setInterval(…, 8000) (hub.ts:2126). A failed renewal aborts the run: ctrl.abort('Stale execution owner').

A browser slows timers in a page that is hidden or whose display is asleep, to about once a minute after five minutes. The renewal then arrives after the 30 seconds are up, renewJobLease throws "Stale Hub execution owner" because current.expiresAt <= now (hubOwnership.ts:39), and the run is aborted. That fits what Ty saw: stopped about nine minutes after he left, task still doing, no stopJob call (which would have set it back to todo).

This is the planner's reading of the code, not a measurement. Confirm it or find the real cause, and say which in GATE_0.

Fix where it is decided: the lease exists to stop a second scheduler taking a job that has an owner. An owner renewing its own lease late, when nobody else has taken it (same owner, same epoch, not stopped), is still the owner. A late renewal must not kill a healthy run. Then make the heartbeat itself survive a hidden page.

Every timer a job depends on gets the same look: the CI wait's poll (hubCiLane.ts), the stream watchdog (3 minutes), the publisher's read wait, any other setInterval or setTimeout on the job's path. List each in GATE_0 with what a once-a-minute timer does to it. A Hub job must run to its end with the page hidden and the display asleep.

An abort records who asked for it. "stopped by owner" (hub.ts:4877-4878) is said only when the owner pressed Stop.

Tests: with a fake clock that fires timers once a minute, a job runs through a model turn and a CI wait to the draft; a second scheduler still cannot take a live job.

### 0.3 A stopped job must be continuable

A job stopped mid-run or mid-CI-wait, with a live grant, offers what continues it, in words, and picks the CI wait back up by reading the run for the pushed commit. It never offers "Plan · est $x" when it has an approved plan and a candidate.

job_mx7mlc44_6mv6 is in exactly this state: stopped, two writer tasks wrongly done with REMAINING: reports, an unfinished change pushed and red on CI. After 0.1 and 0.3, say in RESUME.md whether it can continue and what Ty presses; if it cannot be continued properly, say so in one sentence and he runs a fresh job. Do not build anything only for this job.

### 0.4 Small, same gate

The estimate before Go was $8.92; the two writer tasks were estimated at $3.94 and $4.79 and cost $0.47 and $0.49, because the estimate assumes no cached input and the turns ran 80 to 97% cached. Use each provider's cache rules in the estimate (the receipts already apply them). Say in GATE_0 what this job's estimate would have been.

During the CI wait the header said "Live · claude-opus-5-5 · 1 request" and the Crew tab said "Nobody is mid-turn". Both say the true thing: waiting on the CI Mac, with the run.

### 0.5 The several-model job, checked for the same faults before Ty runs it

Run Gate B's two-model rehearsal with seats that behave as the real ones did (stop one call early, report REMAINING:, take more than one turn per task) and with the once-a-minute clock. Then read the path for these and write what you find in GATE_0:

- with N models, do turns-per-task and each seat's wallet still fit, and what stops first;
- does a repair that "works only on open models" still get CI's words for each model;
- a model whose request-shape test file is named in REQUEST_SHAPE_TESTS but not yet written (this job's exact state);
- the 8-hour grant against a job of several models with repairs: what happens to a job still open when its grant ends. Today a new grant is refused while the job's branch exists (JOB_BRANCH_EXISTS), so the job is dead with its money spent. A grant must be renewable for the same job and branch, with the macOS dialog. Build that here.

Push Gate 0. Tell Ty. Carry on.

RESUME.md opens with his steps, with costs from real jobs, not the scripted numbers:

1. Start the CI VM. Pull the branch in GitHub Desktop. Restart LocAI. (npm install only if this gate changed package.json or package-lock.json; say which.)
2. Continue job_mx7mlc44_6mv6 if GATE_0 says it can (say what to press), otherwise a fresh Neon job, spend limit $5. He may walk away while it runs.
3. Send the planner the pull request link before merging.
4. Export diagnostics, pass or fail.

## Gate U: the Hub's screen, Ty's notes

- The sticky row, his ruling: "I don't want those pills and notifications scattered across multiple columns and rows in the sticky row. Notifications justified left, buttons justified right, all on the same row." A stop's sentence must not sit above the buttons and push them out of line; it belongs in the "Needs you" pill's popover. Seen on old and new jobs.
- "The Lead is planning" under the title repeats the header's pill. Remove it.
- The sheet's spend limit selector is right-justified like the other selectors on the sheet.
- A no-change job, a stopped job and a blocked job each offer one clear next step on that row.
- Carried from sessions 1 and 2, if not already done: the two slowest tests (tests/recovery-review/owner-decision.tsx, tests/surface-parity/gemini-surfaces-projects-ledger.tsx); tests/mounted-ui/v6862-capability-surfaces.tsx failing beside others.

## Gate C: TIA runs the intake

Ty's goal has TIA launching this whole flow. She can already start Hub jobs. This gate makes her part reliable. The planner has not read this code for this session; a Sonnet subagent maps it first and writes what it finds in GATE_C before you change anything.

### C1. Her fact gathering (first, the workflow depends on it)

What Ty saw on 12-02 for gemini-4-neon ("Ask TIA to gather the facts"; src/utils/tai/analyst/packet.ts, finding.ts):

- She found thinking levels, the default level and a temperature note, each with its page.
- Input kinds, output kinds, context window, longest reply: "unknown after looking · no page loaded".
- Input price, output price, cached price, tool prices, function calling, structured output, built-in tools, how it can be called: "unknown after looking" with three pages read each. The pages she read for price state "$3" and "$15" plainly.
- She showed no working state, no page, no sign she was searching.

Do:

- Find why a page that states a price yields no price, and why four facts loaded no page. Fix the cause.
- She gathers every field the card now shows (18, in groups), and prefers the provider's own pages.
- While she gathers she shows her working state and the page she is reading [T: "TIA should show her 'working' visual state when she is doing a job like this"].
- A test from recorded pages for gemini-4-neon: the fields come back as Ty had to enter them by hand on 12-03 (price 3 and 15; levels low, medium, high, xhigh; default high; temperature ignored in range; function calling and structured output yes).

### C2. She notices and she briefs

- She notices new models and says so.
- She starts the intake job through the same one path as the card ("Integrate N with the Hub"), with the full brief, not only Ty's spoken words.

### C3. Astra's three, on her existing launch

- A spoken fragment can start a paid job before the turn settles, and a re-read turn can start a second (T6).
- A spoken job number can land on the wrong job; an answer goes to the oldest open question (T7).
- Her status covers only jobs she started, four at most, six hours back; a held job always reads "waiting for the owner" (T8).

## Stop for Checkpoint 3

RESUME.md: Ty's steps for her gathering on one model he has not touched, her starting a job by voice, and the two-model job from Gate B if he has not run it yet. Say the private-cloud call count and the paid cost of each step.
