# v6.8.8.3 "Home" closed, waiting for Ty's verification (NOT RELEASED · candidate)

**NOT RELEASED.** Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6`. Candidate: the branch tip, named by its SHA in the pull request (house rule 14; nothing is pushed after it is named). Close report: [CLOSEOUT](docs/build-contract/v6.8.8.3/CLOSEOUT.md), with Ty's verification list at the top. Authority order: [RESUME_AFTER_G2](docs/build-contract/v6.8.8.3/RESUME_AFTER_G2.md), then [CORRECTIVE](docs/build-contract/v6.8.8.3/CORRECTIVE.md), then [PLAN](docs/build-contract/v6.8.8.3/PLAN.md). Gates: [F](docs/build-contract/v6.8.8.3/GATE_F.md) and [G](docs/build-contract/v6.8.8.3/GATE_G.md).

**State:**
- Every gate is built on Linux with tests: 0, A to E, the corrective G1 to G5, and F (practice in sleep). Version 6.8.8.3.
- Sandbox CI on `b787fdb5` was green (run 46187809294: 8 pass, 1 not run, NEEDS_FULL_XCODE; the quick lane passed 220 of 220 on the last green run).
- Gate 0 and A to E reports, and v6.8.8.2's folder, are on the archive branch `archive/build-contracts-to-v6.8.8.3` (house rule 16).
- Ty's earlier receipts: `practice-0` RUNS_UNATTENDED (3 of 3, 20 steps, 2.1 s, 0 site posts) and `route-1` (variant d, 47 of 61, about 1,255 ms). He is not asked to re-run either.

## Next

1. Ty runs his list (CLOSEOUT, top): probes `memory-1`, `sleep-1`, `pcc-1`, `practice-0`, `practice-1`, then the Companion, Activity, Abilities, Memory, voice and the full check-up.
2. Ty merges the one PR. No builder merges, and none dispatches the milestone grid.
3. The next build is v6.8.8.4; CLOSEOUT's "Carried" list is its starting point.

## Questions for Ty

1. G4 asks `request` on every turn, through the side facts call, not only on lookup turns. Hold, "what's waiting", save, "think harder" and "ask Qwen" all need it on any turn. **Default: every turn.** If you want it only on lookups, those five stop working.

## Not verified by Ty

Everything except the two receipts above. He looked at G2 on his Mac and said "Much better"; he has not accepted any gate. Nothing here is claimed on his Mac. The milestone grid has not run.

## Known failing

Only the Hub tests in `KNOWN_FAILING` (`v6875-gate8`, `v6821-contained-profile`), for a later Hub build. `scripts/boot-check.mjs` has no test reaching it, so the lane reads UNCOVERED and ESCALATED (CI: not run, not failed).

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then in `docs/build-contract/v6.8.8.3/`: `CLOSEOUT.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- **Probe commands for Ty are always this form, never a typed SHA:** `npm run probe -- --stage <stage> --sha $(git rev-parse HEAD)`.
- Testing rule: fix first; between fixes run only touched tests. One push per gate or batch (house rule 17); before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check.
- Sonnet and Opus split (house rule 18): Sonnet subagents run tests, write test files and paperwork and read CI; the builder writes code and reads back failures.
- Older reports: v6.8.8.2's folder and .3's superseded gate reports, `archive/build-contracts-to-v6.8.8.3`; earlier ones on `archive/build-contracts-to-v6.8.8.2` and before; same paths.
