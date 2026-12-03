## Ty's steps (Checkpoint 1 again)

If a step fails, stop and send the export (step 3). No step makes a private-cloud call. Never type a SHA. Do not close or reuse jobs `job_mx6cgjnh_e2i8` and `job_mx6e5hh4_xgr2`; leave them as they are. Paid: the one Neon job, expected up to about $5.20 (from the L7 rehearsal). The rehearsal's job cost $5.17 (every seat reading every file its task names, whole), over $2, so pick $10 (at $5 the rehearsal stopped at task 4, before the draft).

**0. Set up.** Cost: $0, about 5 minutes.

Start the CI VM (the sandbox Mac, runner `locai-sandbox`). In GitHub Desktop pull this branch, `claude/trusting-bardeen-2ywdhk`. Then:

```bash
npm install
```

Restart LocAI:

```bash
npm run dev
```

**1. The Gemini 4 Neon job.** Cost: expected up to about $5.20, about 40 minutes, most of it the CI wait.

1. Hub > Squad > New models > gemini-4-neon.
2. If the card asks for tools: in "Add what you found" choose "Tools (can it call tools? yes or no)", value "yes", where "vercel.com/ai-gateway/models/google/gemini-4-neon".
3. Press "Integrate with the Hub", then Start.
4. Read the plan and the limits shown. They are in Mission Control > the job > Settings > Limits, and on the sheet.
5. Press Go. On the sheet set the spend limit to $10 (at $5 the rehearsal stopped at task 4, before the draft). Press "Approve and Go".
6. During the CI wait, reload the page once and continue.
7. Approve the draft dialog.

**2. Send the planner the pull request link** before merging anything. Cost: $0.

**3. Export diagnostics, pass or fail.** Cost: $0, 2 minutes. Hub > the job > Export diagnostics > Export safe diagnostics. If a step failed, stop and send the export.

**What you should see that is new:**

- The limits are shown before Go, with their values, and you can change them there.
- A task that reaches its tool calls for a turn goes on in a new turn. It does not stop, and nothing it read is thrown away.
- "Needs you" says "stopped for you" with buttons when a limit you set is reached. It says "question waiting" only for a real question.
- While planning, the board shows Cancel at once, not the old "Plan" button.
- A job where the writer changes nothing offers "Close · nothing to change". It offers no draft.
- The sheet's spend limit is a real stop: the job stops before passing it. Mission Control's Spending row says the same sentence.

---

# Gate L: every limit a repository job can hit (session 1B)

**Gate L: built, CI green: run 46966228760 on `7812483e`.** Nothing here is verified on Ty's Mac. Kickoff: [SESSION_1B](SESSION_1B.md). Gate A: [GATE_A](GATE_A.md). Base: tip `3bc0702e` (code tip `271955e3`, green on run 46918862246).

**What happened (Checkpoint 1, 12-02).** Job 1 (`job_mx6cgjnh_e2i8`, typo in `hubCost.ts`): Gate A worked; the file had no typo, the writer made no change, nothing pushed, $0.07. Job 2 (`job_mx6e5hh4_xgr2`, Integrate gemini-4-neon): the first task's seat made 12 tool calls and stopped at a fixed 12 rounds per turn. $0.18, nothing kept. Ty did not set that number, could not see it, and the Lead did not know it, so it planned a task naming about 18 files. The class: a repository job had limits nobody could see, the planner did not know them, and hitting one threw the work away.

## L1. The inventory

Read at `3bc0702e` by a Sonnet subagent (line numbers are at that commit; `hub.ts` has moved since). Every limit between Start and the draft. "Seen" is before Go. "Lead" is whether the planning turn is told it.

**Before this gate**

| Limit | Value | Set at | Seen | Can change | Lead | When hit (before) |
|---|---|---|---|---|---|---|
| Tool rounds per turn | 12 | `hubThread.ts:68`, used `hub.ts:3466` | no | no | no | See the engines below. Gemini and chat-completions threw "tool-ceiling"; the turn was classed a failure and its reads were dropped; the task went back to todo, "waiting for owner". |
| Tool calls (hosted execution allowance) | balanced: 16 calls, 8 rounds, 20 min, 50,000 tokens | `executionAllowance.ts:14-26` | only in Job settings | yes (ExecutionControl) | no | Provider-sandbox tasks only. Not the CI lane. |
| Output tokens per turn | planning 16,384; check/review 8,192; code-edit 32,768 | `hubModelContract.ts:248` | no | no | no | A cut reply threw "truncated" (`hub.ts:3499`) and the task was recovered once. |
| Task outputRequirement | per task, optional | `hub.ts:207`, `hubOutputRequirement.ts:12` | partly | no | no | Refused before sending when the wallet cannot cover it (`hub.ts:3355`). |
| Tool-result size | 24,000 chars; read 400 lines; search 8 (max 20) hits; listing 200 files | `hubToolResult.ts:17,19,23`; `session.mjs:244`; `tools.mjs:33` | no | no | no | Cut, with a note on how to ask for the rest. One search of 24,804 chars was cut to 24,000. |
| Context growth | grows each round, no compaction | `geminiInteractionsEngine.ts:629`; `anthropic.ts:1168` | no | no | no | Each round re-sent the whole transcript. The estimate did not count it: task 1 cost $0.104 against $0.025. |
| Spend limit (job ceiling) | $2; posture Advisory | `spendPosture.ts:31`; `fullSendAuthority.ts:57` | wording disagreed | yes | no | Advisory enforced 0: it stopped nothing. The sheet's "Spend limit" was only written on the grant. |
| Seat wallet | per seat, clamped to the job's | `hubCommands.ts:147`; `inferenceBroker.ts:185` | in the crew panel | yes | yes | Always hard: refused the request that would pass it; task blocked "spend-policy". |
| Stream watchdog | 180 s | `streamWatchdog.ts:19` | no | no | no | The turn ended and held as a product defect. |
| CI wait | 40 min | `hubCiLane.ts:21` | no | no | no | "Could not read the result"; the pushed change was kept. |
| Publisher read wait | 120 s | `publisher.mjs:37` | no | no | no | `PUBLISHER_BUSY`. Nothing lost. |
| Repairs | 2 per task | `hubRepairLimit.ts:6` | one line under the plan | no control | no | The task stopped for the owner. |
| Plan size | 1-40 tasks (told "normally 1-12"); criteria 1-24 (told 3-8) | `hubPlanContract.ts:42,342`; `hubCapabilitySheet.ts:144,150` | partly | no | yes | Plan refused over 40 tasks. |
| Planning limit | 2 x estimate, at most 25% of the spend limit | `hubPlanBudget.ts:70` | no | no | no | Planning not sent. |
| Grant hours | 8 (max 24) | `hubBuild.ts:89`; `publisher.mjs:158,298` | shown, no control | no | no | Expired grant: the draft step is refused. |
| Recovery retries | 1 same-seat retry, 10 min window | `hubRecovery.ts:22-44`; `hubRecoveryBounds.ts:3` | no | no | no | `tool-ceiling` has no policy row: "Policy tool-ceiling stops execution." |

**What each engine did at the round limit (before).**

- Anthropic: the last round sends no tools (Haiku 5.5: a notice and the calls fail). It ends with prose, no throw.
- DeepSeek: the last round's calls get "answer with what you have", then one more request with no tools. No throw.
- OpenAI and xAI (Responses): the call after the limit is shown "unavailable (tool ceiling)" and dropped. It ends quietly. An empty turn is caught later as an empty completion.
- Gemini: tools are switched off for a "final synthesis" request, which is paid. If that still asks for a tool, the engine throws and drops all it held. This was the failure.
- Chat-completions (Kimi, Z.ai, Alibaba): throws "Tool round limit reached; further execution withheld."

**Now (after this gate)**

| Limit | Value now | Seen before Go | Can change | Lead told | What is kept now |
|---|---|---|---|---|---|
| Tool calls per turn | 16 (12, 16, 24, 32). The Hub counts them. | sheet and Settings | yes | yes | Seat told at 2 calls left and at the last; a call past it is not run. A usable report (60+ characters, nothing under "REMAINING:") is the result. Else the task continues in a new turn from the report, else from the tool results read (up to 96,000 characters, newest first; one that does not fit is marked "not carried"). |
| Engine round ceiling | calls + 2, a backstop | no (not a limit of yours) | no | no | The Hub's budget decides first. If it is reached anyway, the text that arrived and the results are kept and the task continues. Not parked "tool-ceiling". |
| Turns per task | 4 (2, 4, 6, 8) | sheet and Settings | yes | yes | At the limit the task stops for you with its notes kept. Choices: "Give it N turns", "Stop the job". |
| Tool calls, hosted allowance | unchanged | Job settings only | yes | no | Not changed. Provider-sandbox tasks only. Not a row on the sheet. |
| Output tokens per turn | unchanged | row on the sheet | no | no | The cut text is kept; the next turn continues from it. |
| Tool-result size | unchanged (24,000; 400 lines) | row | no | yes | Not changed. Told to the seat and the Lead. |
| Context growth | unchanged; no compaction | no | no | no | Not changed. The estimate now counts the re-sent transcript across rounds, and a continuation starts from the notes. |
| Spend limit | $2 (2, 5, 10, 20), a real stop once set | sheet and Settings | yes | yes | The request that would pass it is refused before it is sent. Work is kept on the task; "Raise the limit to $X" or "Stop the job". |
| Seat wallet | follows the spend limit set before Go (1, 2, 5, 10, 20) | row | yes | yes | Same as the spend limit, for that seat. After Go a change only raises wallets. |
| Stream watchdog | 180 s, not changed | row | no | no | The turn ends; the task continues from what it read. |
| CI wait | 40 min (40, 60, 90) | sheet and Settings | yes | no | The pushed change is kept; "could not read the result". |
| Publisher read wait | 120 s, not changed | row | no | no | Not changed. |
| Repairs | 2 (0-5) | sheet and Settings | yes | no | Unchanged: stops for you, change and checks kept. |
| Plan size | 1-12 told, not changed | row | no | yes | A task that names more files than its calls can read is blocked before approval, with the reason. |
| Planning limit | not changed | row | no | no | Not changed. |
| Grant hours, recovery retries | not changed | no | no | no | Not changed. |

**Which stops a job (one sentence).** The broker refuses a request that would pass the job's enforced spend limit (0 under Advisory, so an Advisory target stops nothing) or a seat's wallet (always hard); the sheet's spend limit now sets a hard stop. Mission Control's Spending row, the sheet and Settings all say it with one sentence: "Spend limit $2.00 · the job stops before passing it" (or, under Advisory, "Spend target $2.00 · an alert only, the job does not stop").

## L2. One place, visible, and the planner knows

- `src/utils/hubJobLimits.ts` is the one description (`jobLimits`, `limitRows`). The engine, the Lead's planning turn (`plannerLimitsText`), the seat's turn (`seatBudgetText`), the sheet and Settings (`HubLimits.tsx`) read it. `DEFAULT_MAX_TOOL_ROUNDS` is gone from `hub.ts`; `JobSettings.maxToolRounds` is retired and ignored.
- Defaults (16 calls, 4 turns) come from the L7 rehearsal, not a guess.
- A plan with a task that cannot fit is a blocker before approval (`limits:<taskId>`).

## L3. Hitting a limit never discards work

The "kept" column above is the answer per limit. The Hub manages the technical limits; it asks you only for a limit you set (spend, wallet, turns, repairs). The estimate counts the re-sent transcript (each named file is 2 calls, plus 1).

## L4. When the job needs Ty

`src/utils/hubStops.ts`: a held task is a stop, with a sentence and buttons (`StopInPlace`). "Needs you" says "question waiting" only for a real question. Next step never says "Nothing to run" on a job that can continue. Planning shows Cancel from the press; Cancel before the Lead's turn plans nothing and says "Nothing was spent".

## L5. The no-change job

No "Open draft PR…". The header and card say "The writer made no change", not "checks failed". "Close · nothing to change" is the primary choice: no model call, nothing pushed. The paid repair is secondary.

## L6. The intake card

- The open select was clipped. The line the kickoff named (`.nm-card { overflow: hidden }`, `41-v6668.css:45`) is there, but no element uses it (the card is `.nm-entry`). Found differently: each glass card's backdrop filter is its own stacking context, so an open list drew under the next card. Fixed with `.nm-entry:focus-within { z-index: 3 }`. The dead `.nm-card` rule is left.
- "Add what you found" offers six facts (adds `tools.functionCalling`). Tools is now an essential fact; a model is not ready without it.
- The sheet shows another lane's "is not available" line only when the chosen lane cannot run.

## L7. The rehearsal

`tests/hub-execution/v6885-gate-l-rehearsal.ts`. It replays the real plan from `job_mx6e5hh4_xgr2` (5 tasks, verbatim, in `tests/hub-execution/fixtures/v6885-gate-l-real-plan.json`) through the real engine, providers scripted at the wire (Lead on Anthropic, writer on OpenAI Responses, checker on Gemini Interactions), on a fixture copy holding the files the plan names.

**Proves:** the job reaches the draft; per task, the turns, tool calls, characters returned, the largest request and the estimate against the scripted cost (within 2x). **Does not prove:** a real model's choices, the real GitHub, the real CI VM, the Keychain dialog or real prices.

Cases:

- The real plan reaches the draft and the numbers are measured.
- The estimate is within 2x of the scripted cost for every task.
- A seat that ignores the notes is refused past its budget; the next turn carries what it read.
- The engine's round ceiling ends the turn; the task continues from the kept transcript.
- A reply cut at the output limit (Gemini and OpenAI) continues in a new turn carrying the cut text.
- A task that uses its turns stops for the owner; more turns continue it from its notes.
- A hard spend limit refuses the request that would pass it, before it is sent.
- Approving a spend limit that moves the seat wallets does not void the approval.
- A plan whose task names more files than its turns can read is blocked before approval.

Per task, from the passing run:

| Task | Seat | Turns | Tool calls | Requests | Tool characters | Largest request | Estimate | Scripted cost | Est./cost |
|---|---|---|---|---|---|---|---|---|---|
| 1 Read facts and map neighbours | gemini-3.8-flash | 2 | 20 | 22 | 304,339 | 257,643 ch (~73,613 tok) | $0.9274 | $0.5327 | 1.74 |
| 2 Add contract, price, price log and lifecycle | gpt-6.1-sol | 1 | 15 | 16 | 106,721 | 282,549 ch (~80,729 tok) | $1.6624 | $1.4139 | 1.18 |
| 3 Add model to code registries and surfaces | gpt-6.1-sol | 2 | 17 | 19 | 165,694 | 350,003 ch (~100,001 tok) | $1.5676 | $1.8884 | 0.83 |
| 4 Write request-shape test and register it | gpt-6.1-sol | 1 | 10 | 11 | 164,222 | 265,563 ch (~75,876 tok) | $1.5661 | $1.0099 | 1.55 |
| 5 Verify zero gaps by reading code | gemini-3.8-flash | 1 | 11 | 12 | 148,595 | 172,427 ch (~49,265 tok) | $0.1794 | $0.2853 | 0.63 |
| Job | | 7 | 73 | 80 | 889,571 | | $5.90 | $5.13 (job total $5.17) | 1.15 |

The job reached the draft at a $10 sheet limit (every seat's wallet set to $10 with it). At $5, task 4 stops before the draft ($4.29 spent); at $2, task 2 stops ($1.26 spent). Each stop says why and offers "Raise the limit" and "Stop the job". The scripted seats read every file a task names, whole (up to 24,000 characters each); the real seat on 12-02 read about 3,970 tokens a round, so the real job should cost less. The job's estimate shown before Go read "Est. $5.92" (planning alone $0.25). Before this gate the estimate counted no repository reads: the real job showed "Est. $0.78", and its task 1 was estimated at $0.025 and cost $0.104.

On `3bc0702e` (the same test, run in a worktree): the main case fails with `the job stopped before the draft pull request: "Read facts and map neighbours" todo: tool-ceiling; checkpoint retained`, after task 1's 12 rounds.

## CI

**Run 46950412028 on `423084b9`: failed, one file.** Every check passed but the quick lane: 349 of 351 files passed; `tests/hub-execution/v688-gate0.ts` failed ("timed out waiting for the plan landed", case `start_in_flight_is_not_waiting_on_ty`), and `tests/mounted-ui/v6875-hub-thread.tsx` failed beside other lane processes and passed alone. A re-run of the failed job passed; that was not taken as the answer.

**v688-gate0, the cause (named).** The proof guards the path Gate L changed (the planning request from the press), so it was instrumented rather than retried:
- Every return in `planJob` between the press and the Lead's turn now logs a line to the job (not in the store; request withdrawn; ownership not taken), and a failure before the Lead's turn is logged instead of being lost in `void planJob(...)`.
- The test's wait reports the job's status, planFailure, whether the planning request is held, the controller, ownerStoppedAt, consentAt and the full log on a timeout, and runs the start-to-plan path 25 times with fresh jobs.
- Here it then failed in about one run in three, every time the same: the plan landed at +6 to +14 ms, TAI pressed Go at +10 to +20 ms, the writer finished and the run paused for a verification decision (status `stopped`, `ownerStoppedAt` null, no Stop in the log), and the wait, polling every 10 ms for the status `planned`, never saw it. The same loop fails the same way at `271955e3`, before any Gate L code.
- Cause: the test waited on a transient status. When TAI's Go and the run follow the plan faster than the poll (a late timer on a loaded Mac), `planned` is gone before it is read. Not Gate L's planning request: in every failure the request had been consumed (`planRequestHeld=false`), the Lead's turn had opened and the plan had landed.
- Fix where it is made: the wait reads the plan's own event (`plan.ready`) or a planning failure, which stays. The timeout is unchanged (4,000 ms). 75 iterations over three runs pass; start-to-plan 9 to 37 ms.
- `commands.stop` while planning (hubCommands `stop` → `stopJob` when `isJobPlanning`, now true from the press): its callers are the owner's Stop and TIA's "stop" request (`stopHubJob`, on Ty's words) only. No failing run's log has "Planning cancelled", and `ownerStoppedAt` was null in each, so nothing called it in that window.

**v6875-hub-thread (beside others).** Its "Ask now" case waited a fixed 20 ms for a scripted side reply, then asserted it. Under load the reply lands later (3 of 11 runs failed with 12 busy processes on 4 cores). It now waits for the side reply itself; the default timeout is unchanged. 6 of 6 runs under the same load passed.

**Run 46961694983 on `46f7cfcc`: green** (pass 10, fail 0, not applicable 5): quick lane 343 of 343 files passed, 0 flaky, 9 deferred, 457 s; ci-preflight 630 tests; ci-model-integration 4 of 4; ci-typecheck 0 errors. The diagnostics were in it; v688-gate0 passed.

**Run 46966228760 on `7812483e`: green, the done run** (pass 10, fail 0, not applicable 5; 20:41:59Z to 20:46:51Z): quick lane 29 of 29 files passed, 0 flaky (v688-gate0 with its 25 start-to-plan runs among them); ci-preflight 630 tests; ci-model-integration 4 of 4; ci-typecheck 0 errors. Later pushes change only docs and state files (`[skip ci]`).

Before each push (rule 20): `npx tsc -b` clean; `node scripts/preflight.mjs` PREFLIGHT_METADATA_PASS; the quick lane's own list (`--base 271955e3`, 351 files, then `--base 423084b9` and `--base 46f7cfcc` for the later deltas) passed but for `tests/mounted-ui/gallery-radial-preview.tsx`, which fails in this Linux container at the base too.

## Tests

New: `tests/hub-execution/v6885-gate-l-rehearsal.ts` (L7), `tests/hub-execution/v6885-gate-l-limits.ts` (unit level, $0: limits, stops, budget, carry, fit, tools essential). Rewritten under rule 19 (each listed in `docs/TEST_DISPOSITION.md`, "v6.8.8.5 Gate L"): `v6875-conversation-engine.ts` (round bound 18, not 12), `output-coverage.tsx` (a truncated reply continues, then stops for the owner), `surface-parity/gemini-turn-identity.ts` (one-turn calls keep `maxToolRounds`), `v6875-hub-shell.ts` and `.tsx`, `v6875-hub-next-step.ts` and `.tsx` (the one spend sentence; a Limits row; a hold is a stop), `mounted-ui/v6875-gate7.tsx` (spend line; lane-off line), `mounted-ui/v6872-new-models.tsx` (tools essential).

## Questions for Ty

Do not stop for these. Each has the builder's default.

- **Q1.** Keep the per-request Keychain read of the publisher token (seconds each), or hold it in memory for one action? Default: keep as is.
- **Q2.** A checker FAIL or BLOCKED still opens a draft marked "Offered as a draft, not ready". Keep, or no draft? Default: keep.
- **Q3.** Trim the Lead's web-page material on repository jobs in session 2? Default: yes.
- **Q4.** The rehearsal's scripted seats read whole files; a real seat may read less. Keep the defaults of 16 tool calls a turn and 4 turns a task, or change them after Checkpoint 1's export? Default: keep, and re-size from the export.
- **Q5.** Seat wallets now follow the job's spend limit when it is set before Go. Keep a separate per-seat amount? Default: follow.
