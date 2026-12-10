# v6.8.8.8 session 2: closed at its PAUSE, waiting on Ty's measurements (NOT RELEASED)

v6.8.8.7 is merged to `main` (PR #126). Branch `claude/keen-faraday-rs7esi`; the version still reads v6.8.8.7.

## Ty's steps (about 25 minutes in all; about 50 private-cloud calls; no dollars)

Never type a SHA: commands fill it in. You edit no file. Each step names the page, the tab, the control and the line on screen that proves the right thing is selected. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 3 min; $0; 1 private-cloud call at start).**
   - In GitHub Desktop, the top bar's "Current Branch" box must read `claude/keen-faraday-rs7esi`.
   - Press "Fetch origin", then "Pull origin".
   - In the History tab, the top line starts "v6.8.8.8 s2 paperwork". No `npm install` is needed.
   - In Terminal, in the LocAI folder:
     ```bash
     npm run dev
     ```
   - Proof: LocAI's top bar still reads **v6.8.8.7** (no version change this session).
2. **What test runs taught her (about 2 min; no calls; $0).**
   - Open TIA, then **Today**. Find the box **What she changed** (under "TIA is working on").
   - Rows marked **Learned from a test run** come first. Read them. One should be the working habit "When asked for three things, provide only the first thing…"; the line under the title says how many changes, memories and note lines came only from test runs.
   - If you agree they should go, press **Undo all learned from test runs** (top right of that box). Proof: the marked rows are gone and the line under the title reads "Undone: …". Nothing is undone unless you press it; each row also has its own **Undo**.
   - Her spoken answers changed one sentence this session (when you ask for several things, she names each, one short sentence apiece). If you ever edited that sentence yourself, your edit stands: it is under Accounts › Connections › Core System Prompts › Model instructions › "TIA · spoken style (voice brains)", marked "edited".
3. **The short list, measured first (about 3 min; about 18 private-cloud calls; $0).** In Terminal, in the LocAI folder:
   ```bash
   npm run probe -- --stage replay-1 --only replay-pcc-tools --only-list short-mac --with-calls --sha $(git rev-parse HEAD)
   ```
   - It says "… 12 sentences (and 6 made-up Mac commands for the short list) under 1 tool list (18 private-cloud calls …)".
   - If it asks "Run it anyway?", type `y` only if you are happy to spend those calls past the checks' budget.
   - It then asks "Post it?"; type `y`.
4. **The replay on the short list (about 10 min; about 30 private-cloud calls; $0).**
   - Open TIA. In the brain cards, press **Apple + Private Cloud**.
   - Open **Check-up**, then the tab **Skills**, then the pill **Deep brain first, short list** (the third pill; it shows only while the private cloud is chosen).
   - Proof: the line directly above the Conversation replay button, in teal, reads "This run: Apple's private cloud · Deep brain first, short list · about 30 private-cloud calls".
   - Press **Conversation replay** (or **Run it anyway** beside it, if the account line says the checks' budget is spent).
   - When it is done, the result says how many private-cloud calls the run made, and how many of them were on sentences Apple on this Mac answered alone in your last "As she is" run. Press **Export** beside the result.
5. **The stage, for the receipt (about 2 min; no calls; $0).**
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
   - When it asks "Post it?", type `y`.

Then stop. Send the export and the two receipts to the planner, who reads the numbers with you (Gate L).

## Questions for Ty

None this session. Gate L waits for your ruling on the bar in [SESSION_2](docs/build-contract/v6.8.8.8/SESSION_2.md) (at least 27 of 30, no action you did not ask for, no look-up of what she knows, no errand in the wrong conversation, the short list at 16 of 18 or better with no unwanted Mac command).

## Status

- Session 2 is closed at its PAUSE. Gate S (a test run never teaches her) is `2ee83ad7`, green; Gate P (the private cloud on "deep brain first" with a short list, and S2's follow-up) is `1aa65a55`, green (the code tip); CI results are in [GATE_S2](docs/build-contract/v6.8.8.8/GATE_S2.md). Kickoff [SESSION_2](docs/build-contract/v6.8.8.8/SESSION_2.md); plan [PLAN](docs/build-contract/v6.8.8.8/PLAN.md); session 1's report [GATE_S1](docs/build-contract/v6.8.8.8/GATE_S1.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- No live setting changed: both deep brains keep the full list; the private cloud stays "As she is". Not tested on your Mac: everything in this session.
- Still open from earlier builds, unchanged by this session: v6.8.8.7's closing steps beyond its merge (see its [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)); v6.8.8.6's milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

From v6.8.8.7 ([CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8"), still open: ParkRDU's Checkpoint 2; the on-device command read (measured, not live); the phrase rules (they stay); deep brain first for the private cloud (measured this pause on the short list; Gate L); dates worded with a short weekday in twelve places; the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain, the commands gate's calendar and reminder rules; the Hub as its own build after v6.8.8.8. Session 1 closed B1, B4, D1 to D3; session 2 closed: test runs teaching her (S1, S2), the Memory count (S3), a reminder in the replay (S4), three-item answers (S5, by the line).

## Continue here (for the next builder)

- Gate L starts only after Ty's measurements and his ruling. Never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, every test that reads the replay script, the tool list or the persona's fixed text, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer), and the decide-kinds test (`v6887-s5-decide-kinds`). Never the quick lane in the container; the CI Mac is the lane. In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Gate L's switch, if Ty's bar is met: `router/intents.ts` `LIVE_TURN_ARRANGEMENT.pcc` to `deep-first`, `LIVE_DEEP_TOOLS.pcc` to true, `LIVE_DEEP_TOOL_LIST.pcc` to `short`; then the trial switch (`deepTrialApplies`) reads true only for what is left to try, or goes.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
