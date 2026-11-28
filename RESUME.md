# v6.8.8.3 corrective: G1 to G5 and F built; CI on the closing push, then Z

**NOT RELEASED.** Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6`. Candidate: the branch tip, named in the builder's report (`git rev-parse HEAD`). Plan: [PLAN](docs/build-contract/v6.8.8.3/PLAN.md). The corrective: [CORRECTIVE](docs/build-contract/v6.8.8.3/CORRECTIVE.md), then [RESUME_AFTER_G2](docs/build-contract/v6.8.8.3/RESUME_AFTER_G2.md), which wins over CORRECTIVE where they differ (CORRECTIVE wins over PLAN). G1 and G2: [GATE_G](docs/build-contract/v6.8.8.3/GATE_G.md).

**State:**
- Gates 0 and A to E were built earlier. Corrective G1, G2 and G2b are built and pushed; sandbox CI on `b34c2d7c` was green (run 46171912908).
- G3 (voice turn-ending, memory, noticer), G4 (routing variant d, facts call), G5 (CI plans from the last green run, deleted files run their importers, slowest files) and F (practice in sleep, stored playbooks) are built. Tip `e004bdee` when this was written; the quick lane passed on it (136 files, 6 NOT RUN needing macOS, 7m20s).
- Ty's receipts on `b34c2d7c` (PR #101): `practice-0` RUNS_UNATTENDED (3 of 3, 20 steps, 2.1 s, 0 site posts) and `route-1` (variant d: 47 of 61, about 1,255 ms). He is not asked to re-run either.
- New for Ty: the probe `practice-1`, then the G2b look list and a voice try for G3. Steps are in [GATE_G](docs/build-contract/v6.8.8.3/GATE_G.md).

## Next

1. CI on the closing push: read its verdict before Ty pulls.
2. **Z:** close (version, notes, CLOSEOUT, archive, PR).

## Questions for Ty

1. G4 asks `request` on every turn, through the side call, not only on lookup turns as RESUME_AFTER_G2 worded it. Hold, "what's waiting", save, "think harder" and "ask Qwen" all need it on any turn. **Default: every turn.** If you want it only on lookups, those five stop working.

## Not verified by Ty

Everything. He looked at G2 on his Mac and gave notes; he has not accepted any gate. G3, G4, G5 and F are Linux-checked only. Nothing here is claimed on his Mac. The milestone grid has not run.

## Known failing

Only the Hub tests in `KNOWN_FAILING` (`v6875-gate8`, `v6821-contained-profile`), for a later Hub build. The earlier failures (the two migration tests, tail-words, talk-1) were fixed in G1. `scripts/boot-check.mjs` has no test reaching it, so the lane reads UNCOVERED and reports ESCALATED (CI: not run, not failed).

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then in `docs/build-contract/v6.8.8.3/`: `BUILD_STATE.md`, `CORRECTIVE.md`, `RESUME_AFTER_G2.md` and `GATE_G.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- **Probe commands for Ty are always this form, never a typed SHA:** `npm run probe -- --stage <stage> --sha $(git rev-parse HEAD)`. (A typed SHA made his last two receipts INVALID.)
- Testing rule: fix first; between fixes run only touched tests. One push per gate or batch (house rule 17); before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check.
- Sonnet and Opus split (house rule 18): Sonnet subagents run tests, write test files and paperwork and read CI; the builder writes code and reads back failures.
- v6.8.8.2's reports: `docs/build-contract/v6.8.8.2/`; older ones: the archive branch `archive/build-contracts-to-v6.8.8.2`, same path.
