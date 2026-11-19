# v6.8.8 - Gate 0, Gate 0b, Gate S part 1, Block D steps D0 and D1 part 1 built, owner checks pending

**NOT RELEASED · NOT QUALIFIED.** Gate S part 1 (measuring the Hub's job save, which Ty's `hub-tai` receipt shows freezing the screen for 2 to 4 s) is built and pushed; part 2 (one stored record per job) is in progress. Block D step D1 part 1 (the cut-out: the area band now follows how high the object is lifted) is built and pushed; part 2 (guided capture, turntable) is in progress. Version is still 6.8.7.5 (Ty names builds). v6.8.8 Gate 0, Gate 0b and Block D step D0 are built on branch `claude/zealous-lamport-joay5y` (each session report names its candidate, the branch tip at its push). Linux-verified only; Swift not compiled here; **nothing here is owner-Mac acceptance.** The owner checks for Gate 0, Gate 0b and D0 are pending.

**Gate 0b** ([GATE_0B](docs/build-contract/v6.8.8/GATE_0B.md)), Hub cosmetic only:
1. "Waiting on you" has its own line on the job card (it was drawn over the status line).
2. One "Needs you" pill per job, with all its reasons.
3. A job accepted or stopped before a restart is no longer put back on TAI's board, so TAI does not announce it again. Note for Ty: within one session an accepted job still shows once on Today as "Done · Accepted by you" (Gate 8's design). Removing it at acceptance is your decision.
4. Measurement only: the probe rows for `hub-tai-start`, `hub-tai-answer` and `hub-chess-build` now carry which scripts ran in the longest freezes (file and function names, no content).
5. `goPressed` now stays true after a Stop.
- Carried, not touched: pressing Stop while TAI's plan is being made can throw an uncaught "Stopped by the owner." from the lease guard (`src/utils/hubOwnership.ts:37`). Hub engine code; worth a look in the later Hub build.
- Boot check and pre-push quick lane for Gate 0b: PRE-PUSH PASS after merging D0 (boot check 62 views, 113 test files; 287 left to sandbox-ci).

Read: [GATE_S](docs/build-contract/v6.8.8/GATE_S.md) (the Hub's save: cause, measurement, probe stage) · [GATE_D1](docs/build-contract/v6.8.8/GATE_D1.md) (the cut-out fix, the no-foreground reading, the part 1 checkpoint) · [GATE_0B](docs/build-contract/v6.8.8/GATE_0B.md) · [GATE_D0](docs/build-contract/v6.8.8/GATE_D0.md) (what decides "no-foreground" and "too-big", the measuring switch, the probe stage, test results, Checkpoint D0) ·
[GATE_0](docs/build-contract/v6.8.8/GATE_0.md) ·
[build plan](docs/build-contract/v6.8.8/LocAI_v6_8_8_BUILD_PLAN_LOCKED_2026-11-19.md) ·
the previous build: [CLOSEOUT](docs/build-contract/v6.8.7.5/CLOSEOUT.md), [GRID_RESULT](docs/build-contract/v6.8.7.5/GRID_RESULT.md) (v6.8.7.5 status lives there, not here).

## Next steps

0. Ty runs the Gate S part 1 check: pull `claude/zealous-lamport-joay5y` in GitHub Desktop, restart LocAI, VM off, then `npm run probe -- --stage hub-save --sha <commit>`; when it asks, archive one old finished job (Hub › Mission Control › job list › Recent › ⌫), answer `y` (about 2 minutes, no spend).
1. Ty runs the D1 part 1 checkpoint: pull `claude/zealous-lamport-joay5y` in GitHub Desktop, restart LocAI, VM off, then `npm run probe -- --stage desk-3-capture-measure --sha <commit>` with Desk Lab › Seeing what it saw › Measure held objects on; hold up three objects, turn each, raise each toward the camera at least once (about 10 minutes, no spend).
2. The planner names the no-foreground cause from that receipt. D1 part 2 (guided capture, turntable) is being built.
3. Gate 0's owner check (end of GATE_0, about 8 minutes, a few cents) and Gate 0b's (end of GATE_0B; its item 4 waits for a Hub job while Ty uses TAI) are still pending.
4. Gemini 404-counted-as-deleted and the later Hub build's items stay carried (see GATE_0, "Not done, and why").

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
