# v6.8.7.5 — Bring It Home

**IN PROGRESS · Gate 2 done (pushed), Gate 3 next (Opus, planner's kickoff) · NOT RELEASED · NOT QUALIFIED.** App version stays 6.8.7.4 until the close.
Base: `main` at `073dae0b`. Branch `claude/ecstatic-hopper-n3rktv`. **The candidate is the tip of this branch** (named in the
session report; nothing is pushed after it). Linux-verified only; nothing here is owner-Mac acceptance.

Links: [build plan](docs/build-contract/v6.8.7.5/LocAI_v6_8_7_5_BRING_IT_HOME_BUILD_PLAN_2026-11-17.md) ·
[GATE_0](docs/build-contract/v6.8.7.5/GATE_0.md) (what changed, the measurements, test results, Checkpoint 0) ·
[GATE_1](docs/build-contract/v6.8.7.5/GATE_1.md) (the conversation engine, test results, escalation) ·
[GATE_2](docs/build-contract/v6.8.7.5/GATE_2.md) (the conversation on screen, test results, Holds) ·
[v6.8.7.4 RESUME as it closed](docs/build-contract/v6.8.7.4/RESUME_AT_CLOSE.md).

## Next steps

1. **Gate 3**, in an Opus session with the planner's kickoff. No owner checkpoint after Gate 2.
2. Before the milestone run: fix the intermittent `tests/mounted-ui/v6875-hub-thread.tsx` (Hold 1 in GATE_2).

## Answered by Ty (2026-11-18)

- The plan's six questions: all defaults accepted, including changes C1-C5.
- Checkpoint 0 is done: the hub-0 receipt on issue #101 is PASS, REACHES_EDGE, on `a2c5d190`. The gap Ty meant is closed; the empty pane under a short Board is fine as it is.
- The builder's three Gate 1 choices stand: Go never approves a stale plan; a finished job's conversation stays writable for Ask now; a queued note on a failed turn returns to the queue.
- Note (not a question): Compare Projects kept its 12 px; only the Hub pages lost it.

## Holds

- `tests/mounted-ui/v6875-hub-thread.tsx` fails about 1 run in 6 with an uncaught TypeError in `runJob` (a job read after it is gone). Details in GATE_2.
- `tests/provider-wire/runtime-ii-network-edge.tsx` `runtime_edge.fault_budget` fails, also on Gate 0 tip `a2c5d190`; possibly Gate 0's two-sends retry rule (F3), unconfirmed.

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts` reads as a broad change (a registration list for the two new tests), not as REGISTERED.
- **E3/E4:** `src/utils/hub.ts` changed, so 265 protected tests were selected; over budget, the changed test files and many protected tests were deferred. The builder ran the three changed test files and `v6821-canary-closeout.ts` alone: all pass.
- **Gate 1:** quick lane ESCALATED again, E1 (suites.ts registration), E3 (hub.ts, 265 protected tests selected), E4 (656 s over 240 s budget; 214 ran, 68 deferred). All that ran passed; the new test and 14 related tests passed alone; tsc passes. Details in GATE_1.
- **Gate 2:** quick lane ESCALATED, E1, E3 (hub.ts from Gate 1), E4 (661 s over 240 s; 214 ran, 69 deferred). All that ran passed; the new test and 46 related tests ran alone, all pass except the two Holds; tsc and design check pass. Details in GATE_2.
- Not run (need macOS): `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts`.
- Every test that ran passed. Details in GATE_0.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the plan.
- Never read `src/utils/hub.ts` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` for the quick lane.
- Ty pulls in GitHub Desktop; never ask him to check out a commit.
- Gate 3 must not rebuild the thread: the screen calls `hubCommands` only; `HubThreadView` is the one conversation component.
