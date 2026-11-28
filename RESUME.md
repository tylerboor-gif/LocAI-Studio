# v6.8.8.3 Gates 0 and A - built, waiting for Ty's Mac checks

**NOT RELEASED.** Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6`. Candidate: the branch tip, named in the builder's report. Gate 0: [GATE_0](docs/build-contract/v6.8.8.3/GATE_0.md). Gate A: [GATE_A](docs/build-contract/v6.8.8.3/GATE_A.md) (Ty's steps are at the top of each). Plan: [PLAN](docs/build-contract/v6.8.8.3/PLAN.md).

## Next

1. Ty: the steps at the top of GATE_0.md and GATE_A.md.
2. Builder: **Gate B** (TIA's own tab), per PLAN.md. Push at the end of the gate.

## Questions for Ty

In GATE_0.md and GATE_A.md, "Found, not changed"; defaults are taken until he answers.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `GATE_A.md` in `docs/build-contract/v6.8.8.3/`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule: fix first; between fixes run only touched tests. One push per gate or batch (house rule 17); before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check.
- Sonnet and Opus split (house rule 18): Sonnet subagents run tests, write test files and paperwork and read CI; the builder writes code and reads back failures.
- v6.8.8.2's reports: `docs/build-contract/v6.8.8.2/`; older ones: the archive branch `archive/build-contracts-to-v6.8.8.2`, same path.
