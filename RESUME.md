# v6.8.8.4 "Turn" session 2: Gate A5 then Gate C (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Session 2 kickoff, which wins over PLAN: [SESSION_2](docs/build-contract/v6.8.8.4/SESSION_2.md). State: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md).

**Status:**
- Session 1 done (Gates 0, A, B). Checkpoint 1 was run by Ty on `ca59b344` on 11-30. turn-1 failed SENTENCES_SPLIT (6 of 6 found, 1 split, 7 replies); practice-1 passed (4 of 4). Ty says the TV conversation "went waaaay better" at letting him finish.
- Session 2 in progress: Gate A5 (the Checkpoint 1 corrective) built and pushed, CI pending ([GATE_A5](docs/build-contract/v6.8.8.4/GATE_A5.md)). Gate C in progress.
- Not verified on Ty's Mac beyond Checkpoint 1.

## Next

1. Read A5's CI.
2. Gate C, as PLAN.md has it -> push.
3. Stop for Checkpoint 2. Its steps gain two: turn-1 with sentence 6 said over her, and a look at the Mini preview and a transcript export for "Qwen". They go at the top of GATE_C.md.
4. No builder merges; none dispatches the grid.

## Questions for Ty

1. The turn trial uses a switch on the command line (`npm run turn:trial -- on`), not a toggle in the app. It is a measurement on your Mac only and is off by default. If you want a toggle, I can add one in .5. (Gate A)
2. A turn answered by the helper guard does not act on "what's waiting" or "save". If LocAI Voice ever stops answering, those two need a second ask. (Gate A)
3. Should `CONTINUATION_MS` (1.5 s) change? A short answer within 1.5 s of her reply first sounding joins the turn before it. (Gate A)

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/build-contract/v6.8.8.4/PLAN.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` whole.
- Testing rule for this build: before each push, typecheck and the touched tests only; sandbox CI is the full check (the plan wins over TESTING.md's pre-push line).
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
