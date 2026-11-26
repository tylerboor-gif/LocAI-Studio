# v6.8.8.2 "Sleep" - closed, waiting for Ty's verification

**NOT RELEASED.** Candidate: the branch tip, named in the pull request, on `claude/gifted-mayer-yywhg7`. PR: the one pull request from this branch to `main`. Close: [CLOSEOUT](docs/build-contract/v6.8.8.2/CLOSEOUT.md) (Ty's verification list is at the top).

## Next

1. Ty: the verification list at the top of CLOSEOUT (about 40 min today, about 5 min next morning).
2. Then v6.8.8.3, starting from CLOSEOUT's "Carried to v6.8.8.3". Its plan, when Ty gives it, is the kickoff.

## Questions for Ty

In CLOSEOUT, "Answers to questions"; defaults are taken until he answers.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `PLAN.md`, `GATE_F.md` and `GATE_S.md` in `docs/build-contract/v6.8.8.2/`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule: fix first; between fixes run only touched tests. One push per gate or batch (house rule 17); before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check.
- Sonnet and Opus split (house rule 18): Sonnet subagents run tests, write test files and paperwork and read CI; the builder writes code and reads back failures.
- Older gate reports: the archive branch `archive/build-contracts-to-v6.8.8.2`, same path.
