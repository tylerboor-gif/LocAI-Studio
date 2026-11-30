# v6.8.8.4 "Turn" session 3 in progress: Gate A6 (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Session 3 kickoff, which wins over PLAN and SESSION_2 where they differ: [SESSION_3](docs/build-contract/v6.8.8.4/SESSION_3.md). State: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md).

**Status:**
- Sessions 1 and 2 done: Gates 0, A, B, A5 and C built. Sandbox CI green on `9c1c6295` (run 46470632142).
- Checkpoint 2 run by Ty on `cdfcc101`, on 11-30: build-0 passed; turn-1 failed at both gains (5 of 6 found); the typo job's Go button reads as spending. Table in BUILD_STATE.
- Session 3 in progress: Gate A6 (the Checkpoint 2 corrective) is being built. [SESSION_3](docs/build-contract/v6.8.8.4/SESSION_3.md) has the items.
- Not verified on Ty's Mac beyond the Checkpoint 2 results.

## Next

1. Gate A6, then push.
2. Gate D, then Gate D3, then push.
3. Stop for Checkpoint 3. Ty's steps go at the top of GATE_D.md.
4. Gate Z, after Ty's Checkpoint 3 results.
5. No builder merges or dispatches the grid before Gate Z.

## Questions for Ty

None open yet for session 3.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/build-contract/v6.8.8.4/PLAN.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` whole.
- Testing rule for this build: before each push, typecheck and the touched tests only; sandbox CI is the full check (the plan wins over TESTING.md's pre-push line).
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
