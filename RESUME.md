# v6.8.8.6 "Errand": closed in session 6B, corrected in 6C, waiting on Ty (NOT RELEASED)

## Ty's steps (one list; about 1 hour in all, plus about 1 hour on the CI VM for the grid; $0 unless you pay; about 41 private-cloud calls, plus a few in step 4)

Never type a SHA: each command fills it in. You edit no file. If a step shows something not written here, stop and send the output or a screenshot.

1. **Pull and restart (about 5 min; $0; 0 private-cloud calls).** GitHub Desktop: Fetch origin, then Pull origin on `claude/exciting-lovelace-bouhrn`. No `npm install` (`package.json` and `package-lock.json` changed only their version number). No Mac app rebuilds (no Swift changed). The header now reads v6.8.8.6.
   ```bash
   npm run dev
   ```
2. **turn-1 (about 5 min; $0; 0 calls).**
   ```bash
   npm run probe -- --stage turn-1 --sha $(git rev-parse HEAD)
   ```
3. **One full check-up, exported (about 15 min; $0; about 41 private-cloud calls).** TIA › Check-up, full, then export. Expect routing 47 of 61. Apple's identity 0 of 7 is expected (carried). A skill the private cloud did not answer now reads as one line, not scored, with each call's numbers. Send the export.
4. **One conversation (about 10 min; $0; a few private-cloud calls, one per search if she searches).** Ask two plain questions. Then say "Remind me to stretch in one minute.", wait for the minute to pass, and ask a third plain question: her reply starts with "Reminder: …" word for word, then her answer. Ask one more: no reminder and no "[[reminder]]". Then ask "I'm planning a short trip to the coast. But I can only take one small bag. So what are 3 items that I should pack first?": she answers, and no errand opens.
5. **On Today, then Checkpoint 1 on the practice site (about 8 min; $0; 0 calls).** On Today press "Cancel it" on the "coast" errand left from 12-07 and on the Chicago errand holding the 12-06 practice reservation. Press Start an errand and say "Book parking for my Chicago trip on the practice site, Central lot." Expect the plate card, the terms popover, "Yes", reserved. Say the sentence again: she says it is already reserved, and presses nothing. Then look at the card on Today: "Start an errand" shows whole; the description runs the card's width; Review and the second button sit in one row under the title; the status reads "Reserved on the practice site"; the booking line reads "Pressed once." with no id; the second button reads "Close this errand" with its line under it; the title starts with a capital; each source sits beside its value.
6. **Checkpoint 2 on ParkRDU, watching her browser (about 15 min; $0 unless you pay; 0 calls).** Press Start an errand first, then say "Book parking at RDU for my Chicago trip, Central lot." Answer each ask-first step yourself; sign in yourself in her window if asked; say no to any press worded as a final reservation unless you want it. At payment she stops: pay in her window or press Stop here. Send the receipts as before.
7. **The milestone grid (yours to dispatch; about 60 min on the CI VM; 0 calls).** On GitHub: Actions › "LocAI milestone full grid (manual only, NOT release)" › Run workflow. Branch `claude/exciting-lovelace-bouhrn`. sha: open pull request #125, Commits tab, the last commit, "Copy full SHA" (never typed). authorization: `AUTHORIZE_FULL_GRID`. runner: `locai-sandbox` (the CI VM must be on). Then Run workflow. Merging is yours.

## Questions for Ty

One table, each with its default, what it means in use and a scenario: [CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md), "Questions for Ty" (session 6C's are K-1 to K-6). Where you do not answer, the default stands.

## Status

- v6.8.8.6 "Errand" started 12-05 from `main` at `fbb8d939`. Branch `claude/exciting-lovelace-bouhrn`. Plan: [PLAN](docs/build-contract/v6.8.8.6/PLAN.md). Close report: [CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md). Gate by gate: [BUILD_STATE](BUILD_STATE.md).
- Closed in session 6B, corrected in session 6C (Gate K, [GATE_K6C](docs/build-contract/v6.8.8.6/GATE_K6C.md)). The green tip is `5776b87d`, run [47928438897](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/47928438897) (green; the quick lane reads ESCALATED E1, the version number, so the grid is yours). The pull request to `main` is #125.
- Nothing from 6C has run on your Mac. No Swift changed in 6C.

## Carried

Written out in [CLOSEOUT](docs/build-contract/v6.8.8.6/CLOSEOUT.md), "Carried to v6.8.8.7". In short: the check-up's w03 and t02; habits and failed practice steps in the heavier overnight step; the `reference` evidence source; Vision's table reading has no caller; a general question still needs the word "shelf"; `IN_PROGRESS_CATEGORIES` and `changePitch`; two session 3 proposals; turn-1's split sentence; the restricted-conversation yes/no word rule; `learner.ts`'s "remember" rule until a keep wording is live; the page-side echo rules stay by your ruling.

From 6C: identity (Apple's light seat 0 of 7 as a turn); "remember that…" kept in the turn; the noticer's r5 and n7; act-for-me without the pill; time to first sound (median 3,072 ms) and 6.6 s to "listening"; why the private cloud drops calls; the phrase rules in `nextConversation.ts` and `learner.ts`.

## Continue here

- Read `docs/HOUSE_RULES.md`, this file, then `docs/LocAI_CODEMAP.md`. Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.
- Before each push (rule 20): `npx tsc -b`, `node scripts/preflight.mjs`, and the tests you wrote or edited. Before the push meant to run CI: commit first, then `node scripts/preflight.mjs --runs-ci`. Never the quick lane in the container; the CI Mac is the lane.
- Ty pulls the branch in GitHub Desktop; never ask him to check out a commit. Probe commands use `$(git rev-parse HEAD)`, never a typed SHA.
- Sonnet and Opus split (rule 18): Sonnet runs tests, writes test files and paperwork, reads CI; the builder writes code.
- Older build folders: https://github.com/tylerboor-gif/LocAI-Studio/tree/archive/build-contracts-to-v6.8.8.6/docs/build-contract
