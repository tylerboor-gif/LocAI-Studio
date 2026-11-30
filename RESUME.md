# v6.8.8.4 "Turn" session 1 done, sandbox CI green on 6e245872, stopped for Checkpoint 1 (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). State: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md).

**Status:**
- Gate 0 done. Gate A done (A1 pushed alone at `a0f19c28`; A2 to A4 after). Gate B built. All on Linux with tests. [GATE_0](docs/build-contract/v6.8.8.4/GATE_0.md), [GATE_A](docs/build-contract/v6.8.8.4/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.4/GATE_B.md).
- Stopped for Checkpoint 1. Ty's steps are at the top of GATE_A.md.
- Sandbox CI run 46325283682 on bb86c843 failed (9 quick-lane files and `tai-ambient.ts`); fixed in 6e245872 (production fixes to the one rule's window and the Insights label, tests rewritten under rule 19). Run 46333369971 on 6e245872: green. 7 pass, 0 fail, 2 not run; quick lane 322 of 322 passed, 2 escalations (E1); `evals-package-build` NEEDS_FULL_XCODE. Details in GATE_A.md.
- Not verified on Ty's Mac.

## Next

1. Ty runs Checkpoint 1 and sends the results to the planner.
2. Session 2 fixes what Checkpoint 1 names, then builds Gate C (the plan's resume message), then stops for Checkpoint 2.
3. No builder merges; none dispatches the grid.

## Questions for Ty

1. The turn trial uses a switch on the command line (`npm run turn:trial -- on`), not a toggle in the app. It is a measurement on your Mac only and is off by default. If you want a toggle, I can add one in .5. (Gate A)
2. A turn answered by the helper guard does not act on "what's waiting" or "save". If LocAI Voice ever stops answering, those two need a second ask. (Gate A)
3. Should `CONTINUATION_MS` (1.5 s) change? A short answer within 1.5 s of her reply first sounding joins the turn before it. (Gate A)
4. Please export the 11-29 check-up run's memory skill rows (Check-up > Skills > Export this run) and send them to the planner. They hold the `actual` strings for n1, n2, r4 and r5. No fix was made blind. (Gate B)
5. Registration of Gate B's three new test files was done by the builder with your approval (11-29), after the permission classifier blocked a subagent's edit. (Gate B)

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/build-contract/v6.8.8.4/PLAN.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` whole.
- Testing rule for this build: before each push, typecheck and the touched tests only; sandbox CI is the full check (the plan wins over TESTING.md's pre-push line).
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
