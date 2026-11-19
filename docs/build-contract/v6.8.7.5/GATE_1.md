# v6.8.7.5 Gate 1 — report

**Verdict: Gate 1 (the conversation engine) is done on Linux. NOT RELEASED · NOT QUALIFIED. Nothing here is owner-Mac acceptance.** There is no owner checkpoint after Gate 1; Gate 2 is next.

The Hub can now be talked to while a job runs: you can steer a worker, queue a note for a member's next turn, answer a worker's question, and ask a side question. Every one of these is a plain command with a clear "no, because..." when it is not available. The pieces are code and tests only; no screen uses them yet.

## What changed

- **Commands (`src/utils/hubCommands.ts`, new).** `hubCommands(deps)` gives start, go, revise, say, askEstimate, answer, stop, reopen, accept, sendBack and state. Each returns `{ ok, reason }` and wraps an existing `hub.ts` function. Whether a command is available comes from `src/utils/hubJobActions.ts`, so a refusal always carries its reason.
- **Conversation (`src/utils/hubThread.ts`, new).** `jobThread(job, filter)` is a pure, derived timeline. Only the owner's messages are stored, in the new `HubJob.thread`. `openHubTurn` runs each worker turn:
  - a queued note opens a member's next turn;
  - a steer note rides the next tool result once, and is never sent again;
  - `ask_owner` makes the worker wait for your answer (`answerQuestion`, `waitingOnOwner`);
  - Stop ends the wait;
  - an unwatched job gives up waiting after `askOwnerWaitMinutes` (default 10).
- **Actions (`src/utils/hubJobActions.ts`).** `jobActions` now covers go, revise, accept and sendBack. New `sayAction(job, roleId, mode, runtime)` and a `JobRuntime` type.
- **Hooks in `src/utils/hub.ts` only.** `HubJob.thread`; `JobSettings.maxToolRounds / ownerAway / askOwnerWaitMinutes`; `runHubWorkerTurn` wraps the old body (`runHubWorkerTurnInner`) in `openHubTurn` and passes an explicit `maxToolRounds` (default 12). A task worker gets the `ask_owner` tool (hosted-shell workers do not). `onFileTool` handles `ask_owner` and appends steer notes. `hubThreadStore` is exported. `thread` is added to `HISTORY_WRITABLE`, so "Ask now" still works on a settled job (only the conversation; tasks, files and settings stay read-only). The spend patch in `onCost` no longer writes an unchanged `tasks` key on taskless turns.
- **Attention (`src/utils/attention.ts`).** New reason `question`.
- **Registration.** `tests/hub-execution/v6875-conversation-engine.ts` is added to the `V6875_REGRESSIONS` list in `src/utils/bench/suites.ts`. Claim ids are not registered anywhere in this repo (Gate 0's were not), so none were added.

## What was verified, and where

- **Linux container only:** typecheck, the new test, the tests below.
- **Not verified:** no live provider turn was sent, so no real worker has called `ask_owner` or received a steer note on a provider. Hosted-shell exclusion from `ask_owner` is covered by the offer rule in the tool list, not by a live hosted run. No screen exists for any of this yet. Nothing here is owner-Mac acceptance.

## Test results

- **New test, alone:** `tests/hub-execution/v6875-conversation-engine.ts` passes (10 checks: steer reaches the worker once, queued note opens the next turn, question pauses and resumes, Stop ends the owner wait, ask side turn, commands refuse with a reason, thread is derived).
- **Existing tests run alone, all pass:** `tests/hub-execution/` parallel-attempts, gate-b-lifecycle, 502-complete-job, owner-revision-reconciliation, structured-protocol-boundary, hosted-shell-export, v6875-hub-edge; `tests/artifact-contracts/v6821-canary-closeout.ts`; `tests/provider-wire/` roundtable-tool-call-isolation, hub-spend-authority, roundtable-seat-receipts, cache-production-paths; `tests/surface-parity/` source-iterative-authority, gemini-projects-roundtable-integration; `tests/bench-integrity/` permanent-suites, full-release-execution, qualification-efficiency.
- **Script tests:** `node --test scripts/quick-lane.test.mjs`: 17 pass, 0 fail.
- **Typecheck:** `npx tsc --noEmit -p .` passes.
- **Quick lane (`npm run test:quick`, plans against origin/main): ESCALATED, not a pass.** Every test that ran passed. 26 changed files; 214 protected tests ran, 68 were deferred.
  - **E3:** `src/utils/hub.ts` is protected; 265 protected tests that reach it were selected.
  - **E4:** selection was 656 s against a 240 s budget, so 68 were deferred to the milestone run. Examples: `tests/mounted-ui/draft-header-pill.tsx`, `hub-toolbar-consolidation.tsx`, `mission-crew-waveform.tsx`, `v6831-controls.tsx`, `v6853-dock-placement.tsx`.
  - **E1:** the lane also reported `src/utils/bench/suites.ts` as a broad change (the same one-line registration as Gate 0). The registration is kept; the escalation is reported, not worked around.
  - **Not run (needs macOS):** `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts`.

## Questions for Ty

1. **A stale plan is not approved by Go.** `go` refuses when the plan changed after approval and says to save or re-plan first (the safer reading of house rule 2). Say if you want Go to re-approve in one step.
2. **"Ask now" after a job is finished** needed the job's conversation to stay writable on a settled job (only the conversation; tasks, files and settings stay read-only).
3. **A queued note on a failed turn** goes back in the queue and opens the member's next turn; a steer note that was already delivered is never sent again.
