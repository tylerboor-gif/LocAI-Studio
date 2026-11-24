# v6.8.8.1 "Scan" - Gates A and B pushed; waiting for Ty's Gate A probe

**NOT RELEASED · NOT QUALIFIED.** Branch `claude/magical-cerf-war41e`, from `main` at `8fd27e4`; the candidate is the branch tip. Nothing here is accepted on Ty's Mac.

## Status

- Gate A (the SHARP runner "LocAI Shape", `node scripts/sharp-setup.mjs`, probe `desk-scan-1`) is pushed: [GATE_A](docs/build-contract/v6.8.8.1/GATE_A.md).
- Gate B (B1 to B11) is pushed: [GATE_B](docs/build-contract/v6.8.8.1/GATE_B.md). Its owner checks wait for the one owner check at the end.
- Gates C, D, the owner check and the close are not started.
- v6.8.8 "TIA" is merged to `main` (`8fd27e4`). Ty's final-check results are not written in its CLOSEOUT; none are claimed.

## Next

1. Ty runs Gate A's check (about 10 minutes, no spend): [GATE_A, Ty's check](docs/build-contract/v6.8.8.1/GATE_A.md#tys-check). In short: pull, restart LocAI, `node scripts/sharp-setup.mjs`, then `npm run probe -- --stage desk-scan-1 --sha <tip>`, and say which of the two files on the Desktop looks better and how far each tilts.
2. His answers set Gate C's four values (input (a) or (b), the decimation, `SHARP_TILT_DEG`, the `.ply` size limit). If both desk renders are clearly unusable (his call), the builder stops here and waits.
3. Then Gate C (Scan), Gate D (the 3D copy and the tickers), one owner check, the close.

## Questions for Ty

The plan's three defaults stand unless Ty vetoes them (the release name "Scan", the hand turns on the 3D copy, the B4 note wording, now built). Gate A's six questions and Gate B's four, each with its default, are in [GATE_A](docs/build-contract/v6.8.8.1/GATE_A.md#questions-for-ty) and [GATE_B](docs/build-contract/v6.8.8.1/GATE_B.md#questions-for-ty).

## Links

[PLAN](docs/build-contract/v6.8.8.1/PLAN.md) · [v6.8.8 CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md) · archive branch `archive/build-contracts-to-v6.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` (the quick lane and preflight need history). Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule (Ty, 11-23): fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane. Build and boot-check only if UI or start-up changed. Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push. A cancelled CI run is not a reason to run everything locally.
