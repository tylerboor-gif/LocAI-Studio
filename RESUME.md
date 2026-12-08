# v6.8.8.7 "Everyday": session 3 built, waiting on Ty (NOT RELEASED)

## Ty's steps (one list; about 16 minutes; a few cents; about 32 private-cloud calls)

Never type a SHA: the command fills it in. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 3 min; $0; 1 or 2 private-cloud calls).** In GitHub Desktop: Fetch origin, make sure the branch is `claude/inspiring-einstein-cg57ph`, then Pull origin. Nothing needs installing, and no Mac app needs rebuilding. Then start LocAI as usual:
   ```bash
   npm run dev
   ```
   Afterwards the Terminal window named "LocAI private cloud" should be open. If LocAI says it is not, send a screenshot.
2. **The conversation replay, with the deep brain first (about 8 min; $0; about 28 private-cloud calls).** In TIA, open Check-up and choose the pill **Deep brain first, with tools**. If it says the budget is used, press **Run it anyway**: it costs no money, the run spends the same 28 calls, and they show as yours on the Private cloud use page. Press **Conversation replay**, let it finish, then press **Export** beside the result.
3. **The stage (about 1 min; $0; no private-cloud calls).** It reads the replay you just ran. It asks "Post it?" before it posts anything.
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```
4. **One paid conversation (about 3 min; a few cents; a few private-cloud calls).** This needs a Gemini or Claude key already in Accounts. In TIA's side panel, under Brains, on the **Paid deep brain** card, turn on **Answers deep turns** (Gemini 4 Hydrogen is already picked). Ask one question that needs thinking; she says "Gemini 4 Hydrogen is answering." Then ask her to find a file on your Mac. The paid brain may not see your files yet, so LocAI says so and Apple's private cloud answers. Next, in Abilities, on the **Find files** card, turn on **The paid brain may see this** and ask again: now the paid brain answers. End the conversation and export it.
5. **Look at the numbers (about 1 min; $0; no calls).** Open Check-up › Health › **Private cloud use** and look at the chip at the top of TIA's tab. Say whether the numbers match what happened today. Send the planner both exports.

## Questions for Ty

One table, each with its default, what you would notice and an example: [GATE_S3](docs/build-contract/v6.8.8.7/GATE_S3.md), "Questions for Ty" (S3-1 to S3-4). Where you do not answer, the default stands.

## Status

- Session 3 (12-08) built the honest allowance (Gate F: refused calls counted apart, conversation's reserve, "Run it anyway", the Private cloud use page, proving the Terminal window, the query writer and nothing found), the paid deep brain (Gate L1) and what it may see (Gate L2). **L3 is left out** (the paid brain's own tools and her five tools on it). The deep brain's tools and "deep brain first" stay off until your replay is read, and the arrangement stays split. Report [GATE_S3](docs/build-contract/v6.8.8.7/GATE_S3.md), kickoff [SESSION_3](docs/build-contract/v6.8.8.7/SESSION_3.md), gate by gate [BUILD_STATE](BUILD_STATE.md).
- What changed for you now: the chip counts answered calls and shows refusals beside them; a new "Private cloud use" page; a Paid deep brain card that is off until you turn it on (held in memory only, gone at restart) and a "The paid brain may see this" switch on each place she reads for you, all off.
- Session 2: [GATE_S2](docs/build-contract/v6.8.8.7/GATE_S2.md); session 1: [GATE_S1](docs/build-contract/v6.8.8.7/GATE_S1.md). v6.8.8.6 "Errand" is merged to `main` (PR #125); still open from it: the milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md)).

## Carried

The plan's roadmap ([PLAN](docs/build-contract/v6.8.8.7/PLAN.md), "The roadmap, so nothing is lost"). Session 4 decides from Ty's replay whether "deep brain first, with tools" goes live. L3, the paid brain's own tools and her five tools on it, is carried to session 4 or v6.8.8.8, as PLAN's roadmap says.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, and the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`). Never the quick lane in the container; the CI Mac is the lane. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract
