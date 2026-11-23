# v6.8.8 "TIA" - closed, waiting for Ty's final check

**NOT RELEASED · NOT QUALIFIED.** Branch `claude/zealous-lamport-joay5y`; the candidate is the branch tip named in the session report. Nothing here is accepted on Ty's Mac.

## Status

- v6.8.8 "TIA" is built and its close is written: [CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md). It holds the gate table, Ty's answers, what is carried to v6.8.8.1, the fixes made after his closing check (F1 to F16) and his final check.
- Fixes after the closing check are in [GATE_A2](docs/build-contract/v6.8.8/GATE_A2.md#after-the-closing-check). They are Linux-checked, with Swift compiled on the sandbox Mac CI. Not proven on Ty's Mac.
- The next build's plan is not written yet.

## Next for Ty

1. The final check: [CLOSEOUT, Ty's final check](docs/build-contract/v6.8.8/CLOSEOUT.md#tys-final-check) (about 25 minutes, no spend).
2. Then the pull request from `claude/zealous-lamport-joay5y` to `main`. Ty merges. Nothing is merged by a builder. The milestone grid runs only if Ty dispatches it.

## Links

[CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md) · [GATE_A2](docs/build-contract/v6.8.8/GATE_A2.md) · [GATE_A](docs/build-contract/v6.8.8/GATE_A.md) · [build plan](docs/build-contract/v6.8.8/LocAI_v6_8_8_BUILD_PLAN_LOCKED_2026-11-19.md) · [amendment 1](docs/build-contract/v6.8.8/LocAI_v6_8_8_PLAN_AMENDMENT_1_LOCKED_2026-11-20.md). Every other gate report, and the build folders v6.8.6 to v6.8.7.5, are on the archive branch `archive/build-contracts-to-v6.8.8`, same paths: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/ (for example the previous close, [v6.8.7.5 CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/v6.8.7.5/CLOSEOUT.md)).

## Questions for Ty

Only what is still open after Ty's answers: see [CLOSEOUT, "Ty's answers to the builders' questions"](docs/build-contract/v6.8.8/CLOSEOUT.md#tys-answers-to-the-builders-questions). Each line marked "not answered" there stays as built until he says otherwise. The proposal about the note's guidance wording (F15) is in GATE_A2.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then [CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md) and [GATE_A2](docs/build-contract/v6.8.8/GATE_A2.md). Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` (the quick lane and preflight need history). Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid. Before pushing, run `node scripts/boot-check.mjs` (loads the whole app in a browser).
