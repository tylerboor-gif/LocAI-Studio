# v6.8.7.5 — Bring It Home

**IN PROGRESS · Gate 0 done, awaiting Checkpoint 0 · NOT RELEASED · NOT QUALIFIED.** App version stays 6.8.7.4 until the close.
Base: `main` at `073dae0b`. Branch `claude/ecstatic-hopper-n3rktv`. **The candidate is the tip of this branch** (named in the
session report; nothing is pushed after it). Linux-verified only; nothing here is owner-Mac acceptance.

Links: [build plan](docs/build-contract/v6.8.7.5/LocAI_v6_8_7_5_BRING_IT_HOME_BUILD_PLAN_2026-11-17.md) ·
[GATE_0](docs/build-contract/v6.8.7.5/GATE_0.md) (what changed, the measurements, test results, Checkpoint 0) ·
[v6.8.7.4 RESUME as it closed](docs/build-contract/v6.8.7.4/RESUME_AT_CLOSE.md).

## Next steps

1. **Ty:** Checkpoint 0, five minutes, steps in [GATE_0](docs/build-contract/v6.8.7.5/GATE_0.md#checkpoint-0-ty-5-minutes).
2. Then Gate 1, in a fresh Fable session with the planner's kickoff.

## Questions for Ty

1. The plan's six questions, each with a default, are in the plan's "Questions for Ty" section. Answer them there.
2. **Compare Projects kept its 12 px.** The rule was shared with the Hub pages; deleting it outright would have dropped Compare Projects to the 168 px composer reserve. Only the Hub pages lost it.
3. **The empty pane under a short Board:** is that the gap you see, or is the edge itself right now? (Nothing was changed there.)

## Escalations for the one milestone run

- **E1:** `src/utils/bench/suites.ts` reads as a broad change (a registration list for the two new tests), not as REGISTERED.
- **E3/E4:** `src/utils/hub.ts` changed, so 265 protected tests were selected; over budget, the changed test files and many protected tests were deferred. The builder ran the three changed test files and `v6821-canary-closeout.ts` alone: all pass.
- Not run (need macOS): `tests/live-session/tai-senses.ts`, `tests/live-session/v686-mic.ts`.
- Every test that ran passed. Details in GATE_0.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the plan.
- Never read `src/utils/hub.ts` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` for the quick lane.
- Ty pulls in GitHub Desktop; never ask him to check out a commit.
