# v6.8.8 - Gate 0 built, owner check pending

**NOT RELEASED · NOT QUALIFIED.** Version is still 6.8.7.5 (Ty names builds). v6.8.8 Gate 0 is built on branch `claude/zealous-lamport-joay5y` (product code at `177689fe`; the candidate is the branch tip named in the session report). Linux-verified only; **nothing here is owner-Mac acceptance.**

Read: [GATE_0](docs/build-contract/v6.8.8/GATE_0.md) (each of the 18 items: cause, fix, files, test; what was not done; test results; the owner check) ·
[build plan](docs/build-contract/v6.8.8/LocAI_v6_8_8_BUILD_PLAN_LOCKED_2026-11-19.md) ·
the previous build: [CLOSEOUT](docs/build-contract/v6.8.7.5/CLOSEOUT.md), [GRID_RESULT](docs/build-contract/v6.8.7.5/GRID_RESULT.md) (v6.8.7.5 status lives there, not here).

## Next steps

1. Ty runs the owner check at the end of GATE_0 (about 8 minutes, a few cents).
2. Then Block D (Desk Lab) D0, when Ty briefs it.
3. Gemini 404-counted-as-deleted and the later Hub build's items stay carried (see GATE_0, "Not done, and why").

## Questions for Ty

- **Item 14, quick lane:** A (fixed pre-push verdict, the rest on push; recommended) or B (complete verdict, about 25 minutes longer per gate)? Both are written out in GATE_0.
- **Item 16, Alibaba:** add it to the scheduled model check? (Small change plus a test.) Luna stays out unless you want a different measure.
- **The line TAI can say after you answer a Lead's brief question** ("Waiting on you: the job needs setting up"): fix it in Block U?
- **`v6821-contained-profile`:** its failure line is on the run page's step summary, https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/44570297618, if you want it recorded.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then GATE_0. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin` (the quick lane and preflight need history).
- Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Before pushing, run `node scripts/boot-check.mjs` (loads the whole app in a browser).
