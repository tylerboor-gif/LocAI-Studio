# v6.8.8.1 "Scan" - building, Gate A in progress

**NOT RELEASED · NOT QUALIFIED.** Branch `claude/magical-cerf-war41e`, from `main` at `8fd27e4`; the candidate is the branch tip. Nothing here is accepted on Ty's Mac.

## Status

- The plan is committed: [PLAN](docs/build-contract/v6.8.8.1/PLAN.md). Gate A (the SHARP runner "LocAI Shape" and its probe `desk-scan-1`) is in progress. Nothing is pushed for it yet.
- Gates B, C, D, the owner check and the close are not started.
- v6.8.8 "TIA" is merged to `main` (`8fd27e4`). Ty's final-check results are not written in its CLOSEOUT; none are claimed.

## Next

1. Push Gate A alone.
2. Ty runs Gate A's probe; the command is named in GATE_A.md when Gate A is pushed. Meanwhile Gate B is built.
3. Ty's probe result decides Gate C's inputs. If both desk renders are clearly unusable (Ty's call), the builder stops after Gate B and waits for Ty.

## Questions for Ty

None yet beyond the plan's three defaults, which stand unless Ty vetoes them: the release name "Scan", the hand turns on the 3D copy, and the B4 note wording.

## Links

[PLAN](docs/build-contract/v6.8.8.1/PLAN.md) · [v6.8.8 CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md) · archive branch `archive/build-contracts-to-v6.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` (the quick lane and preflight need history). Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule (Ty, 11-23): fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane. Build and boot-check only if UI or start-up changed. Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push. A cancelled CI run is not a reason to run everything locally.
