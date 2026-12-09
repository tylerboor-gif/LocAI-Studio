# v6.8.8.7 "Everyday": session 5 paused a second time for Ty's measurements (NOT RELEASED)

## Ty's steps (about 20 minutes in all; about $0.30; about 34 private-cloud calls)

Never type a SHA. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 3 min; $0; 1 or 2 private-cloud calls).** In GitHub Desktop: Fetch origin, make sure the branch is `claude/inspiring-einstein-cg57ph`, then Pull origin. Nothing to install or rebuild. Then start LocAI:
   ```bash
   npm run dev
   ```
   In TIA, Check-up, "Deep brain first, with tools: try it" reads Off (it is always off after a restart); leave it off.
2. **The paid replay (about 9 min; about $0.30; no private-cloud calls).** In TIA's brain list select the card "Apple + Paid Cloud", with Claude Sonnet 5.5 chosen on it. In Check-up pick the pill "Deep brain first, with tools" beside Conversation replay (it is the replay's own setting, for this run only, not the trial switch), press Conversation replay, let it finish, then press Export.
3. **The private cloud's replay (about 8 min; about 33 private-cloud calls; $0).** Select the card "Apple + Private Cloud". Same pill, same replay; press "Run it anyway" beside the button if it is held back. Then press Export.

Send both exports to the planner. Gate L waits for your numbers and rulings.

## Questions for Ty

One table, each with its default, what you would notice and an example: [GATE_S5](docs/build-contract/v6.8.8.7/GATE_S5.md), "Questions for Ty" (S5-1 to S5-3). Where you do not answer, the default stands.

## Status

- The second part of Gate F (12-09) is green: run 48334433178 on `5b6719c2`. A keep you asked for about someone else is kept, and a refused keep says why; "hold on" holds; the export names who answered; the judge marks LocAI asking to open an app on a plain sentence; the command read on this Mac is not live. Details in [GATE_S5](docs/build-contract/v6.8.8.7/GATE_S5.md) (F9 to F13).
- Session 5 (12-09) built Gates F (what she does) and U (what he sees); both are green: F run 48199926775 on `4b8fe3ad`, U run 48204847381 on `e4673f48` (after one red run, 48202105862, fixed by cause). It then paused for your measurements. Report [GATE_S5](docs/build-contract/v6.8.8.7/GATE_S5.md), kickoff [SESSION_5](docs/build-contract/v6.8.8.7/SESSION_5.md), gate by gate [BUILD_STATE](BUILD_STATE.md). Not tested on your Mac: everything in this session (no Swift changed).
- Earlier sessions: [GATE_S4](docs/build-contract/v6.8.8.7/GATE_S4.md), [GATE_S3](docs/build-contract/v6.8.8.7/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.7/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.7/GATE_S1.md). v6.8.8.6 "Errand" is merged to `main` (PR #125); still open from it: the milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md)).

## Carried

The plan's roadmap ([PLAN](docs/build-contract/v6.8.8.7/PLAN.md), "The roadmap, so nothing is lost") is unchanged. The kickoff's Z5 list is still to be written into CLOSEOUT at the close. Carried to v6.8.8.8 (see [GATE_S5](docs/build-contract/v6.8.8.7/GATE_S5.md), "Carried to v6.8.8.8"): the on-device command read (measured by the probe step, not live; its numbers and two live faults are there), and the turn-facts keep path, which still tells the reply seat when a keep is refused instead of giving LocAI's own line.

## Continue here (for the next builder)

- Gate L starts only with Ty's numbers from the two replays above and his rulings, brought by the planner; then Gate Z. Set nothing live on numbers nobody has seen.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, and the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer). Never the quick lane in the container; the CI Mac is the lane. In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract
