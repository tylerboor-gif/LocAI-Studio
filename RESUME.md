# v6.8.8.8 session 1: closed at its PAUSE, waiting on Ty's measurements (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (about 30 minutes in all; about $0.32; about 63 private-cloud calls)

Never type a SHA: commands fill it in. You edit no file. Each step names the page, the tab, the control, and the line on screen that proves the right thing is selected. If a step shows something not written here, stop and send a screenshot. Steps 4 and 5 can go to a second day (step 5 is the one to move if the account is tight); step 6 goes last, after the replays you ran that day.

1. **Get the new code and restart (about 3 min; $0; 1 private-cloud call at start).**
   - In GitHub Desktop, the top bar's "Current Branch" box must read `claude/keen-faraday-rs7esi`.
   - Press "Fetch origin", then "Pull origin".
   - In the History tab, the top line starts "v6.8.8.8 s1 paperwork". No `npm install` is needed.
   - In Terminal, in the LocAI folder:
     ```bash
     npm run dev
     ```
   - Proof: LocAI's top bar still reads **v6.8.8.7** (no version change this session).
2. **Clear two made-up names (about 1 min; $0).** Open TIA, then Memory. Search "Marigold", then "Oswin". If either is found, delete it. Proof: both searches find nothing.
3. **Baseline replay on the private cloud (about 9 min; about 26 private-cloud calls; $0).**
   - Open TIA. In the brain cards, press **Apple + Private Cloud**.
   - Open Check-up, then the tab **Skills**, then the pill **As she is**.
   - Proof: the line directly above the Conversation replay button, in teal, reads "This run: Apple's private cloud · As she is · about 26 private-cloud calls".
   - Press **Conversation replay**. When it is done, press **Export** beside the result.
4. **Replay on the paid model (about 10 min; about $0.32; no private-cloud calls).**
   - In the brain cards, press **Apple + Paid Cloud**, with **Claude Sonnet 5.5** chosen under it.
   - In Check-up, tab **Skills**, choose the pill **Deep brain first, with tools**.
   - Proof: the line above the button, in Claude's orange, reads "This run: Claude Sonnet 5.5 · Deep brain first, with tools · about $0.32".
   - Press **Conversation replay**. When it is done, press **Export**.
5. **Which tools the private cloud needs (about 5 min; about 36 private-cloud calls; $0).** In Terminal, in the LocAI folder:
   ```bash
   npm run probe -- --stage replay-1 --only replay-pcc-tools --with-calls --sha $(git rev-parse HEAD)
   ```
   - If it asks "Run it anyway?", type `y` only if you are happy to spend those calls past the checks' budget.
   - It then asks "Post it?"; type `y`.
6. **The stage (about 2 min; no calls; $0).** It reads the last replay run (step 4's if you did step 4).
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
   - When it asks "Post it?", type `y`.

Then stop. Send the two exports and the two receipts to the planner, who reads the numbers with you and writes session 2's kickoff.

## Questions for Ty

None this session. The one idea to weigh with your numbers (a one-sentence change to how long her spoken answers may be when you ask for several things) is in [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md), row D5; nothing is changed.

## Status

- Session 1 is closed at its PAUSE. Gate B (the measure made clean: the replay sealed from your real conversations, the tool record, the false-correction check, the run line above the button) is `8d8be450`; its CI run failed one test, fixed by cause in Gate D. Gate D (the free path's faults by cause: the errand question asked again in a new conversation, the false correction, arithmetic through a calculate tool, the three tool lists probe, the report on three-item answers) is `4f682ad3`, with a test-only fix `29cb97ff` after its CI run caught two tests still counting 28 sentences; CI results are in [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md). Kickoff [SESSION_1](docs/build-contract/v6.8.8.8/SESSION_1.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- The replay is now 30 sentences in 15 conversations. Not tested on your Mac: everything in this session.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the on-device command read (measured, not live); the phrase rules (they stay); deep brain first for the private cloud (19 of 28, trial only); the private cloud's replay faults, partly closed (the errand question D1, the false correction D2 and the arithmetic D3 are fixed; three-item answers are reported in D5, the searches for what she knows are measured by step 5); dates worded with a short weekday in twelve places; the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain, the commands gate's calendar and reminder rules; the Hub as its own build after v6.8.8.8. Closed by session 1: replay conversations not clean of your last real one (B1); the replay's cost line (B4).

## Continue here (for the next builder)

- Session 2 starts only after Ty's measurements and the planner's kickoff for it. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
