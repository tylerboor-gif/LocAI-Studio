# v6.8.8.3 Gates 0, A to E built; Gate F probe-first only - waiting for Ty's Mac checks

**NOT RELEASED.** Branch `claude/adoring-mccarthy-efele7`, from `main` at `7ada15d6`. Candidate: the branch tip, named in the builder's report. Gate 0: [GATE_0](docs/build-contract/v6.8.8.3/GATE_0.md). Gates: [A](docs/build-contract/v6.8.8.3/GATE_A.md), [B](docs/build-contract/v6.8.8.3/GATE_B.md), [C](docs/build-contract/v6.8.8.3/GATE_C.md), [D](docs/build-contract/v6.8.8.3/GATE_D.md), [E](docs/build-contract/v6.8.8.3/GATE_E.md), [F](docs/build-contract/v6.8.8.3/GATE_F.md) (Ty's steps are at the top of each). Plan: [PLAN](docs/build-contract/v6.8.8.3/PLAN.md).

**State:** gates 0 and A to E built on Linux with tests. Gate F is probe-first only (`practice-0` passes on the Linux twin; the rest is not built). **Gate Z is not started.** Sandbox CI for the Gate A push (run 46092304571) failed on 5 files: four already failing on `main` (three are fixed in the tests; the fourth is half fixed and half a product question) and one test of the old check-up default (fixed). Details in `BUILD_STATE.md`, "Known failing".

## Next

1. Ty: `npm run probe -- --stage practice-0 --sha <tip>` (decides Gate F), and optionally `npm run probe -- --stage memory-1 --sha <tip>` (confirms or refutes the cause named for E1). Then the steps at the top of GATE_D and GATE_E.
2. Builder: build the rest of Gate F if `practice-0` passes on the Mac, or mark F "probed, not built" if it fails; then Gate Z (version, notes, CLOSEOUT, archive, PR).
3. Builder, product questions found by the tests (not fixed, see `BUILD_STATE.md`): `appleSpeechAdapter.ts:203` (`tail-words` uses `inHer`, so a range that began before her playback is judged); `scripts/probe/probes/talk-lib.mjs` (the `talk` step makes more than 64 metrics, the receipt drops five).

## Questions for Ty

1. **Screenshots:** the kickoff asks for them in the gate reports, house rule 8 keeps images out of git. Default: not committed; attached at the pull request.
2. **D5, the Hub job limits:** they have one editor (TIA's Abilities › On her own), so a read-only copy would leave none. Default: unchanged. See GATE_C.
3. **E1, the noticer rule:** is it acceptable that Apple on device now sees more of your own words after a private read (only the turn that carries a private source and your very next turn are left out; the explicit-only, grounding and invented-specifics checks are unchanged)? Default: yes. See GATE_E.
4. The others are in each gate's "Found, not changed"; defaults are taken until he answers.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `GATE_E.md` and `GATE_F.md` in `docs/build-contract/v6.8.8.3/`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- `npm ci --ignore-scripts`; `git fetch --unshallow origin`. Ty pulls in GitHub Desktop; never ask him to check out a commit. Never merge; never dispatch the grid.
- Testing rule: fix first; between fixes run only touched tests. One push per gate or batch (house rule 17); before it run once typecheck, the touched tests and the quick lane (`npm run test:quick -- --pre-push`). Never run the full selection in the container; the sandbox Mac CI is the full check.
- Sonnet and Opus split (house rule 18): Sonnet subagents run tests, write test files and paperwork and read CI; the builder writes code and reads back failures.
- v6.8.8.2's reports: `docs/build-contract/v6.8.8.2/`; older ones: the archive branch `archive/build-contracts-to-v6.8.8.2`, same path.
