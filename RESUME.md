# v6.8.8 - Block D, D0 built, Checkpoint D0 pending

**NOT RELEASED · NOT QUALIFIED.** Version is still 6.8.7.5 (Ty names builds). v6.8.8 Block D step D0 is built on branch `claude/zealous-lamport-joay5y` (the candidate is the branch tip named in the session report). Linux-verified only; Swift not compiled here; **nothing here is owner-Mac acceptance.** Gate 0's owner check is still pending too.

Read: [GATE_D0](docs/build-contract/v6.8.8/GATE_D0.md) (what decides "no-foreground" and "too-big", the measuring switch, the probe stage, test results, Checkpoint D0) ·
[GATE_0](docs/build-contract/v6.8.8/GATE_0.md) ·
[build plan](docs/build-contract/v6.8.8/LocAI_v6_8_8_BUILD_PLAN_LOCKED_2026-11-19.md) ·
the previous build: [CLOSEOUT](docs/build-contract/v6.8.7.5/CLOSEOUT.md), [GRID_RESULT](docs/build-contract/v6.8.7.5/GRID_RESULT.md) (v6.8.7.5 status lives there, not here).

## Next steps

1. Ty runs Checkpoint D0: `npm run probe -- --stage desk-3-capture-measure --sha <tip>` (about 10 minutes, no spend; pull in GitHub Desktop and restart LocAI first).
2. The planner reads the receipt and names the cause. D1 is not started.
3. Gate 0's owner check (end of GATE_0, about 8 minutes, a few cents) is still pending.

## Answered by Ty (2026-11-19)

- Item 14, quick lane: **A**, built: `npm run test:quick -- --pre-push` before a push; sandbox-ci runs the rest with `--no-budget` on the push (docs/TESTING.md).
- Item 16: Alibaba in the scheduled model check, **no**. Luna's check-up speeds, **held**.

## Questions for Ty

- **The line TAI can say after you answer a Lead's brief question** ("Waiting on you: the job needs setting up"): fix it in Block U?
- **`v6821-contained-profile`:** its failure line is on the run page's step summary, https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/44570297618, if you want it recorded.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then GATE_D0. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` (the quick lane and preflight need history).
- Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Before pushing, run `node scripts/boot-check.mjs` (loads the whole app in a browser).
