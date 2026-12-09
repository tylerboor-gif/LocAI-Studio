# v6.8.8.7 "Everyday": closed in session 5, waiting on Ty (NOT RELEASED)

## Ty's closing steps (about 50 minutes in all; about $0.30; about 42 private-cloud calls)

Never type a SHA: commands fill it in, and on GitHub you copy it with a button. You edit no file. Each step names the page, the tab, the control, and the line on screen that proves the right thing is selected. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 5 min; $0; 1 or 2 private-cloud calls).**
   - In GitHub Desktop, look at the top bar's "Current Branch" box. It must read `claude/inspiring-einstein-cg57ph`.
   - Press "Fetch origin", then "Pull origin".
   - In the History tab, the top line starts "v6.8.8.7 s5 Gate Z closing paperwork".
   - In Terminal, in the LocAI folder, run `npm install`. The lock file's version changed, so this is needed, and it downloads nothing new.
     ```bash
     npm install
     ```
   - Then start LocAI:
     ```bash
     npm run dev
     ```
   - Proof: LocAI's top bar shows **v6.8.8.7** at its left. Click it: the release notes open with "v6.8.8.7" and "Everyday · the close" at the top.
2. **One full check-up, exported (about 25 min; $0; about 41 private-cloud calls).**
   - Open TIA, then Check-up, then the tab **Skills** in the row "Check-up views".
   - Proof before you press anything: the tab "Skills" is underlined, and the box is headed "Check-up".
   - Press **Full check-up**. Its label ends with the time it will take.
   - If its private-cloud row is held back, press "Run it anyway" on that row.
   - When it is done, each skill's line reads "Scored by … · just now". Press **Export this run** at the end of that line.
3. **One replay as she now is, on the paid model (about 9 min; about $0.30; no private-cloud calls).** This shows "deep brain first, with tools" live for the paid model, and that the replay leaves no made-up memory behind.
   - Open TIA. In the brain cards of TIA's settings rail, press the card **Apple + Paid Cloud**, with **Claude Sonnet 5.5** chosen under it.
   - Proof: the chip at the top of TIA shows Claude's mark and a dollar amount beside the private-cloud count.
   - Open Check-up, then the tab **Skills**, then the pill **As she is** beside Conversation replay.
   - Proof: the line under the pills starts "As she is, on Claude Sonnet 5.5:" and ends "no private-cloud calls." It may say about 24 answers; with deep brain first now live, all 28 are asked, so expect about $0.30.
   - Press **Conversation replay**. When it is done, press **Export** beside the result.
   - Then open TIA, then Memory, and type "Oswin" in its search. Proof: nothing is found. The replay withdrew the brother's name it kept.
4. **The stage on the final commit (about 5 min; no calls; $0).** It reads the replay you just ran and asks "Post it?" before posting anything; answer y.
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
   - Proof: it begins "Running stage replay-1…".
5. **Merge (about 2 min).**
   - On github.com, open the repository, then the tab **Pull requests**, then **#126**.
   - Proof: under its title it reads "wants to merge … into `main` from `claude/inspiring-einstein-cg57ph`", and the checks at the bottom are green.
   - Press **Merge pull request**, then **Confirm merge**.
   - Proof: a purple **Merged** badge.
6. **The milestone grid, from main (about 3 min of yours; it then runs up to 2 hours on GitHub).**
   - On github.com, open the tab **Code**. Set the branch menu above the file list to **main**; it must read `main`.
   - In the line of the latest commit at the top of the file list, press the copy button, **Copy full SHA**. That copies it; you never type it.
   - Open the tab **Actions**. In the list on the left, choose **LocAI milestone full grid (manual only, NOT release)**, then press **Run workflow**.
   - Proof: "Use workflow from" reads **Branch: main**.
   - In the box **sha**, paste. In **authorization**, type `AUTHORIZE_FULL_GRID`. Leave **runner** as `ubuntu-24.04`.
   - Press the green **Run workflow**.
   - Proof: a new run named "LocAI milestone full grid…" appears at the top of the list, on `main`.

Send the check-up export, the replay export and the stage's receipt to the planner.


## Questions for Ty

One table, each with its default, what you would notice and an example: [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Questions for Ty" (S5-1 to S5-3; the full text is in [GATE_S5](docs/build-contract/v6.8.8.7/GATE_S5.md)). No answers were brought; the defaults stand.

## Status

- Session 5 is closed. Gate L (deep brain first, with tools, live for the paid model; the trial switch for the private cloud only; the replay withdraws every memory it kept) is green: run 48356202208 on `eb4e7a87`. Gate Z (version 6.8.8.7 and the release notes) is green: run 48358460648 on `a2c8ca7c`, the candidate tip (or the paperwork tip after it; its quick lane reads ESCALATED for the version number, so the milestone grid is yours to dispatch). The build's close report is [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md); the session's report is [GATE_S5](docs/build-contract/v6.8.8.7/GATE_S5.md); the kickoff and your rulings are [SESSION_5](docs/build-contract/v6.8.8.7/SESSION_5.md); gate by gate [BUILD_STATE](BUILD_STATE.md).
- Your replays on `5b6719c2`: the paid model 26 of 28, the private cloud 19 of 28. The closing check-up, the closing replay and the stage on the final tip have not run (your steps above). Not tested on your Mac: everything in this build beyond those numbers.
- Earlier sessions: [GATE_S4](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S4.md), [GATE_S3](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S3.md), [GATE_S2](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S2.md), [GATE_S1](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.7/GATE_S1.md) (all on the archive branch). v6.8.8.6 "Errand" is merged to `main` (PR #125); still open from it: the milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.7/docs/build-contract/v6.8.8.6/CLOSEOUT.md), archive).

## Carried

The full list is in [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md), "Carried to v6.8.8.8". In one line: ParkRDU's Checkpoint 2; the on-device command read (measured, not live); the phrase rules (they stay); deep brain first for the private cloud (19 of 28, trial only); the private cloud's replay faults; dates worded with a short weekday in twelve places; replay conversations not clean of your last real one; the replay's cost line (all 28 are asked on the paid model, about $0.30); the turn-facts keep path; the reserve, Qwen with tools, learning from the paid brain, the commands gate's calendar and reminder rules; the Hub as its own build after v6.8.8.8. The plan's roadmap ([PLAN](docs/build-contract/v6.8.8.7/PLAN.md)) is unchanged.

## Continue here (for the next builder)

- The next build is v6.8.8.8, from the plan's roadmap ([PLAN](docs/build-contract/v6.8.8.7/PLAN.md), "The roadmap, so nothing is lost") and [CLOSEOUT](docs/build-contract/v6.8.8.7/CLOSEOUT.md)'s carried list. Start only after Ty's closing steps and his merge of PR #126; never merge or dispatch the grid yourself.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, and the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer). Never the quick lane in the container; the CI Mac is the lane. In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.7/docs/build-contract
