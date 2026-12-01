# v6.8.8.4 "Turn" session 4: Gates E, F1, G (part) and H built; Checkpoint 3 waits for Ty's build-1 decision (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Session 4 kickoff, which wins where they differ: [SESSION_4](docs/build-contract/v6.8.8.4/SESSION_4.md). State: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md).

**Status:**
- Gate E ([GATE_E](docs/build-contract/v6.8.8.4/GATE_E.md)): the three blocks fixed (CI lane sends no pack and Approve can be pressed; the completeness suite no longer needs Neon unwired; the closing probe accepts a no-ticket job).
- Gate F ([GATE_F](docs/build-contract/v6.8.8.4/GATE_F.md)): F1 built, the whole no-ticket path rehearsed with stand-ins. F2 (build-1) NOT built: it needs a design decision from Ty. Checkpoint 3 is not ready.
- Gates G and H ([GATE_GH](docs/build-contract/v6.8.8.4/GATE_GH.md)): G3, G4, G6 and H1 to H3 (part) built. G1, G2, G5 and the quick lane's parallel run carried.
- Sandbox CI on this session's tip: pending. Nothing here is verified on Ty's Mac.
- Ty's 12-01 results on `5f09d2ca`: turn-1 6 of 6, `echoTurnsAnswered` 0, `echoTurnsRouted` 0, 1 interruption stopped in 2 ms, median first sound 2,087 ms, one split. His answers to SESSION_3's questions: 1 yes after two clean turn-1 runs (this was the first), 2 yes, 3 keep in .4, 4 yes, 5 yes.

## The build-1 design (short; whole text in GATE_F)

The product has no path that makes a change without a model. Default: a real feature, "Use my own change". Ty attaches a patch in the one box; Start makes a $0 job with one owner-written task and no planning call; the patch goes through the writer's write path and rules; from there the sheet, grant, push, CI wait and draft are the existing ones. No model reads Ty's own diff unless he seats a reviewer. build-1 is then a probe that starts it with a fixed one-line patch. Alternative: a smaller rehearsal below the page, which does not prove the sheet or the Hub's job engine.

## Next

1. Ty decides build-1's design (question 1).
2. Session 5 builds it, with G1, G2 and G5.
3. Then Checkpoint 3 from [GATE_F](docs/build-contract/v6.8.8.4/GATE_F.md): build-1 first, then the Neon job.
4. Then Gate Z. No builder merges or dispatches the grid before Gate Z.

## Questions for Ty

1. build-1: build "Use my own change" (a real feature), or the smaller below-the-page rehearsal? Default: build "Use my own change".
2. Build G1 (reopen recovery), G2 (per-check CI results) and G5 (one summary) in session 5, before the Neon job? Default: yes.
3. SESSION_3's question 1 (retire the older echo rules) waits for a second clean turn-1, as Ty said. Default: wait.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/build-contract/v6.8.8.4/SESSION_4.md`, `GATE_F.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, and the quick lane's own computed list for the diff (`scripts/quick-lane.mjs --base <last green>`), not a hand-picked set. Sandbox CI is the full check. Never run the full selection in the container.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
