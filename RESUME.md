# v6.8.8.6 "Errand": session 5B built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 50 minutes, estimates, none measured on your Mac; $0; about 31 private-cloud calls)

1. **Pull and restart (about 6 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. If it asks about your two local one-line changes to `src/utils/tai/router/intents.ts` (`n1a` and the act field off), discard them: `n1a` is live now and the act field is gone. **No `npm install`**: `package.json` and `package-lock.json` are unchanged. Quit LocAI and start it again. LocAI Voice and LocAI Senses rebuild on start; the stage now says so while they build.
   ```bash
   npm run dev
   ```
2. **route-1 (about 16 min; $0; 25 private-cloud calls, made-up sentences only).** It prints a winner for each part with its one-line change: request wording, "act for me", her identity line, and the query writer.
   ```bash
   npm run probe -- --stage route-1 --sha $(git rev-parse HEAD)
   ```
3. **Only for a part whose winner is not the live one (about 2 min; $0; 0 private-cloud calls).** Run that winner's one command, then quit LocAI and start it again. A part that says "Change nothing" needs nothing. If routing is below 47, change nothing and send the receipt. If GitHub Desktop asks about these changes at the next pull, discard them.

   Request wording `n1c`:
   ```bash
   sed -i '' "s/LIVE_REQUEST_WORDING: RequestWording = 'n1a'/LIVE_REQUEST_WORDING: RequestWording = 'n1c'/" src/utils/tai/router/intents.ts
   ```
   Request wording `n1d`:
   ```bash
   sed -i '' "s/LIVE_REQUEST_WORDING: RequestWording = 'n1a'/LIVE_REQUEST_WORDING: RequestWording = 'n1d'/" src/utils/tai/router/intents.ts
   ```
   Act arrangement `request-choice`:
   ```bash
   sed -i '' "s/LIVE_ACT_ARRANGEMENT: ActArrangement | null = null/LIVE_ACT_ARRANGEMENT: ActArrangement | null = 'request-choice'/" src/utils/tai/router/intents.ts
   ```
   Act arrangement `own-call`:
   ```bash
   sed -i '' "s/LIVE_ACT_ARRANGEMENT: ActArrangement | null = null/LIVE_ACT_ARRANGEMENT: ActArrangement | null = 'own-call'/" src/utils/tai/router/intents.ts
   ```
   Act arrangement `intent`:
   ```bash
   sed -i '' "s/LIVE_ACT_ARRANGEMENT: ActArrangement | null = null/LIVE_ACT_ARRANGEMENT: ActArrangement | null = 'intent'/" src/utils/tai/router/intents.ts
   ```
   Identity line `first`:
   ```bash
   sed -i '' "s/LIVE_LIGHT_IDENTITY: LightIdentity = 'last'/LIVE_LIGHT_IDENTITY: LightIdentity = 'first'/" src/utils/tai/brains/appleBrain.ts
   ```
   Identity line `turn`:
   ```bash
   sed -i '' "s/LIVE_LIGHT_IDENTITY: LightIdentity = 'last'/LIVE_LIGHT_IDENTITY: LightIdentity = 'turn'/" src/utils/tai/brains/appleBrain.ts
   ```
   Query writer `pcc`:
   ```bash
   sed -i '' "s/LIVE_QUERY_WRITER: QueryWriterId = 'apple'/LIVE_QUERY_WRITER: QueryWriterId = 'pcc'/" src/utils/tai/browser/queryWriter.ts
   ```
   Then:
   ```bash
   npm run dev
   ```
4. **turn-1 (about 6 min; $0; about 6 private-cloud calls).**
   ```bash
   npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
   ```
5. **practice-1 (about 6 min; $0; 0 private-cloud calls).** It should pass 4 of 4: the practice loop now runs on the one step runner.
   ```bash
   npm run probe -- --stage practice-1 --sha $(git rev-parse HEAD)
   ```
6. **One spoken conversation (about 10 min; $0; about 0 to 3 private-cloud calls),** in a new conversation. Ask "Who are you?". Ask "What do you know about me?". Say "I want to bake bread this weekend. So which flour should I buy?", and when she offers to look something up, say "Go ahead." Keep the conversation going past five minutes (pauses of a minute or two are fine; she stops listening only after five quiet minutes, and says so). As one of her answers ends, say a sentence of your own over its last words.
7. **Checkpoint 1 (about 5 min; $0; 0 private-cloud calls).** If last session's Chicago errand is still under "TIA is working on" on Today, press its Cancel it first. In Calendar, keep or add the all-day event "Chicago trip", location Chicago, from Friday December 11 to Monday December 14, 2026. Then, unless step 3 made an act arrangement live, press **Start an errand** beside the composer. Say "Book parking for my Chicago trip on the practice site. The plate is DEMO-123." She names the calendar event and asks whether Fri, Dec 11 to Mon, Dec 14 is right. Say "Actually Saturday." She goes on to the practice site (her own browser, on this Mac) and reads the exact terms: Central, covered; in Sat, Dec 12 at 6:00 am; out Mon, Dec 14 at 9:30 pm; DEMO-123; $36.00 plus $4.50 fees, $40.50; free to cancel until Fri, Dec 11 at 6:00 am. The card shows the same terms. Say "Yes" (or press "Yes, press Reserve"). She should say "Reserved for $40.50. Confirmation PRACTICE-4471, read from the page." The card and Today show Reserved, with the steps.
8. **site-0 (about 1 min; $0; 0 private-cloud calls).** Watch her browser: it opens ParkRDU's booking site signed out, lists the page's controls and presses nothing.
   ```bash
   npm run probe -- --stage site-0 --sha $(git rev-parse HEAD)
   ```

Nothing else.

## Questions for Ty

Each gate report lists its own, with the default taken: [GATE_R2](docs/build-contract/v6.8.8.6/GATE_R2.md) (1 to 13), [GATE_G](docs/build-contract/v6.8.8.6/GATE_G.md) (1 to 10). Session 5A: [GATE_K](docs/build-contract/v6.8.8.6/GATE_K.md), [GATE_F](docs/build-contract/v6.8.8.6/GATE_F.md). Earlier: [GATE_4B](docs/build-contract/v6.8.8.6/GATE_4B.md), [GATE_S](docs/build-contract/v6.8.8.6/GATE_S.md), [GATE_D](docs/build-contract/v6.8.8.6/GATE_D.md), [GATE_E](docs/build-contract/v6.8.8.6/GATE_E.md), [GATE_M](docs/build-contract/v6.8.8.6/GATE_M.md), [GATE_T](docs/build-contract/v6.8.8.6/GATE_T.md), [GATE_N](docs/build-contract/v6.8.8.6/GATE_N.md), [GATE_C](docs/build-contract/v6.8.8.6/GATE_C.md), [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md), [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md), [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939`. Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); this session's kickoff: [SESSION_5B](docs/build-contract/v6.8.8.6/SESSION_5B.md).
- Session 5B built Gate R (repairs from 5A's run) and Gate G (the step loop joins the app: one runner, the exact-terms card, his yes bound to the exact terms, one id per booking, presses only on the practice site, `site-0`). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- CI: see [BUILD_STATE](BUILD_STATE.md), Session 5B close.

## Carried

- From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.
- From session 2B: `memory/handoverNote.ts` `IN_PROGRESS_CATEGORIES` treats every commitment as in progress (GATE_2B, item 5); `changePitch` assumes a lesson has `fields` (GATE_2B, item 1).
- Not built: habits and failed practice steps in the heavy step (friction only); nothing fills the `reference` evidence source; Vision's table reading has no page that calls it (GATE_F, question 11); `site-0` reads ParkRDU's first page only (session 6 follows its steps with Ty watching).
- Measured by Ty's run, not yet known: the request, act, identity and query winners (route-1); why Apple answers who it is with Apple's identity (route-1's identity part).
- Not verified on Linux: LocAI Voice's quiet-stretch end and its kept first word (the Swift compiles first on the CI Mac), the booking through LocAI Browser's real WebKit on the practice site, Apple's reading of "book parking…" and of his yes, ParkRDU's page.

## Continue here

- Session 6 is a new session with its own kickoff (PLAN, session 6: real pages). Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
