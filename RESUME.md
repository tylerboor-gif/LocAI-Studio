# v6.8.8 - Gate 0 and Gate 0b built, owner checks pending

**NOT RELEASED · NOT QUALIFIED.** Version is still 6.8.7.5 (Ty names builds). Gate 0 (product code at `177689fe`) and Gate 0b are built on branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip, named by the builder in the session report. Linux-verified only; **nothing here is owner-Mac acceptance.** Desk Lab is another session's work on this same branch; its state is not described here.

**Gate 0b** ([GATE_0B](docs/build-contract/v6.8.8/GATE_0B.md)), Hub cosmetic only:
1. "Waiting on you" has its own line on the job card (it was drawn over the status line).
2. One "Needs you" pill per job, with all its reasons.
3. A job accepted or stopped before a restart is no longer put back on TAI's board, so TAI does not announce it again. Note for Ty: within one session an accepted job still shows once on Today as "Done · Accepted by you" (Gate 8's design). Removing it at acceptance is your decision.
4. Measurement only: the probe rows for `hub-tai-start`, `hub-tai-answer` and `hub-chess-build` now carry which scripts ran in the longest freezes (file and function names, no content).
5. `goPressed` now stays true after a Stop.
- Carried, not touched: pressing Stop while TAI's plan is being made can throw an uncaught "Stopped by the owner." from the lease guard (`src/utils/hubOwnership.ts:37`). Hub engine code; worth a look in the later Hub build.
- Boot check and pre-push quick lane for Gate 0b: PRE-PUSH PASS (boot check 62 views, 113 test files; 265 left to sandbox-ci).


**NOT RELEASED · NOT QUALIFIED.** Version is still 6.8.7.5 (Ty names builds). v6.8.8 Gate 0 is built on branch `claude/zealous-lamport-joay5y` (product code at `177689fe`; the candidate is the branch tip named in the session report). Linux-verified only; **nothing here is owner-Mac acceptance.**

Read: [GATE_0B](docs/build-contract/v6.8.8/GATE_0B.md), [GATE_0](docs/build-contract/v6.8.8/GATE_0.md) (each of the 18 items: cause, fix, files, test; what was not done; test results; the owner check) ·
[build plan](docs/build-contract/v6.8.8/LocAI_v6_8_8_BUILD_PLAN_LOCKED_2026-11-19.md) ·
the previous build: [CLOSEOUT](docs/build-contract/v6.8.7.5/CLOSEOUT.md), [GRID_RESULT](docs/build-contract/v6.8.7.5/GRID_RESULT.md) (v6.8.7.5 status lives there, not here).

## Next steps

1. Ty runs the owner checks at the end of GATE_0 (about 8 minutes, a few cents) and GATE_0B (item 4 waits for a Hub job while he uses TAI).
2. Then Block D (Desk Lab) D0, when Ty briefs it.
3. Gemini 404-counted-as-deleted and the later Hub build's items stay carried (see GATE_0, "Not done, and why").

## Answered by Ty (2026-11-19)

- Item 14, quick lane: **A**, built: `npm run test:quick -- --pre-push` before a push; sandbox-ci runs the rest with `--no-budget` on the push (docs/TESTING.md).
- Item 16: Alibaba in the scheduled model check, **no**. Luna's check-up speeds, **held**.

## Questions for Ty

- **The line TAI can say after you answer a Lead's brief question** ("Waiting on you: the job needs setting up"): fix it in Block U?
- **`v6821-contained-profile`:** its failure line is on the run page's step summary, https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/44570297618, if you want it recorded.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then GATE_0. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` (the quick lane and preflight need history).
- Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Before pushing, run `node scripts/boot-check.mjs` (loads the whole app in a browser).
