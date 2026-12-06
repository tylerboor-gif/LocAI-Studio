# v6.8.8.6 session 4 — Gate D: her learning rests on true evidence

Base: `6b2ec3f0` (Gate S). Branch `claude/exciting-lovelace-bouhrn`. Pushed `[skip ci]` at `c2bdc3f6`, together with Gates E and M. Built and checked on Linux; nothing here is owner-Mac acceptance.

**Why one push.** Gates D, E and M went up in one commit. The three share `scripts/tai-store/sleep.mjs` (30 hunks, interleaved: Gate D's pending and unavailable handling and Gate E's heavy step sit in the same functions) and `scripts/tai-store/memory.mjs`. Splitting by hunk risked a commit that did not run. Each gate keeps its own report: [GATE_E](GATE_E.md), [GATE_M](GATE_M.md).

## What the kickoff asked

"Map each first; say in GATE_D.md what you found, then fix." D1 to D7: one measure of "the reply used this memory"; credit keyed by session and turn; a correction lands on the memory he named; unavailable is not wrong; an interrupted call is not a rejection; a habit needs two conversations; recall (a score-0 action record, and the memory skills n1, n2, r4, r5, n7).

## What the map found, and what was built

**D1. One measure.** The map found two. Live (`src/utils/tai/memory/usage.ts` `usedMemories`) counts content words longer than 2 letters, with a stop list, and calls a memory used at 2 shared words or 40% of the memory's. Sleep (`scripts/tai-store/sleepLearn.mjs` `recallFit`) counted words longer than 3 letters with no stop list, and its comment said "the same measure the page uses". It was not. A third place, `sleep.mjs` `demote-corrected`, did no word matching: any turn with a correction blamed every memory supplied to it, used or not.
Built: `scripts/tai-store/memoryUse.mjs` (`memoryWords`, `replyUsed`, `usedItems`, `correctionTarget`) with a `.d.mts`, imported by `usage.ts`, `recallFit` and `demote-corrected` (now blames only a supplied memory the reply used). `tia` was added to its stop words (question 10).

**D2. Credit by turn.** The map found `usage.ts` kept one module-level recall slot, not keyed by turn. A recall that gave up at its wait (500 ms) kept running and set the slot after its turn closed; the next reply could be judged against memories it never saw. The store's `reinforce` had no dedupe, so one turn could reinforce one memory twice.
Built: recall is kept per turn (a map plus a closed set); a recall that arrives after its turn closed is dropped. Credit is keyed `<turn>@<session>` in the learned log (`memory.mjs` `creditRef`), and a memory is reinforced at most once per turn of one conversation. The observer, `client.ts` and `withMemory.ts` pass the session id.

**D3. A correction lands on the memory he named.** The map found the target was the first used memory (`open[0]`); the others got no reinforcement and no correction. Built: `correctionTarget` picks the used memory sharing the most words with his correction, uniquely. When it is not clear, an `unclear` learned row is written (the memory panel reads "Not sure which") and nothing changes. She does not ask aloud (question 4).

**D4. Unavailable is not wrong.** The map found a `decide` call that threw returned null and counted as a miss in `replayVariations` and `replayLesson`. Built: `sleepLearn.mjs` `UNAVAILABLE`; both return pending with the reason `check-unavailable`. A pending verdict is not remembered as tried, `learnHabits` treats an unavailable judge as waiting, and an unrun baseline is never cached. Only a check that ran and disagreed counts against a candidate.

**D5. An interrupted call is not a rejection.** The map found `learnHabits` wrapped every Apple call in `.catch(() => null)`, which swallowed a conversation's abort; `fail()` then wrote `tried[...]` and the habit was rejected until newer evidence. Built: aborts rethrow; `if (signal?.aborted) break;` after the dream test; no `rejected` row and no `tried` entry for a cut-off call.

**D6. Two conversations.** The map found `dreamTest` kept a habit when `pairs > 0` and it won more than half. Built: `HABIT_MIN_CONVERSATIONS` (2). `dreamTest` counts distinct session ids among the judged pairs and keeps only with at least 2; sources are spread round-robin across conversations.

**D7. Recall.**
- Why a score-0 item was recalled. The store never returns a score 0 for an ordinary hit (embedding above 0.2, keyword above 0, recent 1). The 0 came from the client: `withMemory.ts` `recallScores` defaults any id with no score to 0, and action records (`action:<id>`, from `recordedActionLines`) have ids but no scores. Open action records also rode along for 7 days. In `tai-mxbacz3g-sr88zx` the one recalled item was such a record.
- Built: `route.memory` counts action records apart (`actionRecords`). An open action record rides along on its own only within 24 hours (`ACTION_RECORD_OPEN_MS`); after that only when the ask names it (question 6). The recall waits were not changed.
- The memory skills n1, n2, r4, r5 and n7. The commits of 11-28 and 11-29 that touch memory are `a019a6be` (11-28, corrective G3), `2a70387f` (G2b, migrations; not recall) and the merge `e5e1c1b8` (11-29, the first Mac check-up with all of it, matching "missed since 11-29"). `a019a6be` changed `NOTICE_INSTRUCTIONS`: it added a worked example ("Ty works fast and chaotically and wants help with his computer.") and "one distilled fact or preference", and made `judgeProposal` refuse a proposal that does not open with "Ty", has a quote mark or has fewer than 2 content words. The likely causes: the example and the framing push Apple's small model to keep and restate passing remarks (n1, n2, n7), and the refusals drop a distilled paraphrase that recall's keyword search then cannot match (r4, r5).
- Built: `NOTICE_INSTRUCTIONS` rewritten with no worked example, all six kinds named, and small talk, greetings, one-off requests and passing remarks named as not worth keeping (713 characters; about 459 before `a019a6be`). G3's refusals in `judgeProposal` stand.

**The memory-skill fix cannot be verified on Linux.** Off the Mac the scripted fixture decides, so these five cases pass whatever the wording is. Ty's full check-up on his Mac (Check-up › Workbench) verifies n1, n2, r4, r5 and n7. If they still miss, the next read is the stored noticing row's refusal counts (`not-distilled`, `fragment`) after a check-up.

## Tests

- New: `tests/live-session/v6886-s4-gate-d.ts`, 9 proofs, pass, registered in `src/utils/bench/suites.ts`; `scripts/tai-store/gate-d-evidence.test.mjs`, 16 tests, pass.
- Rule 19 rewrites (rows in `docs/TEST_DISPOSITION.md`): `gate-e-sleep.test.mjs` (23/23: an error is now pending 2; dream-test sources carry two session ids); `sleepLearn.test.mjs` (28/28: a failing decide is pending, `check-unavailable`); `sleep.test.mjs` (18/18: corrected turns carry the reply; an unused but supplied memory is not blamed); `noticer-g3.test.mjs` (7/7: no longer pins "distilled" or the worked example); `v6873-memory-tiers.ts` and `v688-gate-m2-recall.ts` (session id and turn ids in the observer spies); `v6886-s2-gate-a-records.ts` (the open record put 2 hours, not 24 hours, before the clock: at exactly a day old the result depended on elapsed milliseconds).
- Also run and passing: `gate-e-memory` 12, `recall-week` 7, `noticer-c4` 5, `noticer-owed` 6, `noticer-title` 4, `noticer-unsure` 6, `g0Diagnostics` 13, `tai-native/evals` 18, `probe/sleep-1` 10, `probe/g0` 18, `probe/pickup-memory` 4, `sleepPractice` 12, `sleepDream` 9, `migrations-twice` 4; 55 TypeScript test files that import the memory code.
- While Gate D's tests ran, `sleep-g0.test.mjs` (15/2) and `sleep-learn-pass.test.mjs` (17/3) failed. Both had passed before Gate E's `heavyStep` appeared in `sleep.mjs`; they started their clock at 02:00, inside the heavy window. They were rewritten in Gate E (see [GATE_E](GATE_E.md)); 37/37 pass. `tai-persona-registry` failed for the unregistered `sleepHeavy.mjs`; Gate E registered it.
- One note, not a bug: a known or core memory is not reinforced at all (`reinforce()` returns early), so "credited once per turn and session" shows on noticed memories only; the test uses noticed ones. A quiet sleep pass (no turn newer than the last mined) learns nothing, by design.
- `npx tsc -b` clean; `node scripts/preflight.mjs` passes.

## Not built or not verified

- n1, n2, r4, r5, n7: not verifiable on Linux (above).
- She does not ask aloud which memory he meant; the unclear case is logged only.
- The recall waits and the action-record window were set by default, not measured on Ty's Mac.

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 4 | When a correction could mean two memories, should she ask aloud? | No: logged as "Not sure which", nothing changes |
| 6 | How long does an open action record ride along unasked? | 24 h; after that only when the ask names it |
| 7 | Noticer instructions rewritten without the worked example: keep? | Kept; his full check-up verifies n1, n2, r4, r5, n7 |
| 10 | `tia` added to the memory-use stop words? | Added |
