# v6.8.8.3 corrective: G1 and G2 built; G2b (Ty's seven notes) next

**NOT RELEASED.** Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6`. Candidate: the branch tip, named in the builder's report (`git rev-parse HEAD`). Plan: [PLAN](docs/build-contract/v6.8.8.3/PLAN.md). The corrective: [CORRECTIVE](docs/build-contract/v6.8.8.3/CORRECTIVE.md), then [RESUME_AFTER_G2](docs/build-contract/v6.8.8.3/RESUME_AFTER_G2.md), which wins over CORRECTIVE where they differ (CORRECTIVE wins over PLAN). G1 and G2: [GATE_G](docs/build-contract/v6.8.8.3/GATE_G.md).

**State:**
- Gates 0 and A to E were built earlier. Gate F was probe-first only.
- Corrective G1 (unblock) and G2 (TIA's content areas to the locked reference) are built and pushed. Sandbox CI on `b34c2d7c` is green (run 46171912908).
- Ty's receipts on `b34c2d7c` (PR #101) came back INVALID only because the builder's report gave him a wrong full SHA. The planner says use them:
  - `practice-0`: RUNS_UNATTENDED. 3 of 3 runs completed, 20 steps, 2.1 s, focus never stolen, commit step never pressed, 0 site posts. So the rest of Gate F gets built.
  - `route-1`: same numbers as his run on `b6b23d59`. Variant d is best (47 of 61 right, 10 unknown, about 1,255 ms). G4 takes variant d. Ty is not asked to re-run it.
- Ty looked at G2 visually (11-28 13:22): "Much better". He gave seven notes (batch G2b). Nothing is accepted yet.
- G3, G4, G5, the rest of F and Z are not started.

## Next

1. **G2b:** Ty's seven notes (rail width, brain cards back to the old look, Qwen pills only with Qwen, the rail's order and no carets, Conversations wider with one-row buttons, "Working on" honest, Abilities cards). See RESUME_AFTER_G2, section G2b.
2. **G3:** voice turn-ending and memory quality.
3. **G4:** routing, variant d, then the `unknown` to rules-intent fallback.
4. **G5:** CI faster; dead tests retire.
5. **F:** the rest of practice.
6. **Z:** close (version, notes, CLOSEOUT, archive, PR).

## Questions for Ty

None open. The earlier three (noticer rule, Hub job limits editor, screenshots) were answered in CORRECTIVE: accepted; the editor stays on TIA's page; screenshots go on the PR, not in git.

## Not verified by Ty

Everything. He looked at G2 on his Mac and gave notes; he has not accepted any gate. Nothing here is claimed on his Mac. The milestone grid has not run.

## Known failing

Only the Hub tests in `KNOWN_FAILING` (`v6875-gate8`, `v6821-contained-profile`), for a later Hub build. The earlier failures (the two migration tests, tail-words, talk-1) were fixed in G1.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then in `docs/build-contract/v6.8.8.3/`: `BUILD_STATE.md`, `CORRECTIVE.md`, `RESUME_AFTER_G2.md` and `GATE_G.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- **Probe commands for Ty are always this form, never a typed SHA:** `npm run probe -- --stage <stage> --sha $(git rev-parse HEAD)`. (A typed SHA made his last two receipts INVALID.)
- Testing rule: fix first; between fixes run only touched tests. One push per gate or batch (house rule 17); before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check.
- Sonnet and Opus split (house rule 18): Sonnet subagents run tests, write test files and paperwork and read CI; the builder writes code and reads back failures.
- v6.8.8.2's reports: `docs/build-contract/v6.8.8.2/`; older ones: the archive branch `archive/build-contracts-to-v6.8.8.2`, same path.
