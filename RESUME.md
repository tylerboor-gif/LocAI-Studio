# v6.8.8.2 "Sleep" - in progress

**NOT RELEASED.** Branch `claude/gifted-mayer-yywhg7`, from `main` at `90b04da1`. Plan: [PLAN](docs/build-contract/v6.8.8.2/PLAN.md).

## Status

- Gate A (measure PCC through `fm serve`) built and pushed: [GATE_A](docs/build-contract/v6.8.8.2/GATE_A.md). Ty runs `pcc-1` and "Check-up · Private cloud".
- Gate C (leftovers) in progress, built while Ty runs Gate A's probe. Then B (with Gate A's numbers), D, E, one owner check, the close.

## Next

1. Ty: Gate A's check (GATE_A.md, "Ty's check"; no `npm install` needed). Send the `pcc-1` receipt and the check-up line.
2. Builder: Gate C; then Gate B unless Gate A's stop rule holds.

## Questions for Ty

In each gate report under "Questions for Ty"; defaults are taken until he answers.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN and the gate reports. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule: fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push.
