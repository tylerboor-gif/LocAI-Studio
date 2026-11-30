# v6.8.8.4 "Turn" session 3: Gates A6, D and D3 built; stopped for Checkpoint 3 (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Session 3 kickoff, which wins over PLAN and SESSION_2 where they differ: [SESSION_3](docs/build-contract/v6.8.8.4/SESSION_3.md). State: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md).

**Status:**
- Gates 0, A, B, A5 and C done earlier. Sandbox CI green on `9c1c6295`.
- Session 3: Gates A6 ([GATE_A6](docs/build-contract/v6.8.8.4/GATE_A6.md)), D and D3 ([GATE_D](docs/build-contract/v6.8.8.4/GATE_D.md)) built on Linux with tests. Sandbox CI green on `1d2655e6` (run 46528411204: 7 pass, 0 fail, quick lane 430 of 430 ESCALATED E1, evals-package-build not applicable).
- Stopped for Checkpoint 3. Not verified on Ty's Mac beyond the Checkpoint 2 results.

## Next

1. Ty runs Checkpoint 3 from the top of [GATE_D](docs/build-contract/v6.8.8.4/GATE_D.md).
2. Gate Z, after his results.
3. No builder merges or dispatches the grid before Gate Z.

## Questions for Ty

1. (A6) Retire the page's older echo rules in .5? Default: yes, after Checkpoint 3's turn-1.
2. (A6) Keep `herSoundTailMs` at 100 ms? Default: yes.
3. (A6) A due reminder leads an unrelated answer by design; keep? Default: keep.
4. (D) Carbon and Hydrogen read below Wired in until their profile matches their contract (.5); OK? Default: yes.
5. (D) The Opus 5.5 and Grok 4.7 price mismatches are listed, not fixed; fix in .5? Default: yes.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/build-contract/v6.8.8.4/PLAN.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` whole.
- Testing rule for this build: before each push, typecheck (`npx tsc -b`, the build's own check; `tsc --noEmit -p .` misses errors CI catches) and the touched tests only; sandbox CI is the full check (the plan wins over TESTING.md's pre-push line).
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
