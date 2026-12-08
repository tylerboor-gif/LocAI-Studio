# v6.8.8.7 "Everyday": session 4 built, waiting on Ty (NOT RELEASED)

## Ty's steps (one list; the first sitting about 20 minutes and about $0.30; step 6 later)

Never type a SHA: the command fills it in. You edit no file. If a step shows something not written here, stop and send a screenshot.

1. **Get the new code and restart (about 3 min; $0; 1 or 2 private-cloud calls).** In GitHub Desktop: Fetch origin, make sure the branch is `claude/inspiring-einstein-cg57ph`, then Pull origin. Nothing needs installing, and no Mac app needs rebuilding. Then start LocAI as usual:
   ```bash
   npm run dev
   ```
   Afterwards the Terminal window named "LocAI private cloud" should be open. If LocAI says it is not, send a screenshot. The Mac will ask once for permission the first time she touches Music, TV or Spotify; say yes.
2. **Look (about 3 min; $0; no private-cloud calls).** In TIA, pick **Apple + Paid Cloud** under Apple + Private Cloud. The side rail and the chip on TIA's tab change colour, Claude shows Sonnet 5.5, and the model's tools sit under the card. In Abilities there is one card, **What the paid brain may see**, and each source's own card carries a small "Paid brain: off" tag. In Check-up, **Run it anyway** now sits beside the button it overrides. (Today also lists running timers; that is for later, when you set one.)
3. **The replay on the paid brain (about 9 min; about $0.30; no private-cloud calls).** With **Apple + Paid Cloud** still selected, open Check-up, press the pill **Deep brain first, with tools**, then **Conversation replay**. The line above the button says which brain runs it and what it will cost. Let it finish, then press **Export** beside the result.
4. **Try her (about 5 min; a few cents; no private-cloud calls).** In Check-up, turn on **Deep brain first, with tools: try it**. The trial switch also lets her hear Mac commands on this Mac. Then say: "Who are you?", "Set a timer for one minute.", "Open Music and play something.", "Remember that my favourite tea is oolong.", and one of your Home shortcuts by what it does. Opening an app and pressing play ask you first (say yes); a shortcut always asks before it runs. Export the conversation.
5. **Quit and start LocAI again (about 2 min; $0; no calls).** Listen for her brief: it speaks only if something came due while LocAI was closed or a new model was listed. To see it, set a one-minute timer or a reminder, quit, wait for it to pass, and start again.
6. **Later, when the chip reads under 60: the private cloud replay (about 13 min; about 28 private-cloud calls; $0).** Select **Apple + Private Cloud**, run the same Conversation replay and Export (about 8 min). Then the stage; it also measures her reading of your commands on this Mac, which makes it about 5 minutes and spends no calls. It asks "Post it?" before it posts anything.
   ```bash
   npm run probe -- --stage replay-1 --sha $(git rev-parse HEAD)
   ```

## Questions for Ty

One table, each with its default, what you would notice and an example: [GATE_S4](docs/build-contract/v6.8.8.7/GATE_S4.md), "Questions for Ty" (S4-1 to S4-4). Where you do not answer, the default stands.

## Status

- Session 4 (12-08) built all five gates and the addition: the paid brain as its own card with its tools and what it may see (P), a true measurement and your trial switch (M), her hands on the Mac and her reading of your commands (H), the countdown (C) and her day: the brief, quiet hours, "Hey TIA" (D). Defaults are unchanged: "deep brain first, with tools" and the command read are off until your trial switch. Report [GATE_S4](docs/build-contract/v6.8.8.7/GATE_S4.md), kickoff [SESSION_4](docs/build-contract/v6.8.8.7/SESSION_4.md), gate by gate [BUILD_STATE](BUILD_STATE.md). Not tested on your Mac yet: the new Swift, and whether Apple's tool service takes 11 tools.
- Earlier sessions: [GATE_S3](docs/build-contract/v6.8.8.7/GATE_S3.md), [GATE_S2](docs/build-contract/v6.8.8.7/GATE_S2.md), [GATE_S1](docs/build-contract/v6.8.8.7/GATE_S1.md). v6.8.8.6 "Errand" is merged to `main` (PR #125); still open from it: the milestone grid on its merge and Checkpoints 1 and 2 ([CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md)).

## Carried

The plan's roadmap ([PLAN](docs/build-contract/v6.8.8.7/PLAN.md), "The roadmap, so nothing is lost") is unchanged. Session 5 is the close.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, the tests you wrote or edited, the model-facing registry and completeness tests (`tests/live-session/tai-persona-registry.tsx`, `tests/exact-models/v6884-integration-gaps.ts`), and the Accounts and Abilities composition tests. Never the quick lane in the container; the CI Mac is the lane. A push cancels this branch's queued or running CI run, so push the next gate only after the last run has finished. A paperwork commit on top carries `[skip ci]`; push a code commit by its SHA so CI runs on it.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract
