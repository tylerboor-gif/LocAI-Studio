# v6.8.8.6 "Errand": session 3 built, waiting on Ty (NOT RELEASED)

## Ty's steps (about 22 minutes in all; $0; about 9 private-cloud calls)

1. **Pull and restart (about 4 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. **No `npm install`**: `package.json` and `package-lock.json` are unchanged; Smart Turn uses the `onnxruntime-node` and `@huggingface/transformers` already installed, and the model you installed on 11-30 with `npm run turn:setup`. Quit LocAI and start it again with `npm run dev`. LocAI Voice and LocAI Senses rebuild on start (both changed). If TIA settings > Voice > "Ending your turn" says the model is not installed, run `npm run turn:setup` once and start a new conversation.
2. **turn-1 with Smart Turn on (about 6 min; $0; about 6 private-cloud calls).** Change no setting first: "Wait if I sound unfinished" is on by default, and your calibration is as you left it. At your normal gain:
   ```bash
   npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
   ```
   This is the "after". It now also prints how many closes Smart Turn scored and held, how each hold ended, and the scorer's memory (`loadRssMb`) and warm-up time.
3. **One spoken conversation (about 4 min; $0; about 3 private-cloud calls).** Ask her something with a long answer. Interrupt her mid-sentence. Ask a follow-up about what she was saying. Then say "continue where you stopped": she goes on from the sentence you cut, not from the start.
4. **A reminder a few minutes out (about 6 min, mostly waiting; $0; 0 private-cloud calls).** Say "Remind me to stretch in 5 minutes" and approve the review card. Close LocAI's tab. When the notification from LocAI Senses comes, click it: LocAI opens on Today.
5. **Look at Today (about 2 min; $0; 0 private-cloud calls).**
   - The header's four readouts: Next up, Needs you, TIA is doing, Since you last looked.
   - Needs you is one list with Yours, Suggestion and Idea chips; each item appears once.
   - TIA is working on shows her loops and jobs, each with its controls.
   - Your day and Closed this week.
   - TIA Activity has a row for the notification you clicked.

## Questions for Ty

Each gate report lists its own, with the default the build took: [GATE_T](docs/build-contract/v6.8.8.6/GATE_T.md), [GATE_N](docs/build-contract/v6.8.8.6/GATE_N.md), [GATE_C](docs/build-contract/v6.8.8.6/GATE_C.md). Earlier sessions: [GATE_H](docs/build-contract/v6.8.8.6/GATE_H.md), [GATE_A](docs/build-contract/v6.8.8.6/GATE_A.md), [GATE_B](docs/build-contract/v6.8.8.6/GATE_B.md), [GATE_2B](docs/build-contract/v6.8.8.6/GATE_2B.md).

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939`. Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md); session 3's kickoff: [SESSION_3](docs/build-contract/v6.8.8.6/SESSION_3.md).
- Session 3 built Gates T (Today from the locked mock-up), N (timing carries: notification clicks open Today, backups withdrawn, notifications on TIA Activity) and C (Smart Turn in the close, conversation and voice). Gate by gate, and the CI Mac's run: [BUILD_STATE](BUILD_STATE.md).

## Carried

- From v6.8.8.5: [CLOSEOUT](docs/build-contract/v6.8.8.5/CLOSEOUT.md), "Carried". The plan places them by session.
- From session 2B: `memory/handoverNote.ts` `IN_PROGRESS_CATEGORIES` treats every commitment as in progress (GATE_2B, item 5); `changePitch` assumes a lesson has `fields` (GATE_2B, item 1).
- From session 3: the proposals in GATE_C not built (shorter close delays once turn-1 records Smart Turn; the native next-turn settle reopening instead; host lines held on unsettled turns; the Hands relevance regex replaced by the typed decision).

## Continue here

- Session 4 (memory and sleep) is a new session with its own kickoff. Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.5/docs/build-contract
