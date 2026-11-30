# v6.8.8.4 "Turn" session 2 done: Gate A5 and Gate C built, stopped for Checkpoint 2 (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Session 2 kickoff, which wins over PLAN: [SESSION_2](docs/build-contract/v6.8.8.4/SESSION_2.md). State: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md).

**Status:**
- Gate A5 built; sandbox CI run 46457589445 on `3302e43a` green ([GATE_A5](docs/build-contract/v6.8.8.4/GATE_A5.md)).
- Gate C built on Linux with tests; sandbox CI run 46470632142 on 9c1c6295 green (7 pass, 0 fail, 2 not run: NEEDS_FULL_XCODE and the quick lane's expected ESCALATED E1) ([GATE_C](docs/build-contract/v6.8.8.4/GATE_C.md)).
- Not verified on Ty's Mac or the CI VM beyond Checkpoint 1.

## Next

1. Ty runs Checkpoint 2. The steps are at the top of GATE_C.md.
2. Session 3 fixes what it names, then Gate D, then stops for Checkpoint 3.
3. No builder merges or dispatches the grid.

## Questions for Ty

1. The turn trial uses a command-line switch, not an app toggle. Add a toggle in .5? [Gate A]
2. A turn answered by the helper guard does not act on "what's waiting" or "save"; those need a second ask if LocAI Voice stops answering. [Gate A]
3. Should `CONTINUATION_MS` (1.5 s) change? [Gate A]
4. Should the reply path refuse only the `held-during-playback` unsure mark, not all four? [Gate A5]
5. Score the memory check-up's "remembers correctly" in its own run, without the cap of 5? [Gate A5]
6. Take adm-zip 0.6.1 (with a try/catch in `intake.mjs`) and katex 0.19.1 now? [Gate A5]
7. Add GET `/actions/jobs/<id>/logs` so a red CI run returns the log's tail? [Gate C]
8. Ticket jobs plan on Start (one press); the separate Plan button is gone. OK? [Gate C]
9. The checker must be on another provider; an all-one-provider crew is BLOCKED. OK, or fall back to the Lead? [Gate C]
10. The task check waits up to 40 minutes for the CI run, reading every 30 seconds. OK? [Gate C]
11. Keep the probe-list allowance (`stageAllowances`, DIRTY_TREE only), new to the kit? [Gate C]

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/build-contract/v6.8.8.4/PLAN.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` whole.
- Testing rule for this build: before each push, typecheck and the touched tests only; sandbox CI is the full check (the plan wins over TESTING.md's pre-push line).
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
