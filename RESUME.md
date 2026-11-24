# v6.8.8.1 "Scan" - Gates A and B done; Gates C and D in progress

**NOT RELEASED · NOT QUALIFIED.** Branch `claude/magical-cerf-war41e`, from `main` at `8fd27e4`; the candidate is the branch tip. Nothing here is accepted on Ty's Mac.

## Status

- Gate A's probe was run by Ty on 11-24 (VALID, `SCANNED_BOTH`; way (b) chosen): [GATE_A](docs/build-contract/v6.8.8.1/GATE_A.md#tys-check-1124).
- Gate B (B1 to B11) is pushed: [GATE_B](docs/build-contract/v6.8.8.1/GATE_B.md).
- The first push of the Gates C/D builder fixes the probe receipt title (it was blocked by `HOME_PATH`) and redoes B5.
- v6.8.8 "TIA" is merged to `main` (`8fd27e4`). Ty's final-check results are not written in its CLOSEOUT; none are claimed.

## Next

1. Gate C (Scan), then Gate D (the 3D copy and the tickers). Push each, read CI.
2. The owner check, then the close.

## Questions for Ty

Ty's answers to Gates A and B are in [GATE_A](docs/build-contract/v6.8.8.1/GATE_A.md#tys-answers) and [GATE_B](docs/build-contract/v6.8.8.1/GATE_B.md#tys-answers).

- **D4.** v6.8.7.4 D4 (`jobs/conversation.ts`, `promiseReplaced`) still replaces an unbacked "I'll get back to you later" promise with a true line. Default: keep D4 as built unless Ty says his 11-24 rule covers it too.

## Links

[PLAN](docs/build-contract/v6.8.8.1/PLAN.md) · [v6.8.8 CLOSEOUT](docs/build-contract/v6.8.8/CLOSEOUT.md) · archive branch `archive/build-contracts-to-v6.8.8`: https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8/docs/build-contract/

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then the PLAN. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` (the quick lane and preflight need history). Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule (Ty, 11-23): fix first; between fixes run only touched tests. One push per batch; before it run once typecheck, the touched tests and the quick lane. Build and boot-check only if UI or start-up changed. Never run the full selection in the container; the sandbox Mac CI is the full check, read after each push. A cancelled CI run is not a reason to run everything locally.
