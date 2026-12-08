# v6.8.8.7 "Everyday": session 2 built, waiting on Ty (NOT RELEASED)

## Ty's steps (one list; about 12 minutes; $0; about 28 private-cloud calls, once)

Never type a SHA: the command fills it in. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 3 min; $0; no private-cloud calls).** In GitHub Desktop: Fetch origin, make sure the branch is `claude/inspiring-einstein-cg57ph`, then Pull origin. Nothing needs installing, and no Mac app needs rebuilding. Then start LocAI as usual:
   ```bash
   npm run dev
   ```
2. **The conversation replay, with the deep brain first (about 8 min; $0; about 28 private-cloud calls).** In TIA, open Check-up. Under the check-up buttons, choose the pill **Deep brain first, with tools**. The line under it says how many calls the run will spend and how many are left. If it says the replay cannot start now, stop and send a screenshot of that line. Otherwise press **Conversation replay** and let it finish: she answers 28 made-up questions out loud, in 14 conversations. Then press **Export** beside the result. This setting is for this one run; afterwards she is as she was. Anything she kept during the run is removed when it ends, and any errand it started is cancelled.
3. **The stage (about 1 min; $0; no private-cloud calls).** It reads the replay you just ran, and your earlier replay from the night of 12-07 judged again with the stricter checks. It asks "Post it?" before it posts anything.
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
4. **Send the planner the export from step 2 (no calls).** Then look at the chip at the top of TIA's tab ("Private cloud: … of about 140", or "at its limit") and hover over it. Say whether what it says is true to what happened today.

## Questions for Ty

One table, each with its default, what you would notice and an example: [GATE_S2](docs/build-contract/v6.8.8.7/GATE_S2.md), "Questions for Ty" (S2-1 to S2-5). Where you do not answer, the default stands.

## Status

- Session 2 (12-08) built the allowance account (Gate A), the depth chart (Gate D), the deep brain's tools and "deep brain first" (Gate T, **built behind two settings that stay off**), and the stricter judge with the replay's two arrangements (Gate J). Report [GATE_S2](docs/build-contract/v6.8.8.7/GATE_S2.md), kickoff [SESSION_2](docs/build-contract/v6.8.8.7/SESSION_2.md), gate by gate [BUILD_STATE](BUILD_STATE.md).
- What changed for you now (live): the chip tells you LocAI's own count of private-cloud calls and the limit; when the private cloud is at its limit or down, Cloud Pro answers, and if it can't she says so and you choose (Try again, or Ask Qwen) with pills beside the message box. Your standing choice is in Abilities › Brains & Hub. Apple's on-device model no longer answers deep questions. Check-ups, sleep and probes now share 40 calls a day and leave conversation at least 60.
- Session 1: [GATE_S1](docs/build-contract/v6.8.8.7/GATE_S1.md). v6.8.8.6 "Errand" is merged to `main` (PR #125); still open from it: the milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md)).

## Carried

The plan's roadmap ([PLAN](docs/build-contract/v6.8.8.7/PLAN.md), "The roadmap, so nothing is lost"). Session 3 decides from Ty's replay whether "deep brain first, with tools" goes live, and adds the paid deep brain (and to the choice when the private cloud cannot answer).

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, and the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`). Never the quick lane in the container; the CI Mac is the lane. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract
