# v6.8.8.7 "Everyday": session 1 built, waiting on Ty (NOT RELEASED)

## Ty's steps (one list; about 17 minutes; $0; about 47 private-cloud calls if they answer, about 26 if the private cloud is still failing)

Never type a SHA: each command fills it in. You edit no file. If a step shows something not written here, stop and send the output or a screenshot.

1. **Pull and restart (about 3 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, choose the branch `claude/inspiring-einstein-cg57ph`, then Pull origin. No `npm install` (`package.json` and `package-lock.json` did not change). No Mac app rebuilds (no app's Swift changed; the check-up's own package compiles itself the next time a check-up runs).
   ```bash
   npm run dev
   ```
2. **Optional: a second free lane to try (about 2 min; $0; 0 calls).** In Shortcuts, duplicate "TAI Cloud", name the copy "TAI Cloud Pro", and set its Use Model action to Cloud Pro. Skip it and step 4 reads that lane as not run.
3. **TIA › Check-up › Conversation replay (about 8 min; $0; about 20 private-cloud calls).** Leave TIA's Companion as you use it (Apple + Private Cloud). Press **Conversation replay** and let it finish: she answers 24 made-up questions out loud, in 11 conversations. Then press **Export** beside the result. Anything she kept during it is removed when it ends, and an errand it started is cancelled.
4. **The stage (about 4 min; $0; about 27 private-cloud calls, or 6 if the private cloud is still failing).** It says its estimate first.
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
5. **Send the planner the export from step 3.** The receipt posts itself (it asks "Post it?" first).

## Questions for Ty

One table, each with its default, what it means in use and a scenario: [GATE_S1](docs/build-contract/v6.8.8.7/GATE_S1.md), "Questions for Ty" (S1-1 to S1-5). Where you do not answer, the default stands.

## Status

- v6.8.8.7 started 12-08 from `d8f76b07`. Plan [PLAN](docs/build-contract/v6.8.8.7/PLAN.md), kickoff [SESSION_1](docs/build-contract/v6.8.8.7/SESSION_1.md), report [GATE_S1](docs/build-contract/v6.8.8.7/GATE_S1.md), gate by gate [BUILD_STATE](BUILD_STATE.md).
- Session 1 built the measure (the conversation replay and stage `replay-1`) and got the facts session 2 needs (what the private cloud says when it fails; tool calls whole; who reads a turn best; three ways to Apple's cloud). Nothing she says or does changed. CI is green on `2faf3ff7`, run [47966709505](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/47966709505) (the follow-up F1 to F3; the four gates were green on `a71e759d`, run [47963009171](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/47963009171), 242 of 242).
- v6.8.8.6 "Errand" is merged to `main` (PR #125). Still open from it: the milestone grid on its merge and Checkpoints 1 and 2 (booking on the practice site and on ParkRDU); [CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md).

## Carried

The plan's roadmap ([PLAN](docs/build-contract/v6.8.8.7/PLAN.md), "The roadmap, so nothing is lost") and v6.8.8.6's carried list ([CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md), "Carried to v6.8.8.7"). Session 2 rebuilds how a turn is read on session 1's measured winner.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane. A push cancels this branch's queued or running CI run (`sandbox-ci.yml` concurrency), so push the next gate only after the last run has finished.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract
