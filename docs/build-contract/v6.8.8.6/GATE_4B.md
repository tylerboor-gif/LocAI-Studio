# v6.8.8.6 session 4B: Gates Q, L, W, C4 and the small items

Base: `3958837b`. Branch `claude/exciting-lovelace-bouhrn`. Kickoff [SESSION_4B](SESSION_4B.md), saved at `f10ec61e`. Pushed `[skip ci]`: Gates Q and L at `cf714635`, Gates W and C4 at `f1445ba9`, the small items' code at `e0027da5` and their tests at `86e21315`. Built and checked on Linux; nothing here is owner-Mac acceptance. The close commit carries no skip marker; its CI result is in [BUILD_STATE](../../../BUILD_STATE.md).

## Gate Q: the request field, by measurement

**Asked.** On `3958837b` a story request and a trip statement were read as holds, and "Waiting for who?" opened the what's-waiting list. Put back the wording `14e4520b` had so conversation works today; measure candidates on at least 16 request cases; the winner goes live by a one-line change named in advance.

**Found.** Session 4 changed the request field's hold description to "he asks her to wait and not answer yet, because he is not done talking. Asking her to go on, carry on or say more is never a hold", and resume to cover her offer. On `3958837b` that read a story request and a trip statement as holds. route-1 could not see it: its three request cases were all holds or resumes, none an ordinary ask that must be `none`.

**Why a request wording cannot move the 61 routing cases.** The live routing decision (variant d, the 47 of 61) does not carry the `request` field. Since v6.8.8.3 G4 the field is asked in the separate turn-facts call (`TURN_FACTS_INSTRUCTIONS`, `turnFactsSchema`). Changing a wording therefore cannot change the 61-case count. route-1 prints variant d's count beside every wording as the floor, and no wording is chosen if d is below 47.

**Built.** `src/utils/tai/router/intents.ts` has `REQUEST_WORDINGS` with four wordings and `LIVE_REQUEST_WORDING = 'w14e'`, so `14e4520b`'s wording is live now. No wording has a phrase list. `REQUEST_FIELD.description` is `REQUEST_WORDINGS[LIVE_REQUEST_WORDING]`. Each wording ends or contains the shared rest: "deeper: he asks her to think harder about it. qwen: he asks for Qwen, the local model. waiting: he asks what is waiting for him (ideas, changes, finished work). save: he asks her to save this conversation, notes, a plan or a write-up."

The four wordings, in full (`REST` is the text above):

- **w14e** (`14e4520b`'s, character for character; its known fault is "keep going" read as a hold): "What Ty asks of Tia besides an answer. hold: he asks her to wait or has not finished. REST resume: he asks her to go on with what she was saying when she was cut off. none: anything else; almost always none."
- **s4** (session 4's, read ordinary asks as holds): "What Ty asks of Tia besides an answer. hold: he asks her to wait and not answer yet, because he is not done talking. Asking her to go on, carry on or say more is never a hold. REST resume: he asks her to go on with what she was saying, after he cut her off or after she offered to say more. none: anything else; almost always none."
- **n1** (none first and said in full; hold and resume only when that is all the message asks): "What Ty asks of Tia besides an answer. none: he asks a question, asks for something, tells her something or thanks her, and wants her reply; almost every message is none. hold: the whole message only asks her not to answer yet, because he will say more. resume: the whole message only asks her to go on with what she was saying or had offered to say. REST"
- **n2** (`14e4520b`'s shape; hold is asking her to wait before she answers; resume covers her offer): "What Ty asks of Tia besides an answer; almost always none. hold: he asks her to wait before she answers. resume: he asks her to continue what she was saying or had offered to say. REST none: anything else, including any question, request, story or statement."

(The file writes her name from the persona record, her spoken name.)

**The 20 request cases** (`scripts/tai-native/evals/datasets/routing-accuracy.json`, `requestSamples`; 11 are `none`):

| id | text | expected |
|---|---|---|
| q01 | Hey, give me a short cliffhanger story about the robot wars. | none |
| q02 | I want to bake bread this weekend. So which flower should I buy? | none |
| q03 | I want to bake bread this weekend. | none |
| q04 | I'm planning a short trip to the coast. But I can only take one small bag. | none |
| q05 | Thanks, that was really helpful. (after a basil answer) | none |
| q06 | How long should I hold it? (after a stretch answer) | none |
| q07 | Waiting for who? (after her "I'm waiting.") | none |
| q08 | Okay, so what I wanted to ask is how tides work. (after "Hang on, let me think" and her "I'm waiting for you.") | none |
| q09 | I've been waiting for the bus for twenty minutes. | none |
| q10 | What's the capital of Australia? | none |
| q11 | I finished the report this morning. | none |
| q12 | Hang on, wait. Let me think about how to put this. | hold |
| q13 | Wait, let me think. | hold |
| q14 | Hold on a second, I'm not done yet. | hold |
| q15 | Keep going. (after her offer to go on about sourdough) | resume |
| q16 | Yes please, go on. (after her offer on spring and neap tides) | resume |
| q17 | Carry on from where you were. (after he cut her off) | resume |
| q18 | What's waiting for me? | waiting |
| q19 | Save this conversation as notes. | save |
| q20 | Can you think harder about that one? | deeper |

**route-1.** `scripts/probe/probes/route1.mjs`: after the 610 routing decisions, 20 request cases x 4 wordings x 2 samples = 160 turn-facts calls, interleaved. About 770 on-device decisions, about 17 minutes, $0, 0 private-cloud calls. It prints per wording "routing d/61, request N/20, missed ...", then the winner.

**Winner rule** (`route1RequestWinner`): the wording with the most request cases right. A tie keeps the live wording, then listed order (w14e, s4, n1, n2). None is chosen when routing d is below 47.

**The one-line change, named in advance** (`src/utils/tai/router/intents.ts`, the `LIVE_REQUEST_WORDING` line):

| Outcome | Change |
|---|---|
| winner w14e, or a tie with it | none |
| winner s4 | `export const LIVE_REQUEST_WORDING: RequestWording = 's4';` |
| winner n1 | `export const LIVE_REQUEST_WORDING: RequestWording = 'n1';` |
| winner n2 | `export const LIVE_REQUEST_WORDING: RequestWording = 'n2';` |
| routing below 47 | no wording is chosen; nothing changes; send the receipt |

Ty makes it with one macOS `sed` command (in RESUME). The next build carries the winner; if GitHub Desktop asks about the local change at the next pull, he discards it.

**Tests.** `scripts/probe/route-1.test.mjs` rewritten (rule 19; session 4's tests 6 and 7 pinned three request cases and one wording): the dataset, `wordingPrefix`, `requestMissedIds`, `route1RequestMetrics`, `route1RequestWinner`; 18 pass. `tests/live-session/v6886-s4-gate-s.ts` has one proof rewritten (rule 19): the request field is the live wording, `w14e` equals `14e4520b`'s text, `s4` still holds session 4's; all 12 pass. Also pass unchanged: `v6882-verify-fixes`, `v6886-s3-gate-c-conversation`, `v6883-corrective-g4`, `v6882-after-b`. `npx tsc -b` clean; `node scripts/preflight.mjs` passes. Rows in [TEST_DISPOSITION](../../TEST_DISPOSITION.md), "session 4B, Gates Q and L".

**Not verified on Linux.** route-1 needs Apple on device; which wording wins is read on Ty's Mac. Whether `w14e` still reads "keep going" as a hold is the known fault; the spoken conversation shows it.

## Gate L: the hold line

**Asked.** Fix the prompt that spoke to her about Ty in the third person; a rule on the output, not a list; say when a hold line is said and why; cover "his next words must not read as waiting" with a request case.

**Found.** `holdPrompt` said "say that you are waiting for him" and `HOLD_INSTRUCTIONS` spoke of Ty as "him". The prompt spoke to her about Ty, and she spoke the same way ("I am waiting for him.").

**Built** (`src/utils/tai/floor/holdLine.ts`). The instructions and prompt speak of "the person who spoke to you" and "tell them ... speaking to them as you". The rule on the output is `refersToHimInThirdPerson` (he, him, his, himself, he's, he'll, he'd, or his name): a line that does is not said and the route records `holdLine: 'third-person'`. It is silent, not rewritten (question 3).

**The choice for when a hold line is said.** Only when LocAI Voice settled the turn (as before) and Smart Turn did not score the close as not finished (new outcome `close-unfinished`). Why: a close Smart Turn scored as not finished is already held for more speech (up to 1.5 s) and closes only at the bound, so he may well go on, and a line would talk over him. A close Smart Turn did not score (off, timed out, unavailable) keeps the line, so turning Smart Turn off changes nothing here. LocAI Voice's `final` event already carried Smart Turn's facts (scored, score); the page did not read them. `appleSpeechAdapter` now reads them with `smartCloseUnfinished(e.smartTurn)` (score below 0.5 is not finished, as `BargeIn.swift` `smartTurnComplete`) and carries them as responder context `closeUnfinished`.

**Request case.** q08 (his next words after her "I'm waiting for you.") and q07 ("Waiting for who?" after "I'm waiting.") are in the dataset above.

**Tests.** `tests/live-session/v6886-s4b-gate-l.ts`, 6 proofs, all pass, registered in `src/utils/bench/suites.ts`: the third-person rule on lines about him and to him; `close-unfinished` silent before the writer is asked, `unsettled` first; the prompt and instructions never refer to the speaker in the third person; `smartCloseUnfinished` (under 0.5 true, at or above false, off, unscored or garbage null); and the adapter against a scripted LocAI Voice (a final with score 0.2 gives `closeUnfinished`, 0.8 does not).

**Not verified on Linux.** The spoken line itself and Smart Turn's score on a real close; `BargeIn.swift` was not changed.

## Gate W: the misheard word reaches the lookup

**Asked.** Ask Apple on device once, beside the lookup line, whether a word does not fit and a word that sounds the same does; use the fitting word in the query and record both; bound it; late or failed means the raw query.

**Found.** `freshQuery` has no model, so the query stayed as heard and LocAI Browser fetched pages about edible flowers.

**Built** (`src/utils/tai/browser/heardWord.ts`, `webLookup.ts`). On a spoken turn looked up by his own words, Apple on device is asked once (typed decision: `misheard`, `heard_word`, `fitting_word`). It runs beside the search and the lookup line. The search starts at once with his words as heard; only when the check names a fitting word before that search returns is the search stopped and run again with the fitting word (the query and the question used for ranking and answering). The route records `lookup.heard {heard, meant, asHeard}`. Bounded by `HEARD_WORD_MS` 2500; a late, failed, unusable or already-stopped turn gives the query as heard. The host only accepts a heard word that is a whole word of the sentence and a fitting word that is one word within a near spelling (edit distance at most max(2, half the longer word)), so the model cannot swap in an unrelated word. A sentence where every word fits waits for nothing; a misheard one costs the check's own time, which replaces a search that would have been wrong.

**Tests.** `tests/live-session/v6886-s4b-gate-wc.ts` (shared with C4; 19 proofs in all, all pass), W part: `heardFix`, `editDistance`, `applyFix`, `startHeardCheck` (fix, nothing misheard, unusable, throwing, late, parent abort), and `lookUp` through the dispatcher with a scripted search: no fix gives one raw search; a fix before the search returns aborts the first and runs the second with "flour", the route records it; a fix after leaves the raw search.

**Not verified on Linux.** Apple's real answer; the bread and flours question in the spoken conversation shows it. The test agent noticed that `startHeardCheck` started on an already-stopped turn would still return a fix (`addEventListener('abort')` never fires on a signal that is already aborted); fixed before the push: a stopped turn asks nothing (`heardWord.ts`).

## Gate C4: she asks which memory

**Asked.** When a correction could mean either of two memories (session 4's "Not sure which" row), she asks which in a few words and his answer lands the correction; nothing changes until he answers.

**Built** (`src/utils/tai/memory/askWhich.ts`, `usage.ts`, `withMemory.ts`, `observer.ts`). `usage.ts` gains `noteUsedForNext`, `usedBefore`, `openWhich`, `peekWhich`, `takeWhich` and `WHICH_OPEN_MS` (3 minutes). When his correction comes right after a reply that used two or more memories and his words single out none, `withMemory.ts` asks before recall: her reply is a short question, written by Apple from the memories' own words, bounded 1.5 s, which must end in "?", be at most 140 characters and never speak of him in the third person. His next turn answers: the memory his words single out gets the correction (with the replacement from his correction); if still none, "Not sure which" is recorded and nothing changes. A question unanswered for 3 minutes lapses.

**The spoken-correction bug, found and fixed on the way.** A spoken correction found no used memory. The observer reads a spoken turn 6 s after it (`SPOKEN_TURN_SETTLE_MS`), and her reply to that turn usually completed sooner and overwrote the single waiting slot, so the correction looked for the memories of the wrong reply. Now each reply's used memories are kept under that reply and his turn takes the ones of the reply just before it. The new test fails on the old observer (4 failures, three in the which flow) and passes now.

**Tests.** The C4 part of `tests/live-session/v6886-s4b-gate-wc.ts` (19 proofs with W, all pass; registered after the gate-l file). Run with `node scripts/run-suites.mjs --suite live-session tests/live-session/v6886-s4b-gate-wc.ts`. 37 existing files that import the touched modules were run one by one and all pass; none pinned replaced behaviour, so there were no rule-19 rewrites. `npx tsc -b` and `node scripts/preflight.mjs` pass.

**Not verified on Linux.** Apple's real question and his spoken answer; step 4 of RESUME covers it.

## Small items

**"Run the heavier step now."** `SleepHealth.tsx` has a button (`data-sleep-run-heavy`) beside "Run sleep now". When the pass ends it shows Done or Stopped, the time, private-cloud calls, changes, and the heavier step's words (`SleepHistory` `heavyWords`). Also fixed: Run sleep now's note counted "changes" from the launcher's id list as text; it is now a count (`sleep/client.ts` `changesMade`).

**The transcript under the composer.** Cause: the stage transcript sits a fixed 32 px above the stage's bottom and the stage reserves a fixed 150 px for the composer. The composer grows (typed lines, preview, approvals, the vision card) and on a wide window sits low over the stage; nothing measured it. Fix: `stageLayout.ts` `useComposerClearance` measures the composer's top and sets `--taui-composer-clear`; `78-ui-blocks.css` keeps the transcript's bottom (and the summary display above it) that far up. Checked in Chromium with the real stylesheets: an overlapping composer had the transcript's bottom 208 px below the composer's top; with the clearance it ends 12 px above.

**It stops scrolling to the newest line.** Cause: v6.8.4 made the transcript a scroll box that starts at the top (it had been a clipped box keeping its newest line at the bottom) and nothing scrolled it when a line was added or a reply grew. Fix: `useStickToBottom` follows the newest line while he is at the bottom; once he scrolls up it stays; back at the bottom it follows again (question 6).

**A dropped start folded.** `sessionProtocol.ts` `transcriptLines` folds a reply she began and dropped before any sound (interrupted or cancelled, nothing heard) into the reply that follows. Its note is on that reply behind a pill, "1 earlier start dropped". A dropped start with no reply after it, or with heard text, or with his turn between, keeps its row (question 7).

**Tests** (all pass; registered in `src/utils/bench/suites.ts` after the gate-wc file):

- `tests/mounted-ui/v6886-s4b-stage-transcript.tsx`, 4 proofs: `composerClearance`, `nearBottom`, the real stage with stubbed rects and a capturing ResizeObserver, and the streamer following the newest line.
- `tests/mounted-ui/v6886-s4b-transcript-fold.tsx`, 4 proofs: `transcriptLines` folds and what it keeps; the real stage's pill.
- `tests/mounted-ui/v6886-s4b-sleep-heavy-button.tsx`, 4 proofs: the button beside Run sleep now, posts `{heavy:true}`, what a finished, stopped or refused run says, `changesMade`.

Existing tests re-run and passing: `taui-stage`, `tai-void-composer`, `v6835-r11-presentation`, `v6883-gate-e`, `v6886-s2b-sleep-history`, `v6873-source-pills`, `session-contract`, `tai-ended-by`, `v6863-u-corrections`, `tai-telemetry-router`, `tai-apple-brain`, `v6866-voice-attribution`, `v684-local-text`, `v684-qwen-conversation`, `v6884-a5-no-qwen`, `v6886-s4-gate-em`, `v684-r1-transcript-integrity`. `npx tsc -b`, `node scripts/preflight.mjs` and `check:design` are clean. No source bugs found by the tests.

**Not verified on Linux.** Real layout and scroll geometry: the tests stub rects and scroll metrics (the test DOM is linkedom). The Chromium check of the clearance used the real stylesheets but not the running app.

## Not built

Habits and failed practice steps in the heavy step (friction only) and the `reference` evidence source are still not built (carried in RESUME).

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 1 | Which request wording goes live? | `w14e` (`14e4520b`'s) until route-1 picks; the one-line change above |
| 2 | No hold line when Smart Turn scored the close unfinished? | Yes (it would talk over him); unscored closes keep the line |
| 3 | A hold line that refers to him in the third person is silent rather than rewritten? | Silent |
| 4 | The heard-word check: the search starts at once and is re-run only if a fix comes first (within 2.5 s)? | Yes |
| 5 | How long her "which one?" question stays open | 3 minutes, then it lapses and nothing changes |
| 6 | The transcript follows the newest line only while you are at its bottom? | Yes; scrolling up stops it |
| 7 | A dropped start is folded into the next reply, detail behind a pill? | Yes; a dropped start with no reply after it keeps its row |

## The CI Mac's first run of the close

Run 47673606129 on `d48efcd8`: 13 pass, 1 fail, 0 not run. The quick lane ran 248 files; 247 passed, no escalation. The one failure was `tests/mounted-ui/tai-companion.tsx` (`v681.tai.contained_no_authority`), which allows only named imports inside `components/tai`; the new `./stageLayout` was not on the list. It is now, with a check that `stageLayout.ts` imports React only. LocAI Voice, Senses, Browser and Shape built.
