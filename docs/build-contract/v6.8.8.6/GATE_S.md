# v6.8.8.6 session 4 — Gate S: five carries from session 3

Base: `14e4520b`. Branch `claude/exciting-lovelace-bouhrn`. Pushed `[skip ci]` at `6b2ec3f0`. Built and checked on Linux; nothing here is owner-Mac acceptance. The Swift change (`BargeIn.swift`) was not compiled here; the CI Mac compiles it first.

## What the kickoff asked

Five small carries: S1 give Smart Turn time to score; S2 a hold is never silence and "keep going" is not a hold; S3 stop the trip keyword rule choosing the Hands projection; S4 one proposal per issue; S5 a word that does not fit ("flours" heard as "flowers").

## What was found, and what was built

**S1. The wait.** Ty's turn-1 on `14e4520b` asked Smart Turn 9 times: 3 scored, 5 timed out. The scorer answered in 80 to 104 ms and the wait was 100 ms. `SMART_TURN_WAIT_MS` is now 250 (`scripts/smart-turn.mjs`) and `BargeIn.smartTurnWaitMs` is 250 (`scripts/tai-native/Voice/BargeIn.swift`). That is about 2.4 times the slowest answer measured (104 ms). The wait only raises the worst case for a close; an answer that still comes late is counted as `smartTurn.lateAnswers`, as before.

**S2. Why "keep going" read as a hold.** The request field's "hold" description (`src/utils/tai/router/intents.ts`) read "he asks her to wait or has not finished". "Keep going, please" fits "has not finished". The fix is in the description, with no phrase list: hold is now only "asks her to wait and not answer yet"; "asking her to go on, carry on or say more is never a hold"; resume covers going on "after she offered to say more".

A hold is no longer silence. `src/utils/tai/floor/holdLine.ts` has Apple on device write a word or two of hers, bounded at 1.5 s, said once. If it is not said, the outcome is a code on `route.holdLine`: `not-written`, `already-said`, `unsettled` or `no-voice`. The hybrid brain says it and still joins his next words (`appleSpeechAdapter` `continuesTurn`: a held turn that was audible continues within `LATE_JOIN_MS` of its spoken end).

Dataset: `routing-accuracy.json` gained `requestSamples` q01 "Keep going.", q02 "Yes please, go on.", q03 "Hang on, wait. Let me think about how to put this." route-1 prints `request: N/3`. The live variant (floor 47 of 61) is unchanged. Ty runs route-1 in the morning; it was not run here.

**S3. The trip keyword.** `src/utils/tai/hands/taskContext.ts` no longer chooses by regex. `handsTaskOpen()` is true for a live Hands task or a native execution. A task kept only in storage is not projected (question 3). `v687-trip-preparation` is pinned and passes.

**S4. Two proposals for one issue.** The same issue came back as two proposals when the evidence was two commits. A legacy `addressed:#N@sha` subject is now `issue:#N` (`src/utils/tai/analyst/finding.ts` `mergeEvidence`; `store.ts` `writeFinding` merges, `foldSameSubject` folds old pairs on load). Newer evidence goes first; the older proposals' ids are dismissed into the newest.

**S5. A word that does not fit.** One general line, `HEARD_WORD_LINE`, is said once, in the apple-native speech fact (`persona.ts`): his words reach her through speech recognition; when a word makes the sentence odd and a word that sounds the same fits, take the fitting word and say which. No word list, no new routing field. The realtime brains (grok-realtime, gemini-live) and rehearsal do not get it.

The query step (`freshQuery`) is pure code and calls no model. Making it rewrite a misheard word would add an Apple call, about 1 to 2 s per lookup. The cheaper path was taken: the answering brain is told and the query stays raw (question 5).

Fixed-instruction characters, before and after:

| Brain | Before | After |
|---|---|---|
| Qwen | 1,310 | 1,427 |
| apple-intelligence | 630 | 747 |
| qwen-apple-hybrid | 1,310 | 1,427 |
| apple-cloud | 1,436 | 1,553 |
| macgpt | 1,447 | 1,564 |
| grok-realtime | 1,390 | 1,390 |
| gemini-live | 1,385 | 1,385 |
| rehearsal | 1,218 | 1,218 |

The growth is 117 characters on each brain that hears him by speech recognition. The prompt-layers bound was raised from 3200/3600 to 3300/3700 (question 9), the same kind of change session 3 made.

Also changed: `src/utils/instructions/registry.ts` has entries for `floor/holdLine.ts` and `scripts/probe/probes/route1.mjs`. The test agent found both missing (`tai-persona-registry` proof `v685.m2.every_instruction_site_registered` failed); the builder added them in the same commit.

## Tests

- New: `tests/live-session/v6886-s4-gate-s.ts`, 12 proofs, all pass, registered in `src/utils/bench/suites.ts`. It covers the hold line (written, not written three ways, a writer that never resolves, already said, unsettled, no voice, abort), the hybrid brain's hold, the request field's text, `continuesTurn`, S3 (no live task adds nothing, including a task only in storage; a live Hands task adds), S4 (`aboutOf`, `mergeEvidence`, `writeFinding`, `foldSameSubject`) and S5 (`HEARD_WORD_LINE` for apple and qwen, not for grok-realtime).
- Node: `scripts/smart-turn.test.mjs` 11/11, `scripts/probe/route-1.test.mjs` 10/10, talk-1 11/11, turn-1 16/16, pickup-say 7/7.
- Passing and unchanged: `v687-trip-preparation`, `v6886-s3-gate-c-conversation`, `v6882-verify-fixes`, `v6884-host-waits`, `v6883-corrective-g4`, `v6882-after-b`, `v6884-turn-taking`, `v6872-eval-datasets`, `v6865-privacy-follows-data`, `v6886-s3-gate-n-notify`, `v6862-persona-truth`, `v6883-gate-e`, `v6882-gate-f`, `v6882-gate-b`, `v6873-source-pills`, and the analyst importers.
- Rule 19 rewrites (rows in `docs/TEST_DISPOSITION.md`): `tests/live-session/v6874-prompt-layers.ts` (bounds 3200/3600 to 3300/3700; the line pushed fixed to 3203 and fixed plus slow to 3643, and three proofs failed before); `scripts/probe/route-1.test.mjs` (new request-sample case; the run case pinned exactly 610 decisions, now 610 plus 6 request calls, 616).
- `npx tsc -b` clean; `node scripts/preflight.mjs` passes.

## Not built or not verified

- The hold itself (250 ms wait, the spoken hold line) has run nowhere yet. `BargeIn.swift` compiles first on the CI Mac; turn-1 on Ty's Mac is the check.
- route-1 was not run: it needs Apple on device. The request samples (`request: N/3`) and the 47 of 61 floor are read on Ty's Mac.
- The bread and flours question is checked by Ty in a spoken conversation. The test proves the line reaches the brains, not that she picks "flours".
- A task kept only in storage is not projected. A Hands task that exists only on disk and is resumed later therefore adds nothing until it is live again.

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 1 | Smart Turn wait 250 ms? | 250 ms (2.4 times the slowest measured answer) |
| 2 | Who writes the hold line, and how long may it take? | Apple on device, 1.5 s; silent (coded) if not written |
| 3 | Should a Hands task kept only in storage be projected? | No: only a live task or native execution |
| 5 | Rewrite the lookup query for a misheard word? | No: the query stays raw, the answering brain is told (saves 1 to 2 s a lookup) |
| 9 | Prompt-layer growth bound raised 3200/3600 to 3300/3700? | Raised |
