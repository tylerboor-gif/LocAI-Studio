# v6.8.8.5 "Intake": session 1B kickoff (2026-12-02)

Saved as given by Ty (formatting restored; wording unchanged). The diagnostics export it came with (`locai-hub-diagnostics-full-Integrate_gemini-4-neon_-2026-12-02-17-27-59.json`) stays on the Mac and in this session, not in git (house rule 8).

---

Continue LocAI v6.8.8.5 "Intake" on claude/trusting-bardeen-2ywdhk (tip 3bc0702e; code tip 271955e3, green on sandbox CI run 46918862246). Read AGENTS.md and what it tells you to read, then docs/build-contract/v6.8.8.5/PLAN.md and GATE_A.md. Save this message as docs/build-contract/v6.8.8.5/SESSION_1B.md.

## What happened at Checkpoint 1 (Ty's Mac, 12-02)

Job 1, job_mx6cgjnh_e2i8 ("Fix a typo in a code comment in src/utils/hubCost.ts"). Gate A worked: the sheet read cleanly with no banner, the writer used workspace_read and workspace_diff, found no typo, and LocAI said "The writer made no change" with nothing pushed. The file has no typo; the planner's test task was wrong. Spent $0.07.

Job 2, job_mx6e5hh4_xgr2 ("Integrate gemini-4-neon"). Stopped in its first task, $0.18 spent, nothing written.

- The Lead (claude-sonnet-5-5) planned 5 tasks. Task 1, "Read facts and map neighbours", went to the V&V seat (gemini-3.8-flash) and named about 18 files to read.
- The seat made 12 tool calls (1 read_file, 6 workspace_read, 5 workspace_search), one per round, and was stopped: failureClass: tool-ceiling, "Policy tool-ceiling stops execution.", task back to todo with "Checkpoint retained: tool-ceiling; waiting for owner."
- The cause is a fixed 12 tool rounds per worker turn: DEFAULT_MAX_TOOL_ROUNDS = 12 (hubThread.ts:68), applied at hub.ts:3466. Its own comment says "not an owner-facing limit" (hub.ts:458). Ty did not set it and cannot see it or change it. The Lead is not told it, so it planned a task that cannot fit.
- At the ceiling the Gemini engine turns tools off for a "final synthesis from gathered evidence" (geminiInteractionsEngine.ts:652). That last request ran (46,402 input tokens, 315 output of which 283 were thinking), and then the turn was classed as a failure, so what the seat had read was thrown away.
- The task cost $0.104 against an estimate of $0.025: each round re-sends the growing transcript.
- One workspace_search returned 24,804 characters and was cut to 24,000.
- On screen: the "Needs you" pill said "1 question waiting" and opened the Job conversation, which showed no question. The only sign was a red line at the bottom of the task card on the Crew tab. Next step read "Nothing to run".

Why no test saw it: A3's scripted model makes three tool calls. Nothing in CI runs a job the size of a real integration.

## The rule for this session [T]

Ty: no bolted-on fixes; no workaround in his steps; a gap gets fixed. Raising 12 to a bigger number is not the fix. The fault is a class: a repository job has limits nobody can see, the planner of the job does not know them, and hitting one discards the work. Find the class, fix it once.

## Rules

- You (Opus) write code. Sonnet subagents map code, run tests, write and register tests, write paperwork, read CI.
- Before each push: npx tsc -b, node scripts/preflight.mjs, the quick lane's own computed list.
- A push that carries code never ends on [skip ci]. A push that changes only docs and state files after the code tip is green uses [skip ci]; "done" is the green run on the last code commit, named by SHA.
- No test may depend on today's date; use a date relative to the run or an injected clock.
- Never end your turn while a subagent is working. Never raise a timeout to pass a test. Never merge. Never dispatch the grid.
- The one firm rule [T]: nobody works on Ty's Mac. The CI VM is the exception.
- Questions for Ty go in RESUME.md with your default. Do not stop for them.
- Lines below were read by the planner at 3bc0702e. If one moved, find it; if a finding is not there, say so and stop on that item only.

## Gate L: every limit a repository job can hit

### L1. The inventory (a reading, by a Sonnet subagent, into GATE_L.md)

List every limit that can stop, cut or shrink a repository job between Start and the draft. For each: its name, its value, where it is set (file:line), whether Ty can see it before Go, whether he can change it, whether the Lead's planning turn is told it, and exactly what happens to the work when it is hit. At least:

- tool rounds per turn (DEFAULT_MAX_TOOL_ROUNDS, hub.ts:3466; each provider engine's own handling);
- tool calls per turn, if separate (executionAllowance.ts);
- output tokens per turn and the per-task outputRequirement;
- tool-result size (the 24,000-character cut on workspace_search, and workspace_read's range size);
- context growth across rounds (what is re-sent each round; any compaction);
- each seat's ceilingUsd and the job's spend limit (the export shows spendPosture.mode: "advisory" beside jobCeilingUsd: 2 and ceilingMode: "known-usd"; say in one sentence which of these stops a job, and make Mission Control's "Spending: Advisory · target $2.00" and the sheet's "Spend limit $2.00" say the same true thing);
- the stream watchdog (3 minutes), the CI wait (40 minutes), the publisher's read wait (120 s);
- the repair limit;
- the plan's own limits (tasks, criteria).

### L2. One place, visible, and the planner knows

- A repository job's limits live in one description (extend jobWorkspace or sit beside it), used by: the engine, the Lead's planning turn, the worker's turn, the sheet, and Mission Control's Settings.
- Settings before code [T]: a limit that can stop a job is shown to Ty before Go with its value and is his to change there. Defaults are sized for a repository job, from L3's rehearsal, not guessed.
- The Lead's planning turn is told the limits that shape a task (rounds per turn, result size) and plans tasks that fit. A plan with a task that cannot fit is caught before approval, with the reason.
- A seat is told its own budget for the turn (how many rounds it has, and to report what it has when it nears the end).

### L3. Hitting a limit never discards work

- When a turn reaches its round limit: the seat's final synthesis is kept as the task's result if it is usable; if not, the turn's transcript is kept and the task continues from it in a new turn. It does not restart from nothing and re-read the same files.
- The same rule for every limit in the inventory that can end a turn early. State in GATE_L.md, per limit, what is kept.
- The owner is asked only when the job would go past a limit he set (money, repairs). A technical per-turn limit is the Hub's to manage inside those.
- The estimate counts the re-sent transcript across rounds (task 1 cost four times its estimate).

### L4. When the job needs Ty, the screen says what and where

- The "Needs you" pill opens on the thing that needs him, with the question or the stop in words and the choices as buttons. Not a conversation that shows nothing.
- "1 question waiting" is said only when there is a question.
- Next step never reads "Nothing to run" on a job that is stopped and can continue.
- When planning starts, the board does not flash the old "Plan · $x.xx" button before showing that planning is under way and Cancel.

### L5. The no-change job, from Checkpoint 1's first job

- It does not offer "Open draft PR…".
- Its header and code-change card do not say "checks failed" or "Verification failed"; they say the writer made no change.
- It can be closed as "nothing to change" at no cost. A paid repair is not its primary button.

### L6. Intake card (small, Ty asked)

- An open select's list is not clipped by the card (.nm-card { overflow: hidden }, src/styles/41-v6668.css:45, clips ui-select-menu).
- "Add what you found" offers every fact the card shows, not five (FACT_FIELDS, NewModelsSpace.tsx:30-36).
- Tools are an essential fact [T]: "tools are not optional lol they are used on every surface the model is offered." Add tools to ESSENTIALS (modelIntake.ts:102), so a model cannot be marked ready without it. The integration brief carries it.
- The sheet no longer shows "Claude Managed Agent is not available: No Anthropic text model is available to do the writing." under the "Checked on your CI Mac" choice.

### L7. A rehearsal the size of the real job

- A new test replays the real plan from job job_mx6e5hh4_xgr2 (5 tasks; task 1 names about 18 files; the planner will paste the export's planFingerprint into RESUME for you if you ask, or rebuild it from the brief with integrationJob) through the real engine with providers scripted at the wire, on a fixture copy that has the files the plan names.
- The scripted seats do what a real seat would: one read or search per round for every file the task names, edits across the files the plan lists, a new test file, then the report.
- It must reach the draft. It must fail on 3bc0702e at the round limit. It reports, per task: rounds used, characters returned by tools, transcript size at the last round, and the estimate against the scripted cost.
- Add cases that hit each limit in L1 on purpose and show what is kept.
- Its header says what it does not prove: a real model's choices.

## Push. Stop for Checkpoint 1 again

RESUME.md and the top of GATE_L.md open with Ty's steps, exact commands one per line, with the cost of each:

1. Start the CI VM. Pull claude/trusting-bardeen-2ywdhk in GitHub Desktop. npm install. Restart LocAI.
2. Hub › Squad › New models › gemini-4-neon. Enter tools by hand if the card asks ("can call tools", source vercel.com/ai-gateway/models/google/gemini-4-neon). Integrate with the Hub. Start, read the plan and the limits shown, Go, limit $2, Approve and Go. Reload once during the CI wait. Approve the draft dialog.
3. Send the planner the pull request link before merging anything.
4. Export the job's diagnostics, pass or fail. If a step fails, stop and send the export.

Say in the steps what the job is expected to cost from L7's numbers. If that is over $2, say so and name the limit Ty should pick.

Do not close or reuse jobs job_mx6cgjnh_e2i8 and job_mx6e5hh4_xgr2; Ty leaves them as they are.
