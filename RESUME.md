# v6.8.8.1 "Scan" - closed as a candidate; PR open for Ty; next v6.8.8.2

**NOT RELEASED · candidate.** Branch `claude/magical-cerf-war41e`, from `main` at `8fd27e4`. Ty ran the owner check on 11-24 with exceptions. The milestone grid has not been run.

## Status

- v6.8.8.1 is closed as a candidate: owner check run with exceptions. One PR to main, opened at the close, is waiting for Ty to merge. Close report: [CLOSEOUT](docs/build-contract/v6.8.8.1/CLOSEOUT.md). Plan: [PLAN](docs/build-contract/v6.8.8.1/PLAN.md).
- The exceptions are carried to v6.8.8.2 with their causes: late typed decisions, the memory misses, and four smaller items (CLOSEOUT, "Carried to v6.8.8.2").

## Next

1. Ty merges the PR: GitHub Desktop, Merge, switch to `main`, Pull origin, quit LocAI, `npm install`, start it again. SHARP's model stays set up; if Scan says it is not installed, `npm run sharp:setup`.
2. Next build: v6.8.8.2, the sleep framework and overall quality. It starts from the carried list in CLOSEOUT.
3. The milestone grid only if Ty dispatches it. No builder does.

## Questions for Ty

None open. Answers and the defaults kept are in CLOSEOUT, "Answers to questions".

## Links

[CLOSEOUT](docs/build-contract/v6.8.8.1/CLOSEOUT.md) · [PLAN](docs/build-contract/v6.8.8.1/PLAN.md) · [GATE_D](docs/build-contract/v6.8.8.1/GATE_D.md)

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule (Ty, 11-23): fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane. Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push.
