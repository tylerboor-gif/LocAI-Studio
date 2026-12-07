# v6.8.8.6 session 5B: Gate R, repairs

Base: `ee3c34dc`. Branch `claude/exciting-lovelace-bouhrn`. Kickoff [SESSION_5B](SESSION_5B.md). Code is `7d3b9907`; tests are `754a208c`; this report is in this commit. Built and checked on Linux; nothing here is owner-Mac acceptance. (The session-1 [GATE_R](https://github.com/tylerboor-gif/LocAI-Studio/blob/archive/build-contracts-to-v6.8.8.6/docs/build-contract/v6.8.8.6/GATE_R.md) is a different gate.)

"route-1" is the probe Ty runs on his Mac that asks Apple's on-device model the same questions many times and counts right answers. "LocAI Voice" is the Mac app that listens and plays her voice.

## R1: she hung up after five minutes

**Asked.** In Ty's run she stopped listening about five minutes in, in the middle of a conversation.

**Found.** LocAI Voice armed a deadline at the start of every live capture (`VoiceModule.swift`, `max(10, min(maxSeconds, 1800))`; the page asked for 300). At 301 s after `mic.started` it stopped with "timeout", even mid-conversation. The session then sat idle, so its record never got the launcher's readings: the transcript recorder only collected complete evidence on `session.stopped` or an error, so the evidence was marked incomplete, with no voice log and no commit.

**Built.** In Swift, a live capture (not ambient, not scribe) has no clock from its start. It has `idleLimitSeconds` (the command's `idleSeconds`, default 300, clamped 30 to 3600; the launcher's start passes it, clamped). Every recognizer result (his words), every speak or playAudio (her reply), every turn boundary and reply end re-arms it. When it runs out, LocAI Voice emits `listeningIdle` and stops with reason "idle". Ambient keeps its 30-minute clamp; scribe keeps its own cap. On the page, the Apple adapter sends `idleSeconds` (300) for a live capture. When the native side reports "idle", the adapter first says one line, "It's been quiet for 5 minutes, so I've stopped listening.", then emits `mic.stopped` with reason `idle`. The session controller stops the conversation on an idle `mic.stopped` with `ended {why: 'quiet', idleSec, line}`; the session keeps `ended`, the conversation shows the line, and Mini's line shows it. The transcript recorder now also collects complete evidence on any `mic.stopped` that is not a switch or an owner stop, so a finished conversation is kept whole however it ended.

**Tests.** `tests/live-session/v6886-s5b-gate-r-voice.ts`: 9 pass, 2 NOT RUN (the Swift simulation needs a Swift toolchain).

**Not verified on Linux.** The Swift (no toolchain here; it compiles on the CI Mac) and the line spoken on Ty's Mac.

## R2: "I'm an AI trained by Apple."

**Asked.** Fix the identity answer, and why it came back several times.

**Found, part a: wording.** There are three ways to place the identity line, in `appleBrain.ts` `LIGHT_IDENTITY_ARRANGEMENTS`: `last` (live: persona, identity line, the no-tools sentence), `first` (the identity line opens the instructions) and `turn` (the identity line is the light profile's line for every light turn, not in the fixed instructions). The check-up's light instructions now read as a light turn reads them. route-1 has an identity part: seven cases (i01 to i07) in a light-profile session opened as a turn opens it, twice per arrangement; the most right wins, a tie keeps the live one (`LIVE_LIGHT_IDENTITY`, a one-line change). Which arrangement is best was measured on Ty's run, not here.

**Found, part b: why it repeated.** The light profile shows the model the last 8 entries of its own transcript. A reply that was accepted stayed there whatever it was; only caught or dropped replies were left out. Her first line was accepted, so it stayed in view, and the model said it again at r4, r9 and r11 (r2's repeat was caught and left out; r1 never). A reply cut off or never spoken also stayed whole.

**Built.** In `hybridBrain.ts` each accepted Apple reply is kept by his turn id. At the start of a turn, a reply that was not spoken whole (cancelled or interrupted) is left out (the catch-up then gives her what he heard). When a line comes back word for word to a different message, its earlier copies are left out too, as wrong (`discardReply(ref, {wrong: true})`, not offered back in the catch-up). Limit: a plain Apple session (no light profile) has no way to leave a line out; the light profile is what ran on Ty's Mac (fixedTokens 770).

**Built, part c.** In `conversation.ts` the repeat check now judges every earlier line of hers in the conversation that answered a different message (`earlierLinesFor`, `earlierLines` on the non-answer check and the gate; the gate holds a reply while it could still become any of them). A caught repeat is not shown or spoken; the deep seat answers, as before.

**Tests.** `tests/live-session/v6886-s5b-gate-r-memory.ts` 15/15 (the repeat and leave-out cases and R6's); `tests/live-session/v6886-s5b-gate-r-route.ts` 14/14 (the route-1 identity part).

**Not verified on Linux.** Which identity arrangement Apple's model answers best.

## R3: K3's new path

**Asked.** Two faults in the K3 path (his words after her playback).

**Found, part a.** The page marked a turn `held-during-playback` whenever LocAI Voice had held its partials over her playback, and that mark is among the turns not answered. LocAI Voice's `afterHerPlayback` field (K3: it kept the turn as his) was never read, so a kept turn went unanswered.

**Found, part b.** `hisPartAfterPlayback` dropped the first words heard during her playback whatever they were, even when they were his.

**Built.** `keptAfterHerPlayback()` reads the field: such a turn is not marked held and is answered, and `voiceTiming` carries `afterHerPlayback`. The part heard during her playback is now dropped only when it is her words (`looksLikeEcho` against what she was saying); otherwise it stays at the front of his turn and `droppedWords` is 0 (no `playback-part` note; counter `playbackPartKeptAsHis`). The closed turn's finalized part strips the playback words only when they were dropped (a fix the test agent found). New scenarios: K3g (his "how" over her last half second, then "many legs does a spider have": one final, droppedWords 0) and K3h (her own last words over her end, then his: dropped, droppedWords 2). K3a is rewritten, because its "so which" is not hers and is now kept.

**Tests.** `v6886-s5b-gate-r-voice.ts` 9 pass, 2 NOT RUN (Swift toolchain); `v6886-s5a-gate-k-voice.ts` 6 NOT RUN (Swift toolchain).

**Not verified on Linux.** The Swift scenarios K3a to K3h. They run on the CI Mac.

## R4: one way to decide what to search for

**Asked.** Replace the several rules that decided what to search for.

**Found.** Two causes. (1) r5's route recorded no offer, because an offer was recorded only when a seat's call for the web went unmet on that turn; the deep seat's own "Want me to look?" never was one. (2) "Sure, go ahead." became `resume`, because the turn facts read it as asking her to go on with what she "had offered to say" (the old request wording's resume sentence), and `resume` was read before any offer. With nothing unheard it fell through, and with no offer open nothing searched. The deep seat, not offered the hand-up (the decision said not fresh), wrote "I'll search the web... and report back".

**Built.** Retired: `heardWord.ts` (the heard-word check, which was right on 9 of 14 under the three wordings), the five-word offer rule, the explicit-query skip, `handUpQuestion`, her offer kept as state (`pendingOffer`), and freshLookup's `offered`. New: `src/utils/tai/browser/queryWriter.ts`, one query writer. It reads his turn and the exchange before it (his earlier turn, her reply, the last search and whether it found anything) and returns the search to run, or no search. Two candidates: Apple on device (a typed call) and the private cloud (one line, read by the host). `LIVE_QUERY_WRITER` is `'apple'`, bounded at 2500 ms. If it is late, fails or is unusable, a fresh turn or a hand-up searches his words as heard, and an exchange turn searches nothing. The route records which (`query {by, outcome, ms, used}`, `lookup.source` written or as-heard). It is used for a fresh turn, a hand-up, "search for X", and, new, his turn after a reply of hers that asked him something or after a search; that is read before `resume` and the rest. The deep seat, on a turn it is not offered the hand-up, is now told nothing runs after its reply (`NO_LATER_LINE` in its turn note).

**Tests.** `tests/live-session/v6886-s5b-gate-r-query.ts` 25/25. route-1's query part has 25 cases: w01 to w14 (the 14 heard sentences as fresh questions) and x01 to x11 (yes to an offer twice, try again twice, a spelled-out correction twice, a new topic twice, a statement, thanks, a no). Each case is asked once per candidate (25 private-cloud calls). It prints, per candidate, searches right, median wait added and late/failed/unusable; the winner is the most right, then the shorter wait, then live. Rewritten old tests: `v6886-s4b-gate-wc.ts` 10, `v6886-s5a-gate-k.ts` 7, `v688-p1a-turns.ts` 7, `v6882-gate-f.ts` 19, `v6884-a5-lookup.ts` 1.

**Not verified on Linux.** Apple's and the private cloud's answers to the 25 cases.

## R5: act for me

**Asked.** "Act for me" never fired. Print Apple's raw answers for the act cases first, then measure three arrangements (an `act` choice in the request field, a typed call of its own, a value of the routing decision's intent). One qualifies with at least 8 of 10 act cases, 10 of 10 that must stay, request not below 22 of 24, routing d not below 47 of 61; among those, the least added wait. If none qualifies, an errand starts from a pill beside the composer and on Today, and voice stays off until one does.

**Found.** Measured on Ty's route-1 on `ee3c34dc`: under `a1` and `a2` (a boolean in the turn facts) every act case was answered false (10 of 20 each), and with the field present the request cases right fell from 22 to 16 and 17. Why Apple answers false is what the raw answers print; whether another place for the question works is what the three arrangements measure. Neither is known on Linux.

**Built.** `a1` and `a2` are retired. Three arrangements in `intents.ts` `ACT_ARRANGEMENTS`: `request-choice` (an `act` choice in the request field), `own-call` (`ACT_CALL`, its own typed call beside the decision and the facts) and `intent` (`errand` in the decision's intent, routed as unknown). `LIVE_ACT_ARRANGEMENT` is `null`. route-1 prints Apple's raw answers for a01 to a10 under the field as measured, then measures each arrangement. An arrangement qualifies with at least 8 of 10 act, 10 of 10 stay, at least 22 of q01 to q24 right on the request, and routing at least 47 (the intent arrangement's own count); the least added wait wins. None qualifies now, so an errand starts from the errand pill (beside the composer and on Today's "TIA is working on"; `errands/armed.ts`, `src/components/TaiErrandPill.tsx`): it marks his next message for 10 minutes. Voice stays off.

**Tests.** `v6886-s5b-errand-pill.tsx` 2/2; `v6886-s5a-gate-f.ts` F4 proofs rewritten; `v6883-corrective-g4.ts` and `v6882-after-b.ts` proofs rewritten (the facts schema has no act field).

**Not verified on Linux.** Which arrangement qualifies on Apple's model.

## R6: what she knows about him

**Asked.** She did not recall what she knew about him, and recited the last conversation.

**Found.** (1) Recall found nothing: the store keeps a memory only when it shares a content word with his sentence (`memory.mjs` `turnGate`, the `about` gate). "What do you know about me?" has no noun, so it kept nothing; "Tell me any facts you remember about me" has only "fact". (2) She recited the last conversation's summary: the carried summary (`memory/thread.ts`, a user-role turn) went into Apple's catch-up as "Ty said: Earlier conversation...". (3) r4 went to the light seat: `about_ty` plays no part in the seat choice (unchanged; with her memories supplied the light seat answers from them). (4) The summary turned a failed search into a want and his spelled correction into a preference: every summary instruction says to keep what is left open, and nothing said what a failed lookup or a correction of her is. The noticer could keep "F-L-O-U-R" as a preference.

**Built.** An `about_ty` turn whose recall supplied nothing gets her memories of him (`aboutHimRecall`: the core and known memories her note about him is written from, up to 8; route `memory.aboutHim`). The carried summary goes into the catch-up as the note it labels itself. `SUMMARY_NOT_WANTS` is added to the rolling summary, the episode summary and Senses' compaction; `NOTICE_INSTRUCTIONS` now say a correction or a spelled word is not a preference. Two check-up cases (r01 and s09) are added to `picks-up-where-left-off`.

**Tests.** `v6886-s5b-gate-r-memory.ts` 15/15; `v688-gate-a-turns` 4/4; `v6874-picks-up-skill` 4/4; `v6873-checkup-skills` 5/5; `scripts/tai-store` 310/310; `evals.test.mjs` pass.

**Not verified on Linux.** What Apple's model and the private cloud say once given her memories.

## R7: request wording

**Asked.** Improve the request wording again.

**Built.** `n1a` is live (22 of 24); `n1` and `n1b` are retired. Case q25 is added (a continuation is not a hold). New candidates `n1c` and `n1d` are built on `n1a` and change only `hold` and `waiting`. The winner rule is the same as before.

**Tests.** `scripts/probe/route-1.test.mjs` 41/41; `v6886-s5b-gate-r-route.ts` 14/14; `v6886-s4-gate-s.ts` wording proof rewritten.

**Not verified on Linux.** Which of `n1a`, `n1c`, `n1d` wins on Apple's model.

## R8: the stage while native apps build

**Asked.** While LocAI's native apps build at start, the stage says so. Today it is blank until they finish (four apps rebuilt on Ty's pull because `build.mjs` is in every app's source hash, `build.mjs:45`).

**Found.** Four apps rebuild whenever `build.mjs` changes, because it is part of every app's source hash.

**Built.** `src/utils/tai/nativeBuilding.ts` reads the launcher's `/tai/native/status` at start and every 2 s while a line shows (at most 20 minutes). The stage's status lines and Mini's dock say: "Building LocAI's Mac apps (LocAI Voice, ...). She can listen and look once they are built." The cause of the rebuilds is left as it is: a change to the build script must rebuild every app.

**Tests.** `tests/mounted-ui/tai-companion.tsx` gained one proof and passes.

**Not verified on Linux.** The build line on a real Mac while apps build.

## route-1 after Gate R

Routing variant d only (e is retired); 25 request cases with 3 wordings; act raw answers plus 3 arrangements; identity 7 cases times 3 arrangements; query 25 cases once per writer. About 600 on-device decisions, 42 light replies, 25 private-cloud calls, about 16 minutes, 51 receipt numbers.

## Tests, whole gate

Passed in the container: `v6886-s5b-gate-r-voice.ts` 9 pass + 2 NOT RUN (Swift toolchain); `v6886-s5a-gate-k-voice.ts` 6 NOT RUN (Swift toolchain); `v6886-s5b-gate-r-memory.ts` 15/15; `v6886-s5b-gate-r-query.ts` 25/25; `v6886-s5b-gate-r-route.ts` 14/14; `v6886-s5b-errand-pill.tsx` 2/2; `route-1.test.mjs` 41/41; `v6886-s4b-gate-wc.ts` 10; `v6886-s5a-gate-k.ts` 7; `v688-p1a-turns.ts` 7; `v6882-gate-f.ts` 19; `v6884-a5-lookup.ts` 1; `v688-gate-a-turns` 4/4; `v6874-picks-up-skill` 4/4; `v6873-checkup-skills` 5/5; `tai-companion.tsx`; `evals.test.mjs`; `scripts/tai-store` 310/310; the mounted Today and composer files `v6886-s5a-today-errand`, `v6854-composer-safety`, `tai-stabilization`, `v6874-today`, `v6886-s2-today`, `v6886-s2b-today-owed`, `v688-p0-workbench-today` and `tai-void-composer`. The five new files are registered in `src/utils/bench/suites.ts` (the voice file also in `REQUIRES_SWIFT_TESTS`); `tests/bench-integrity/permanent-suites.ts` and `scripts/quick-lane.test.mjs` (47/47) pass. `npx tsc -b`, `node scripts/preflight.mjs` and `npm run check:design` pass.

Two files fail in this container: `tests/mounted-ui/tai-composer.tsx` and `tests/mounted-ui/v6886-s3-today.tsx`. They fail the same way on a clean worktree of the base commit, so 5B did not cause it. `v6886-s3-today.tsx` misses its mark and reminder rows, which is likely clock- or environment-dependent. The CI Mac's last green run passed both.

Disposition of every deleted or rewritten test is in `docs/TEST_DISPOSITION.md` ("v6.8.8.6 session 5B, Gate R").

## Questions for Ty

| # | Question | Default taken |
|---|---|---|
| 1 | How long a quiet stretch (no words from you, no reply from her) before she stops listening? | 5 minutes (300 s; clamped 30 s to 1 h); a setting later |
| 2 | Ambient listening and minutes keep their own caps? | Yes: ambient its 30-minute clamp, minutes their 3-hour cap |
| 3 | Her line when listening ends | "It's been quiet for 5 minutes, so I've stopped listening." (spoken once; the stage shows it) |
| 4 | A reply from Apple's plain session (no light profile) can't be taken out of its history | Left as is: the light profile is what runs on your Mac (the evidence shows it) |
| 5 | Is the deep seat's reply checked for repeats too? | No: only Apple's (the deep seat answers the repeat) |
| 6 | The part heard over her playback is dropped when it matches her words anywhere in what she was saying (`looksLikeEcho`, as named) | As specified: one word that appears in her reply counts as hers |
| 7 | His turn after any reply of hers that asked him something, or after a search, waits for the query writer before anything else | Yes (its wait is what route-1 prints) |
| 8 | "Search for X" is still recognised by its lead words (the existing `explicitWebQuery`); only its query is written by the writer | Kept |
| 9 | The sleep pass's offer signals (`offer-accepted-not-done`) get no new data now that offers are not kept as state | Left: they read older routes |
| 10 | The errand pill: shown only while no act arrangement is live; marks your next message for 10 minutes | Yes |
| 11 | An open question about you, when recall finds nothing: answered from your core and known memories (up to 8) | Yes, when the decision says it is about you |
| 12 | route-1: variant e dropped; the query part asks each case once per writer (25 private-cloud calls) | Yes |
| 13 | Four apps rebuild when `build.mjs` changes | Left: the build script is part of every app |
