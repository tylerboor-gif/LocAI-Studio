# v6.8.8.6 "Errand": session 5A built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 40 minutes, estimates, none measured on your Mac; $0; about 9 private-cloud calls)

1. **Pull and restart (about 6 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. If it asks about a local change to `src/utils/tai/router/intents.ts` (the `n1` line from the last run), discard it. **No `npm install`**: `package.json` and `package-lock.json` are unchanged. Quit LocAI and start it again; LocAI Voice (`BargeIn.swift`) and LocAI Senses (Spotlight, Vision) rebuild on start.
   ```bash
   npm run dev
   ```
2. **route-1 (about 14 min; $0; 0 private-cloud calls, on device only).** Read the last lines: the request, heard-word and act winners, each with its one-line change.
   ```bash
   npm run probe -- --stage route-1 --sha $(git rev-parse HEAD)
   ```
3. **Only if a winner is not the live one (about 2 min; $0; 0 private-cloud calls).** Run that winner's one command, then quit LocAI and start it again. If no winner is named for a part, change nothing for it. If routing d is below 47, change nothing and send the receipt.

   Request wording `n1a`:
   ```bash
   sed -i '' "s/LIVE_REQUEST_WORDING: RequestWording = 'n1'/LIVE_REQUEST_WORDING: RequestWording = 'n1a'/" src/utils/tai/router/intents.ts
   ```
   Request wording `n1b`:
   ```bash
   sed -i '' "s/LIVE_REQUEST_WORDING: RequestWording = 'n1'/LIVE_REQUEST_WORDING: RequestWording = 'n1b'/" src/utils/tai/router/intents.ts
   ```
   Heard-word wording `h1`:
   ```bash
   sed -i '' "s/LIVE_HEARD_WORDING: HeardWording = 'h0'/LIVE_HEARD_WORDING: HeardWording = 'h1'/" src/utils/tai/browser/heardWord.ts
   ```
   Heard-word wording `h2`:
   ```bash
   sed -i '' "s/LIVE_HEARD_WORDING: HeardWording = 'h0'/LIVE_HEARD_WORDING: HeardWording = 'h2'/" src/utils/tai/browser/heardWord.ts
   ```
   Act wording `a2`:
   ```bash
   sed -i '' "s/LIVE_ACT_WORDING: ActWording | null = 'a1'/LIVE_ACT_WORDING: ActWording | null = 'a2'/" src/utils/tai/router/intents.ts
   ```
   No act wording qualifies (then skip steps 6 to 8: no errand starts by voice):
   ```bash
   sed -i '' "s/LIVE_ACT_WORDING: ActWording | null = 'a1'/LIVE_ACT_WORDING: ActWording | null = null/" src/utils/tai/router/intents.ts
   ```
   Then:
   ```bash
   npm run dev
   ```
   If GitHub Desktop asks about these local changes at the next pull, discard them.
4. **turn-1 (about 6 min; $0; about 6 private-cloud calls).**
   ```bash
   npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
   ```
5. **One spoken conversation (about 5 min; $0; about 3 private-cloud calls),** in a new conversation. First ask "Who are you?". Then say "I want to bake bread this weekend. So which flour should I buy?". Ask for a short story and, as she finishes it, say a sentence of your own right away. Then correct something she remembers (if she asks which one, answer).
6. **Calendar, one step (about 1 min; $0; 0 private-cloud calls).** In Calendar, add an all-day event named "Chicago trip", location Chicago, from Friday December 11 to Monday December 14, 2026, on any calendar of yours.
7. **The errand (about 3 min; $0; 0 private-cloud calls).** Say "Find my Chicago trip." She should name the calendar event with its days and ask whether leaving Fri, Dec 11 and back Mon, Dec 14 is right. Say "Actually Saturday." She should say it is ready to act (Sat, Dec 12 to Mon, Dec 14) and that she won't book anything.
8. **Restart and look (about 3 min; $0; 0 private-cloud calls).** Quit LocAI and start it again, then open TIA › Today.
   ```bash
   npm run dev
   ```
   Under "TIA is working on" you should see the Chicago errand, "Ready to act", its three steps, and "Chicago · Sat, Dec 12, 2026 to Mon, Dec 14, 2026". Review shows Calendar as the source and the change from Friday to Saturday.

Nothing else.

## Questions for Ty

Each gate report lists its own, with the default taken: [GATE_K](docs/build-contract/v6.8.8.6/GATE_K.md) (5 to 8, 12), [GATE_F](docs/build-contract/v6.8.8.6/GATE_F.md) (1 to 4, 9 to 11). Session 4B: [GATE_4B](docs/build-contract/v6.8.8.6/GATE_4B.md) (1 to 7). Earlier: [GATE_S](docs/build-contract/v6.8.8.6/GATE_S.md), [GATE_D](docs/build-contract/v6.8.8.6/GATE_D.md), [GATE_E](docs/build-contract/v6.8.8.6/GATE_E.md), [GATE_M](docs/build-contract/v6.8.8.6/GATE_M.md), [GATE_T](docs/build-contract/v6.8.8.6/GATE_T.md), [GATE_N](docs/build-contract/v6.8.8.6/GATE_N.md), [GATE_C](docs/build-contract/v6.8.8.6/GATE_C.md), [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md), [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md), [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939`. Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); this session's kickoff: [SESSION_5A](docs/build-contract/v6.8.8.6/SESSION_5A.md).
- Session 5A built Gate K (carried corrections) and Gate F (one task she can carry: a trip errand that stops at "ready to act"). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- CI: see [BUILD_STATE](BUILD_STATE.md), Session 5A close.

## Carried

- From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.
- From session 2B: `memory/handoverNote.ts` `IN_PROGRESS_CATEGORIES` treats every commitment as in progress (GATE_2B, item 5); `changePitch` assumes a lesson has `fields` (GATE_2B, item 1).
- Not built: habits and failed practice steps in the heavy step (friction only); nothing fills the `reference` evidence source; Vision's table reading has no page that calls it (GATE_F, question 11).
- Measured by Ty's run, not yet known: K5's identity line (the spoken "Who are you?" and the check-up show the cause; the line is unchanged) and K4b's cause (route-1's heard part, the bread case's line under `h0`, and the spoken conversation).
- Not verified on Linux: LocAI Voice's keeping his words after her playback, route-1's three winners, Apple's reading of an errand request and his replies, the errand against Ty's real calendar, Spotlight's new filters and Vision's table request on the Mac.

## Continue here

- Session 5B is a new session with its own kickoff: Gate G, the step loop and the exact-terms card, with a mock-up of the card. Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
