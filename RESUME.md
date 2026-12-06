# v6.8.8.6 "Errand": session 4B built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 30 minutes, estimates, none measured on your Mac; $0; about 3 private-cloud calls)

1. **Pull and restart (about 3 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. **No `npm install`**: `package.json` and `package-lock.json` are unchanged since the session began. Nothing native changed in 4B, so nothing rebuilds beyond the page. Quit LocAI and start it again with `npm run dev`.
2. **route-1 (about 17 min; $0; 0 private-cloud calls, on device only).** It measures four request wordings on 20 cases (about 770 decisions). Read its last lines: the winner and the one-line change.
   ```bash
   npm run probe -- --stage route-1 --sha $(git rev-parse HEAD)
   ```
3. **Only if the winner is not `w14e` (about 2 min; $0; 0 private-cloud calls).** Run the one command for the winner it names, then quit LocAI and start it again. If it names `s4`:
   ```bash
   sed -i '' "s/LIVE_REQUEST_WORDING: RequestWording = 'w14e'/LIVE_REQUEST_WORDING: RequestWording = 's4'/" src/utils/tai/router/intents.ts
   ```
   If it names `n1`:
   ```bash
   sed -i '' "s/LIVE_REQUEST_WORDING: RequestWording = 'w14e'/LIVE_REQUEST_WORDING: RequestWording = 'n1'/" src/utils/tai/router/intents.ts
   ```
   If it names `n2`:
   ```bash
   sed -i '' "s/LIVE_REQUEST_WORDING: RequestWording = 'w14e'/LIVE_REQUEST_WORDING: RequestWording = 'n2'/" src/utils/tai/router/intents.ts
   ```
   Then:
   ```bash
   npm run dev
   ```
   The next build carries the winner. If GitHub Desktop asks about this local change at the next pull, discard it.
4. **One spoken conversation (about 5 min; $0; about 3 private-cloud calls).** Ask her for a short story. When she offers more, say "keep going". Ask "I want to bake bread this weekend. So which flour should I buy?". Then correct her on something she remembers (if she asks which one you mean, answer).

## Questions for Ty

Each gate report lists its own, with the default the build took: [GATE_4B](docs/build-contract/v6.8.8.6/GATE_4B.md) (1 to 7), [GATE_S](docs/build-contract/v6.8.8.6/GATE_S.md) (1, 2, 3, 5, 9), [GATE_D](docs/build-contract/v6.8.8.6/GATE_D.md) (4, 6, 7, 10), [GATE_E](docs/build-contract/v6.8.8.6/GATE_E.md) (8, 11), [GATE_M](docs/build-contract/v6.8.8.6/GATE_M.md) (12). Earlier sessions: [GATE_T](docs/build-contract/v6.8.8.6/GATE_T.md), [GATE_N](docs/build-contract/v6.8.8.6/GATE_N.md), [GATE_C](docs/build-contract/v6.8.8.6/GATE_C.md), [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md), [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md), [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939`. Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); this session's kickoff: [SESSION_4B](docs/build-contract/v6.8.8.6/SESSION_4B.md).
- Session 4B built Gates Q (request wording, measured), L (hold line), W (misheard word reaches the lookup), C4 (she asks which memory) and the small items. Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- CI: see [BUILD_STATE](BUILD_STATE.md), Session 4B close.

## Carried

- From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.
- From session 2B: `memory/handoverNote.ts` `IN_PROGRESS_CATEGORIES` treats every commitment as in progress (GATE_2B, item 5); `changePitch` assumes a lesson has `fields` (GATE_2B, item 1).
- Not built: habits and failed practice steps in the heavy step (friction only); nothing fills the `reference` evidence source.
- Not verified on Linux: the Smart Turn hold and the hold line, route-1's winner, Apple's heard-word check and her "which one?" question, the noticer rewrite (n1, n2, r4, r5, n7), and a real heavy pass. Session 4's full check-up, night-1, turn-1 and practice-1 steps were not asked of Ty in 4B.

## Continue here

- Session 5 is a new session with its own kickoff; the errand is sessions 5 and 6. Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
