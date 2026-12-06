# v6.8.8.6 "Errand": session 4 built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 53 to 60 minutes before step 8, all estimates, none measured on your Mac; $0; up to about 56 private-cloud calls)

1. **Pull and restart (about 4 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. **No `npm install`**: `package.json` gained one script line (`sleep:heavy`) and no dependency; `package-lock.json` is unchanged. Quit LocAI and start it again with `npm run dev`. LocAI Voice rebuilds on start (`BargeIn.swift` changed).
2. **The heavy pass, then night-1 (about 6 to 13 min; $0; up to about 6 private-cloud calls, the first command only).** Do not talk to her while it runs; a conversation stops it. The command prints its true time and calls.
   ```bash
   npm run sleep:heavy
   npm run probe -- --stage night-1 --sha $(git rev-parse HEAD)
   ```
   `sleep:heavy` is about 5 to 12 min (unmeasured). night-1 is about 1 min, no model call.
3. **turn-1 (about 6 min; $0; about 6 private-cloud calls).** Smart Turn now has 250 ms to score:
   ```bash
   npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
   ```
4. **route-1 (about 13 min; $0; 0 private-cloud calls, on device only).** The decision's wording changed. It must stay at or above 47 of 61; it also prints `request: N/3`:
   ```bash
   npm run probe -- --stage route-1 --sha $(git rev-parse HEAD)
   ```
5. **A full check-up (about 15 min; $0; about 41 private-cloud calls).** Check-up › Workbench. The first since session 3 changed her fixed instructions. Read memory skills n1, n2, r4, r5 and n7: the noticer's instructions were rewritten (GATE_D) and only this run can verify them.
6. **practice-1 (about 5 min; $0; 0 private-cloud calls).** Session 5's baseline:
   ```bash
   npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)
   ```
7. **One spoken conversation (about 4 min; $0; about 3 private-cloud calls).** Ask her something she offers more on, then say "keep going": she goes on, with no hold. Then ask the bread and flours question.
8. **What to look at (not timed).** Check-up › Health › Sleep: the last 24 hours, and each kept change with its proof line and Undo. And Today's proposals: one per issue.

## Questions for Ty

Each gate report lists its own, with the default the build took: [GATE_S](docs/build-contract/v6.8.8.6/GATE_S.md) (1, 2, 3, 5, 9), [GATE_D](docs/build-contract/v6.8.8.6/GATE_D.md) (4, 6, 7, 10), [GATE_E](docs/build-contract/v6.8.8.6/GATE_E.md) (8, 11), [GATE_M](docs/build-contract/v6.8.8.6/GATE_M.md) (12). Earlier sessions: [GATE_T](docs/build-contract/v6.8.8.6/GATE_T.md), [GATE_N](docs/build-contract/v6.8.8.6/GATE_N.md), [GATE_C](docs/build-contract/v6.8.8.6/GATE_C.md), [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md), [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md), [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939`. Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); session 4's kickoff: [SESSION_4](docs/build-contract/v6.8.8.6/SESSION_4.md).
- Session 4 built Gate S (five carries from session 3), Gate D (her learning rests on true evidence), Gate E (the heavier overnight step) and Gate M (the night report). D, E and M went up in one push because they share `sleep.mjs`. Gate by gate, and the CI Mac's run: [BUILD_STATE](BUILD_STATE.md).
- The errand is sessions 5 and 6.

## Carried

- From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.
- From session 2B: `memory/handoverNote.ts` `IN_PROGRESS_CATEGORIES` treats every commitment as in progress (GATE_2B, item 5); `changePitch` assumes a lesson has `fields` (GATE_2B, item 1).
- Not built in session 4: habits and failed practice steps in the heavy step (friction only); nothing fills the `reference` evidence source; she does not ask aloud when a correction could mean two memories (it is logged as "Not sure which").
- Not verifiable on Linux: the Smart Turn hold and the hold line, route-1's `request: N/3`, the noticer rewrite (n1, n2, r4, r5, n7), and a real heavy pass.

## Continue here

- Session 5 is a new session with its own kickoff. Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
