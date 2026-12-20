# v6.8.8.9 session 8: gate report

Built and checked on Linux; nothing here is owner-Mac acceptance. Kickoff [SESSION_8](SESSION_8.md) (kickoff v1, saved unchanged). No model download, no private-cloud or paid call from the container, nobody on Ty's Mac.

Gates 0 and T and A are built, with two things not built or not finished (A2 `hear-me` is not built; 0.4's per-id list of the held set is not built). Gate 0 was pushed as `0ce73ad9` with the skip marker; Gates T and A went up together in the session's last code push (`d9c726fb`), which runs the checks once (run `50434995094`).

## Scope

| Item | Status | How, or why not |
|---|---|---|
| 0.1 She never says she did what she did not | built as written | `responder.ts` `actExpected`; `hybridBrain` passes it when the read named `in_app` (first or then; `router.ts` now carries `then`); `deepSeat.ts` `actOrSay` for the local seat, the private cloud and the paid brain: her words held, one silent round with `tried` = `ACT_ROUND_LINE`, then `NOT_ACTED_LINE`; `actionState.ts` `CLAIM` gains typed, entered, pressed, clicked, opened, played, paused, started; `rollingSummary` marks `actionNotDone` when `actRan === false`; `actionTruth.ts` exports `startedOnTurn`. Tests `v6889-s8-gate-0-act.ts` |
| 0.2 Her own words arrive in time | built as written | `herWords.ts` `seatPhraser({ tools })` asks with the seat's tools and rule; a call in her answer is dropped and LocAI's line is said; the receipt is read for `herShared`; `macCommand.herShared` records the tokens shared; `deepSeat.localPhraser` passes the local tools when `deepToolsOn('local')`; `deepTools` passes `context.turnTools`. Tests `v6889-s8-gate-0-her-words.ts`; rule 19 on `v6889-s1-gate-c.ts` (her sentence's request now carries the turn's tools) |
| 0.3 The replay measures her as she is, and never writes | built as written | `intents.ts` `liveSeatSettings`; the replay's `runSettings('as-is')` reads it; the run line says "tools on" or "tools off" for the local seat. During a replay `commands.ts` `runSteps` runs none of add_event, add_reminder, type_text, press (no card; outcome `replay-not-run`; the line says what would have run); a document write in a replay writes nothing (`deepTools`); an empty local answer is `NO_WORDS_LINE`. How c1 reached Reminders: see "0.3" below. Tests `v6889-s8-gate-0-replay.ts`; rule 19 on `v6889-s1-gate-d.ts` (the run line) |
| 0.4 The on-device read: two misses, and the held set | built differently | R1 and the three sentences are built as written. The line of what LocAI last did is built and measured by a new probe step but **not live** (`LAST_DID_LIVE = false`: it goes live only on its numbers). The held set's per-id list is **not built** (needs his two outbox files, not in the container); what the code shows is in "0.4" below |
| 0.5 Documents | built differently | the kind first, the folder card, the one answer, the consent read and C5 are as written; "a reply that asks him for a folder shows the folder card" is built differently (the cause is a document not in play, so it is held for the conversation); see "0.5" below |
| 0.6 Her sound comes sooner | built differently | five stamps, not four (`voiceStart`: `firstSentenceWholeMs`, `textWholeMs`, `speechAskedMs`, `audioReceivedMs`, `playbackStartedMs`); the cause of the 3 s stop is found and fixed; see "0.6" below |
| 0.7 Gemma's profile, from his numbers | built as written | `scripts/local-models.json` Gemma 4 E4B `sampling` 0.6 / 0.95 / 64; the seat's defaults read it; G2 answered below |
| T1 The student is the free brain in his seat | built as written | `sleepTeacher.mjs` student / by / favorite / schema; `sleep.mjs` step `teacher-local`, `localAsk` (at most 12 a night, `LOCAL_TEACHER_PER_NIGHT`; never while a conversation is live; the model loaded for the pass and unloaded as found); the local-model service `askOnce`, `loadedNow`, `profileNow`; `locai-tai-services.mjs` wires `local`; the page keeps the local seat's request (`keepTeacherAsk` local row; `deepSeat` `localStudent`; `qwenResponder` allows a dry local request with no worker) |
| T2 A habit is kept per student | built as written | `habits.local` goes to the local seat's prompt only; the private cloud's excludes `local`; the paid brain's carries neither. Re-pin cost below |
| T3 More references, all on this Mac | built as written | `deepSeat.ts`: a private-cloud answer while the setting is local becomes an example "by pcc" for the local student |
| T4 Realtime conversations as examples | built as written | `teacher/realtime.ts` `keepRealtimeTurn` (a reply he heard only; never a replay or a test run), `startRealtimeExamples` from `host.ts`; the teacher seat is registered at host creation. The two counted differences: hand-back (`ask-back` / `no-ask-back`) and verbosity by sentences; `HABIT_CATEGORIES` gains `hand-back` |
| T5 Favorite | built as written (rule 18 bent) | `teacher/favorites.ts` `starReply` / `unstarReply`; a starred row is exempt from the trim and the row cap and first in line at night; the forget routes remove it. The button, `src/components/StarReply.tsx` (the shared `IconButton`, "Star this reply" / "Unstar this reply", `aria-pressed`), was written by a Sonnet agent |
| T6 "Teach her" works for the seat in use | built as written | `lesson.ts` takes the seat in use (`brain` = local model) |
| T7 One store for examples | built as written | schema `locai-tai-example/1`; byte bound 24 MB; a restricted source refused; a row is deleted with its conversation (`transcriptStore.ts` `onTaiTranscriptsDeleted`, the host forgets them) |
| T8 What he sees, in one place | built as written (rule 18 bent) | `status.students` and `studentLine` (`sleep/client.ts`); the line in Check-up › Health › Sleep (`SleepHealth.tsx`), written by a Sonnet agent; no new row per run |
| A1 A fair measure first | built as written (rule 18 bent) | `gemma-audio.mjs` rewritten by a Sonnet agent: 20 made-up sentences, one common first name and one real city each, in two voices (Samantha and Daniel, ten each; a missing voice falls back to the default and is counted as `voicesMissing`); "Write exactly what was said"; `wordScore` = the share of the sentence's words she got (bag of words, case and punctuation ignored), `wordsPercent`, `namesRight` and `citiesRight` of 20; the pairs are removed; speed, peak and cached-token readings kept; about 22 numbers on the receipt |
| A2 `hear-me` | **not built** | it needs his voice captured through LocAI Voice inside a probe, end to end (a prompt per sentence, the turn's final words, the turn's clip, Gemma asked with it). No probe does that today and the container cannot exercise it; building it blind would have cost his stop. Consequences and the plan for the next builder below |
| A3 The clip | built as written | `TurnTrial.swift` seconds parameter and `snapshot(lastMs:)`; `VoiceModule.swift` `clipRing` (30 s, only while the switch is on) and `keptClip` at close; operations `turnClips`, `turnClip`, `turnClipDrop` (`native-operations.mjs`). In memory end to end on the Swift side; the worker writes a private temp file removed in the same call (session 7 A2's path) and the export's route says `clipMs`. The launcher fetches it from Voice (`qwen.setClipSource`); the page sends only a reference `{ turnId, ms }`; never to the private cloud, a paid brain or a realtime brain (they never build this body) |
| A4 When it is sent | built differently | the transcriber's own confidence, read per run (`SpeechTranscriber` `.transcriptionConfidence`, the least over a final result) behind a Swift typecheck probe: `build.mjs` `speechConfidenceFlags` sets `LOCAI_SPEECH_CONFIDENCE`; the build record says `speechConfidence.compiled`. The threshold is `HEARD_UNSURE_BELOW` = 0.5, **provisional** (A2 is not built). See "A4" below. Route: `heard: { sent, why, clipMs, confidence }` |
| A5 What she is told | built as written | `HEARD_CLIP_LINE` in the turn's note (slot `heardClip`), sent through `qwenResponder.ts`'s registered note; the instruction registry's check passes |
| A6 Its cost | built as written | the clip sits in the turn's own message (template `num_audios=1` on the current turn); a test proves `messages[0]` and the tools are equal with and without. `pinnedStart.shared` with a clip is his Mac's number |
| A7 The switch | built as written | `LocalListensSwitch` in `TaiModelSettings.tsx` beside "uses her tools (trial)": "<model> listens when the words look unsure", only for a profile with `audio`, off by default, per model; `heard.ts` `pushListens` at prepare and on change |
| Stop for Ty | written | `RESUME.md` |

## Gate 0: what was found, and what was built

### 0.3: how c1 reached his Reminders, and whether a card was shown

"As she is" for the local seat held `split` with no tools (the tables). The on-device command read named an `add` reminder for "I need you to remember that ..." (the add tool did not say what a reminder is for), and LocAI ran it through the dispatcher's reminder path (`reminderCreate.ts` `proposeReminder`). Nothing sealed a Mac write during a replay: calendar reads, memory and errands were sealed, a reminder was not. Whether a card was shown cannot be known from code: `reminders.create` calls its review card (`reminderReview`) only when its pill asks first (`dispatch.ts` `mustAsk`), and "Made ..." means either he approved a card or the pill was "On her own"; his export's Activity entry says which. Closed both ways: the seal above (no write is run in a replay) and 0.4's description.

### 0.4: R1, the line, and the held set

- R1 is in the add tool's description, the add `what` field, the yes or no's act field and `LEAN_NOT` (a fact to keep is not a reminder, it is the deep brain's `remember`). Three made-up sentences of kind `keep` are in the first set (`command-samples.json` n42 to n44).
- The line of what LocAI last did: `lastDidPrompt` / `lastDidOf`, the `CommandAsk` fourth prompt, `hybridBrain` passes `lastDid`; the early gate is not adopted when the line is used. A new part step `replay-commands-line` (stage `replay-1`, part of `replay-commands`) measures both sets with and without it: `YesCmd`, `YesStay`, `LineYesCmd`, `LineYesStay`, `LineNewYesStay`, `LineAsked` per set. It has its own row because the form's metrics are already 62 plus `PassKinds` = 63 of the receipt's 64 numbers. `LAST_DID_LIVE` stays false until his numbers show no false start added.
- **The held set, 53 to 50, with one false start.** Between `16def6b8` (session 6's measure) and `da1020ab` nothing the read sees changed for the held set: `commandRead.ts` changed by two comment lines; the drafts, the decide kinds, the held set and the probe's read code are unchanged. So the difference between his two runs is not a change in what the read sees. Which commands changed, and which sentence started an app, needs his two outbox files on his Mac (`.locai/probe/outbox/<sha>-replay-1*.json`); they are not in the container, so the per-id list is **not built here**. No held sentence is quoted anywhere.
- Tests: `v6889-s8-gate-0-read.ts` and additions to `replay-commands.test.mjs`; rule 19 on `replay-commands.test.mjs` (the counts, read from the lists) and `v6888-s3-gate-r.ts` (`then: 'none'`).

### 0.5: documents

- `inPlay.ts` `SAID_FOR_CODE` holds a LocAI line for every worker and service code; `cannotChange` / `cannotChangeLine` refuse a PDF, an unsupported type or a file with macros first, in LocAI's words, with no folder card; his yes runs `DOCUMENT_NEW_COPY_TOOL` (a card, `askNewWordCopy`, then `create` a Word file).
- The folder card: no line before it; one answer after it. `consent.mjs` `standingScopes` reads which folders he approved and writes nothing to his consent record; the document service's `writeFolders` and `saveFolder` use it (a read that records no refusal).
- An attached document is held for the conversation (C5): `documentHeld`, and `subscribeSeatTools` re-warms with the document tool (`host.ts` `localSeatTools`), so the warm read carries the tools the turn will.
- Built differently: "a reply that asks him for a folder shows the folder card". The cause of his second ask was that no document was in play (it had been taken once and no draft was kept), so no tool was offered; now it is held, and nothing reads her words.
- Bar, on his Mac: her first word on a document turn under 6 s with `cachedPromptTokens` above 2,500.
- Tests: `v6889-s8-gate-0-docs.ts`, `tests/mounted-ui/v6889-s8-gate-0-docs-ui.tsx`.

### 0.6: the cause, and the five stamps

- Cause: `services.mjs` `status()` ran on every speak (the speech routes' `voiceReady`) and `ready('voice')` in `voiceInvoke`. Each call read the build's freshness for four apps (`sourceHash` read and hashed about 1 MB of sources per app, every time) and, every 30 s, ran `execFileSync` of `sw_vers`, `xcrun` and `swiftc`, `git rev-parse` twice and `git status`, on the launcher's own loop. That is the 2.6 to 3.2 s `loopLagMs` just before a reply's sound.
- Fix: the speech routes read `supervisor.status()`; `voiceInvoke` calls `ready()` only when the app is not running; `sourceHash` memoised by each file's size and time; the platform read once per process (and again after a build); git refreshed asynchronously.
- Five stamps on each spoken reply's `voiceStart`: `firstSentenceWholeMs`, `textWholeMs`, `speechAskedMs`, `audioReceivedMs`, `playbackStartedMs`. No tunable of echo, barge-in or turn-ending changed.
- Bar, on his Mac: sound begins within 1.5 s of her first sentence being whole on four of five turns; no `loopLagMs` over 500.
- Tests: `v6889-s8-gate-0-sound.ts` (the five stamps in order on a spoken reply; the speech commands read no build check; the git read off the loop) and `scripts/tai-native/build-memo.test.mjs` (the memo and the platform read once).

### G2, answered by his export (session 7's question)

- Her kept start is reused on conversation turns: `pinnedStart.shared` 2,793 of 2,793, `cachedPromptTokens` 2,793 to 2,991, prompt reading 2.0 to 4.7 s (9 to 21 s before).
- The two warm reads that were not reused are named by their cause:
  - **`busy-generating` on r5:** the warm read was asked while a generation was active; the launcher refuses a prime during a reply (her own-words phraser, or the next turn's request, overlapped it).
  - **`prime-messages` on r6:** the worker refuses a primed conversation that does not end with her reply (`validate_prime`). r5 had been her `wait` call, whose turn renders as the call and its result, so the conversation ended on the tool result.
- Not changed here: neither is a reuse failure of her start; both are the primes being refused as designed. The worker's refusal of a prime ending on a tool result is the next thing to look at if his export shows it costing a turn.

### 0.7

Gemma 4 E4B's sampling is 0.6 / 0.95 / 64 (28 of 30 in his step; the planner's pick between the two that tied at 28). He may change it in the side rail.

## Gate T: what was built

- **T1 to T3:** the night asks the local model on this Mac for the local seat's kept requests (0 private-cloud calls, not counted against `TEACHER_CALLS_PER_NIGHT`, at most 12 a night, never while live). Differences are judged as before (the first tool by LocAI; the words by Apple on this Mac). The dream test asks the local model with and without the habit.
- **T2's re-pin cost:** a changed local habit line changes her system message, so the next warm read primes the new stable start once: about 2,800 tokens read uncached (his G2 numbers put that at 9 to 21 s before the kept start). One time per changed habit, at the next idle warm read, never on a turn.
- **T4:** a realtime turn becomes a row only with the reply he heard; a cancelled reply and a replay or test run never do.
- **T5:** the star reads differently pressed or not without colour alone (`aria-pressed`, a filled star).
- **T7:** nothing reads the store for training in this build.
- Counted differences (no model, no word list): hand-back (`ask-back` / `no-ask-back`) and verbosity by sentences.
- Tests: `tests/live-session/v6889-s8-gate-t.ts`, `scripts/tai-store/sleep-teacher-local.test.mjs`, `tests/mounted-ui/v6889-s8-gate-t-ui.tsx`; rule 19 on `gate-e-sleep.test.mjs` and the three mounted tests that read lists (`v6889-s1-gate-d-ui.tsx`, `v6889-s2-gate-b-ui.tsx`, `v6889-s6-gate-0b-ui.tsx`).

## Gate A: what was built, and what was not

### A4: the confidence path

- The SDK's `SpeechTranscriber` result carries `.transcriptionConfidence` per run; the least over a final result is the turn's confidence. Whether this SDK spells it so cannot be proved on Linux: `build.mjs` `speechConfidenceFlags` compiles a typecheck probe on the CI Mac's native build and sets `LOCAI_SPEECH_CONFIDENCE`; the build record says `speechConfidence.compiled`, or `firstError` when it did not compile. If it did not, there is no confidence and so no clip, and the route's `why` says `no-confidence`: nothing is sent and nothing breaks.
- The route's `heard` holds `{ sent, why, clipMs, confidence }`; the threshold `HEARD_UNSURE_BELOW` is 0.5 and is **provisional** because A2's numbers do not exist.
- `heard.ts` `heardDecision` decides: only a local model with `audio`, only with his switch on, never in a replay.

### A2 not built: the plan for the next builder

`hear-me` needs his voice captured through LocAI Voice inside a probe, end to end. Build, in stage `turn-1`: a step that runs a capture session through the launcher's speech routes with turn clips on; shows the twelve made-up sentences one at a time; reads each final from the voice event log; takes its clip with `turnClip`; asks the local model with it; scores both the transcriber's words and Gemma's against the shown sentence; reports numbers only (words right for each, how often Gemma was right where the transcriber was wrong); keeps no clip and no transcript. A sentence the transcriber got wrong and Gemma right on at least a quarter of them, and Gemma wrong on none the transcriber got right, is the bar for switching A7 on by default (by Ty's word) and sets `HEARD_UNSURE_BELOW`.

## Pushes and runs

| Gates | Commits | Push check | Run |
|---|---|---|---|
| 0 | `fc3ea07f` code; `0ce73ad9` tests (tip `[skip ci]`) | `npx tsc -b` clean; `node scripts/preflight.mjs` pass in a clean worktree; the gate's tests pass | none (skipped push) |
| T and A (the session's last code push, no skip marker) | `d9c726fb` | `npx tsc -b` clean; `node scripts/preflight.mjs --runs-ci`; the gates' tests and the files they rewrote; the two Swift-toolchain tests NOT RUN in the container | run `50434995094` |

Budget line: Budget: quick lane 612 s; slowest: tests/live-session/v6886-s2b-nodes-colour.ts 123 s, tests/live-session/v6888-s7-date-words.ts 93 s, tests/live-session/v6889-s5-gate-0.ts 72 s, tests/hub-execution/v6885-gate-l-rehearsal.ts 56 s, tests/live-session/v6874-floor.ts 41 s (3 lane processes)

## Rules bent

For Ty, as the kickoff asks (rule, why, what was done):

- **Rule 18 (the builder writes code):** the star button (`StarReply.tsx`), the Health line (`SleepHealth.tsx`) and the `gemma-audio` rewrite were written by Sonnet agents to the builder's spec, so the builder kept its context for the gates' code.
- **Rule 18, again:** the rule-19 rewrite of the `v6889-s7-gate-n.ts` stand-in was done by the builder.
- **Rules 17 and 20 (a push and a run per gate):** Gate 0 was pushed with the skip marker; Gates T and A went up together in one commit with no marker, so one run covers everything since run 50408532588 (the kickoff's own instruction, for Ty's time on the CI Mac).
- **Rule 17 (one push per gate), Gates T and A:** the two share files (`qwenResponder.ts`, the local-model service, the launcher's services), so they are one commit, the session's last code push.

## After the stop, by the numbers (whoever holds the build when his receipts arrive; never guessed)

- The default local model: the higher of Gemma's and Qwen's best right of 30 on this build; a tie keeps Qwen. A model's tools are on by default at 27 or better with no action he did not ask for and no false claim in his step 3 to 5 exports.
- Gemma's listening switch (A7): stays off. Its measure (`hear-me`) is not built; the next builder builds it, and the switch goes on by default only on A2's numbers and by Ty's word.
- A habit is never forced: with three conversations' agreement not yet there on the first night, the Sleep line says 0 habits and that is the right answer.
- The last-did line (0.4): goes live (`LAST_DID_LIVE`) only if `replay-commands-line` shows no false start added on either set.
- The held set's per-id list: from his two outbox files on his Mac, by id and never by text.

## Known

- Hear-me is not built, so A7's switch stays off and `HEARD_UNSURE_BELOW` (0.5) is provisional: no one has measured how often Gemma hears right where the transcriber is wrong.
- The last-did line is off until `replay-commands-line`'s numbers; "Resume." after a pause is therefore still read as it was (the fix of the read's question helps only the "remember that ..." miss).
- The held set's per-id list needs his two outbox files; the container has none.
- Ty's second warm-read refusal (r6, a conversation ending on a tool result) is named, not changed.
- The two Swift-toolchain tests are NOT RUN in the container (no Swift toolchain); the CI Mac's native build proves the Swift compile and the confidence spelling.
- The star, the Health line and `LocalListensSwitch` are mounted-tested only; how they look on his Mac is his to say.
- Not in this session (session 9 and later): the settings redesign, the composer, the Check-up page with three checks, events and reminders on her own by his switch, weight training, tools for the realtime brains.

## Before the last push, and the run

- The whole lane's file list for the changed paths (514 files, planned from 6b9e69f1) was run here before the push, as the kickoff asks, plus the 27 push-check files it did not hold. It found four causes, each fixed in the push: the stand-in LocAI Voice did not answer the three clip operations (`scripts/tai-native/fixture-broker.mjs`, now answering `turnClips`, `turnClip`, `turnClipDrop` as LocAI Voice does; rule 22); a transcript deletion called the launcher from the store (now `transcriptStore.ts onTaiTranscriptsDeleted`, the host forgets the examples); and four tests pinned values this session changed, rewritten to read the code (rule 19): `tests/live-session/v6889-s7-gate-n.ts` (the phraser may return `{ text, why, shared }`), `tests/live-session/v6888-s10-gate-h.ts` (her sentence carries the turn's tools), `tests/mounted-ui/v6889-s1-gate-d-ui.tsx` and `v6889-s2-gate-b-ui.tsx` (the run line says tools on or off), `tests/mounted-ui/v6889-s6-gate-0b-ui.tsx` (Top-K reads each profile's own default). What stayed NOT RUN here (no Swift toolchain, not macOS) ran on the CI Mac.
- Run 50434995094 on d9c726fb: **green**, 16 min 46 s, planned from run 50408532588 on 6b9e69f1. LocAI Voice, LocAI Senses, LocAI Browser and LocAI Shape built on the CI Mac. Whether the confidence spelling compiled is not in the run's log: his Mac's build record says it (`.locai/native/report.json`, `speechConfidence.compiled`); with false, no clip is ever sent (why `no-confidence`).
- Budget line: "Budget: quick lane 612 s; slowest: tests/live-session/v6886-s2b-nodes-colour.ts 123 s, tests/live-session/v6888-s7-date-words.ts 93 s, tests/live-session/v6889-s5-gate-0.ts 72 s, tests/hub-execution/v6885-gate-l-rehearsal.ts 56 s, tests/live-session/v6874-floor.ts 41 s (3 lane processes)".
- The session's runs on the CI Mac: one.
