# v6.8.8.7 "Everyday": session 5 paused for Ty's measurements (NOT RELEASED)

## Ty's steps (about 33 minutes in all; about $0.30; about 33 private-cloud calls)

Never type a SHA: the command fills it in. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 3 min; $0; 1 or 2 private-cloud calls).** In GitHub Desktop: Fetch origin, make sure the branch is `claude/inspiring-einstein-cg57ph`, then Pull origin. Nothing needs installing and no Mac app needs rebuilding. Start LocAI as usual:
   ```bash
   npm run dev
   ```
2. **Look (about 3 min; $0; no calls).** Set a one-minute timer in TIA ("Set a timer for one minute."): its pill sits inside the ring at the top, under the small red microphone dot when that shows, and the ring's edge pulses white once a second. Pick "Apple + Paid Cloud" with Claude: the chip on TIA's tab shows Claude's own dollars beside Claude's mark (hover over it to see each model if Gemini also answered today), and the thinking pills start at Low, with a line under them saying why. In the Test Lab's Shortcuts panel, a shortcut's row offers a third pill, "Run freely", and says in one line that LocAI cannot see edits to a shortcut.
3. **The paid replay (about 9 min; about $0.30; no private-cloud calls).** With "Apple + Paid Cloud" on Claude selected: Check-up, the pill "Deep brain first, with tools", then Conversation replay. Let it finish, then press Export beside the result. (Any reminder or timer due meanwhile waits and is said after the replay.)
4. **The private cloud's replay (about 8 min; about 33 private-cloud calls; $0).** Select "Apple + Private Cloud", run the same replay, pressing "Run it anyway" beside the button if it is held back (it runs without asking only while the chip reads 35 or fewer), then Export.
5. **The stage (about 5 min; no calls; $0).** It also measures her reading of your commands on this Mac, now with two-command sentences. It asks "Post it?" before it posts anything.
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
6. **Try her (about 5 min; a few cents; no private-cloud calls).** In Check-up turn on "Deep brain first, with tools: try it", press "Start fresh", then say: "Open Music and play something.", "Pause.", "Set a timer for one minute.", "Who am I?" (no second timer should start), "Remember that my sister's name is Marigold.", and one shortcut you set to "Run freely" (pick Run freely on its row first; it must be one whose tool details say it only looks something up or creates something), by what it does. Opening an app and pressing play ask you first unless you set them to "On her own"; say yes. Export the conversation. The planner reads the numbers with you and brings your rulings back.

## Questions for Ty

One table, each with its default, what you would notice and an example: [GATE_S5](docs/build-contract/v6.8.8.7/GATE_S5.md), "Questions for Ty" (S5-1 to S5-3). Where you do not answer, the default stands.

## Status

- Session 5 (12-09) built Gates F (what she does) and U (what he sees); both are green: F run 48199926775 on `4b8fe3ad`, U run 48204847381 on `e4673f48` (after one red run, 48202105862, fixed by cause). It then paused for your measurements. Report [GATE_S5](docs/build-contract/v6.8.8.7/GATE_S5.md), kickoff [SESSION_5](docs/build-contract/v6.8.8.7/SESSION_5.md), gate by gate [BUILD_STATE](BUILD_STATE.md). Not tested on your Mac: everything in this session (no Swift changed).
- Earlier sessions: [GATE_S4](docs/build-contract/v6.8.8.7/GATE_S4.md), [GATE_S3](docs/build-contract/v6.8.8.7/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.7/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.7/GATE_S1.md). v6.8.8.6 "Errand" is merged to `main` (PR #125); still open from it: the milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md)).

## Carried

The plan's roadmap ([PLAN](docs/build-contract/v6.8.8.7/PLAN.md), "The roadmap, so nothing is lost") is unchanged. The kickoff's Z5 list is still to be written into CLOSEOUT at the close.

## Continue here (for the next builder)

- Gate L starts only with Ty's numbers and rulings, brought by the planner; then Gate Z. Set nothing live on numbers nobody has seen.
- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), the Accounts and Abilities composition tests, and the three host tests that list local reads (test-lab, tai-rail-legibility, tai-composer). Never the quick lane in the container; the CI Mac is the lane. In a shallow clone the preflight needs the base commit fetched: `git fetch --depth=1 origin 9b9152cf9db157c0ece2f2b65c2d00f630976d09`. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract
