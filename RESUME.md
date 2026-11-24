# v6.8.8.1 "Scan" - Gates A-D built; owner check waiting for Ty

**NOT RELEASED · NOT QUALIFIED.** Branch `claude/magical-cerf-war41e`, from `main` at `8fd27e4`; the candidate is the branch tip. Nothing here is accepted on Ty's Mac.

## Status

- Gates A to D are built and pushed. Reports: [GATE_A](docs/build-contract/v6.8.8.1/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.1/GATE_B.md), [GATE_C](docs/build-contract/v6.8.8.1/GATE_C.md), [GATE_D](docs/build-contract/v6.8.8.1/GATE_D.md).
- The owner check is written and waiting for Ty: [CLOSEOUT, Ty's owner check](docs/build-contract/v6.8.8.1/CLOSEOUT.md#tys-owner-check).

## Next

1. Ty runs the owner check on the branch tip (GitHub Desktop pull).
2. Then the close: version 6.8.8.1 "Scan", `npm run sharp:setup`, release notes with SHARP's licence line, CLOSEOUT, archive per house rule 16, one PR.

## Questions for Ty

Each has a builder's default; see the "Questions for Ty" sections of [GATE_B](docs/build-contract/v6.8.8.1/GATE_B.md#questions-for-ty) (includes the D4 question), [GATE_C](docs/build-contract/v6.8.8.1/GATE_C.md#questions-for-ty) and [GATE_D](docs/build-contract/v6.8.8.1/GATE_D.md#questions-for-ty).

## Links

[PLAN](docs/build-contract/v6.8.8.1/PLAN.md) · [v6.8.8 CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md) · archive branch `archive/build-contracts-to-v6.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule (Ty, 11-23): fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane. Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push.
