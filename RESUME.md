# v6.8.8.4 "Turn" session 4: Gates E, F1, G (part) and H built; session 5 builds build-1, G1, G2, G5 (NOT RELEASED)

Branch `claude/tender-brahmagupta-9an06v`, from `main` at `e5e1c1b8`. Candidate: the branch tip (house rule 14). Plan: [PLAN](docs/build-contract/v6.8.8.4/PLAN.md). Session 4 kickoff, which wins where they differ: [SESSION_4](docs/build-contract/v6.8.8.4/SESSION_4.md). State: [BUILD_STATE](docs/build-contract/v6.8.8.4/BUILD_STATE.md).

**Status:**
- Gate E ([GATE_E](docs/build-contract/v6.8.8.4/GATE_E.md)): the three blocks fixed (CI lane sends no pack and Approve can be pressed; the completeness suite no longer needs Neon unwired; the closing probe accepts a no-ticket job).
- Gate F ([GATE_F](docs/build-contract/v6.8.8.4/GATE_F.md)): F1 built, the whole no-ticket path rehearsed with stand-ins. build-1 is decided (below the page) and not built. Checkpoint 3 is not ready.
- Gates G and H ([GATE_GH](docs/build-contract/v6.8.8.4/GATE_GH.md)): G3, G4, G6 and H1 to H3 (part) built. G1, G2 and G5 go to session 5. The quick lane's parallel run is carried to .5.
- Sandbox CI on this session's tip: pending (a normal push, then a subagent reads it). Nothing here is verified on Ty's Mac.
- Ty's 12-01 results on `5f09d2ca`: turn-1 6 of 6, `echoTurnsAnswered` 0, `echoTurnsRouted` 0, 1 interruption stopped in 2 ms, median first sound 2,087 ms, one split.

## Answered 12-01 (Ty's decisions)

1. build-1: do not build "Use my own change" now. It goes on the .5 list as an idea. Build the smaller build-1 below the page. The product path is rehearsed by a real one-line typo job ($0.50 limit).
2. G1, G2 and G5 are built before the Neon job (session 5).
3. Retiring the older echo rules waits for a second clean turn-1.

No open questions.

## Next

1. Session 4 stops after a normal push with sandbox CI green on what exists.
2. Session 5 builds build-1 (below the page), G1, G2, G5; then stops for Checkpoint 3.
3. Checkpoint 3 from [GATE_F](docs/build-contract/v6.8.8.4/GATE_F.md): build-1, then the typo job, then the Neon job.
4. Then Gate Z. No builder merges or dispatches the grid before Gate Z.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/build-contract/v6.8.8.4/SESSION_4.md`, `GATE_F.md` and `BUILD_STATE.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, and the quick lane's own computed list for the diff (`scripts/quick-lane.mjs --base <last green>`), not a hand-picked set. Sandbox CI is the full check. Never run the full selection in the container.
- Linux Swift trick: download a Swift 6.1 Linux toolchain into `/opt` to run the barge-in simulator (`LOCAI_SWIFTC`).
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
