# v6.8.8.8, session 7: at its PAUSE, waiting on Ty's run (Gates V, A, O, S built; PAUSE steps 1 to 3 and 5 are Ty's; step 4 and Gate L NOT DONE)

Base: `05924cb0` (session 6's close; its code tip `d896dcc0`). Branch `claude/keen-faraday-rs7esi`. Kickoff [SESSION_7](SESSION_7.md) (version 2 of 12-12 10:25 ET, with the planner's two notes of 12-12 11:35: Gate O1 "unknown" runs neither; O2 the paid engine's second call). Built and checked on Linux; nothing here is owner-Mac acceptance. `package.json` stays 6.8.8.7. The on-device command read stays off live (`LIVE_COMMAND_READ` is null) and the trial switch acts on no kind (`TRIAL_COMMAND_KINDS` is empty).

## Commits and CI

| Gate | Commit | CI |
|---|---|---|
| V | `c8ee524b` | `[skip ci]` |
| work in progress | `a79b2930`, `5442eb80`, `7ac10739`, `44a87b20`, `a027605b`, `69454115`, `65cfe7b7` | `[skip ci]`: Gate A and Gate O's code, the probe split in two commands, the planner's two notes, and the tests as they were written |
| S | `2e3cabcf` | `[skip ci]`. It is the Track 2 commit `59b40565` cherry-picked, with the skip marker added to its message, so the one CI run is the push before the pause. |
| O, with the PAUSE in RESUME | `4cfb62c3` (runs CI) | run [48997211178](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48997211178) **failure** on one check: the quick lane ran 380 files, 379 passed, 0 flaky, 0 escalations; the one that failed is `scripts/check-no-artifacts.mjs`, DOC_SIZE: `docs/TEST_DISPOSITION.md` was 530 KB (a document is at most 512 KB; this session's lines took it over). Everything else passed: receipt VALID, typecheck and build, LocAI Senses built (42.6 s) with the other three apps, the Swift-only tests 19 of 19, the preflight, the model integration tests 8 of 8, the browser simulation 32 of 32. |
| the fix | next commit (runs CI) | v6.8.8.7's rule-19 lines (74 KB, closed and merged) moved word for word to `docs/build-contract/v6.8.8.7/TEST_DISPOSITION.md` with a pointer in their place (house rule 11); the page is 469 KB; `check-no-artifacts` OK. Its run: <to fill> |

Before the push (rule 20): `npx tsc -b`; `node scripts/preflight.mjs`; the tests written or edited. The quick lane was never run in the container.

## Gate V: a second set nobody tunes on

| Item | State | What it is |
|---|---|---|
| V1 | DONE | `scripts/probe/command-samples-held.json`: 51 commands (timer 11, browser 9, open_app 6, media 6, play 6, shortcut 5, calendar_event 4, reminder 4), 34 sentences that must not act (15 of them talk about a name she could act on: 6 apps, 4 or 5 shortcut subjects, 2 sites, a song, an artist, an album), 12 pairs. Same shortcuts, browsers, apps and timer states as the first set. A Sonnet agent wrote it from the first set's `about` text and the kinds, without opening `commandRead.ts`, `src/`, the probe's own files or the first set's sentences. |
| V2 | DONE | `scripts/probe/command-samples-held.test.mjs` (3 tests): fails when a held sentence (whole, or any run of six words) or a made-up name in its wants appears in `src/`, any `.swift` under `scripts/tai-native/`, `scripts/tai-native/*.mjs` or `scripts/probe/probes/*.mjs`, or when it equals a first-set sentence; shape checks. The quick lane picks it up as `scripts/**/*.test.mjs`. The probe reports the two sets apart: prefixes `cmdSimple…` (first set) and `cmdHeldSimple…` (held set); the held set has its own steps (`scripts/probe/probes/replay-commands-held*.mjs`). The guard found three generic sentences that collided with existing text (one equal to a first-set sentence, two found word for word elsewhere in the repo); the same writer replaced their text, ids and wants kept, before any measurement. |
| V3 | DONE | `scripts/probe/command-samples.json` is untouched this session (`git diff 05924cb0` shows no change). c39 stays. |

## Gate A: one reader, LocAI's checks, measured two ways

Lines are in `src/utils/tai/router/commandRead.ts` unless said.

| Item | State | What it is |
|---|---|---|
| A1 | DONE | `groundCheck` :289 (called in `settle` :427, beside `commandCheck`), `wordsOf` :272 (plural tolerance). Every value the reader says he said must be words of his sentence: an app's name (or, when LocAI Senses finds the app, one of its words: "Chrome" for Google Chrome), what to play and a non-Music app, a media command's non-Music app, a timer's label, a search's words, an address's site, a named browser (any of its words), an engine (its words, or its key in his words). A shortcut shares a content word: its name's content words by LocAI Senses' tagger (`language.contentWords`), tagged once per list in the background (`router.ts` `shortcutWordsNow` :125, `tagShortcutNames` :118; no added wait on a turn); until tagged, its words longer than three letters. A reading that fails is not a command: the turn goes on with `tried` (`checkedLine`), `trace.why` says `check: "<word>" is not a word he said`, and the turn record's `commandFirst` carries `why` (`sessionProtocol.ts`). Applies to the on-device read only (see Kickoff corrections 1). Stand-in: `fixture-senses.mjs` `language` gains `contentWords` (rule 22; its rule is words longer than three letters). |
| A2 | DONE | `commandCheck` :263: a page needs an address (even with a browser named); a search needs words and names a browser or an engine (kept, as the planner's added sentence says; c39 therefore goes to the deep brain; see Kickoff corrections 2). |
| A3 | DONE | `COMMAND_READ_CANDIDATES` :28 (`simple`, `simpleRequired`, `strict`, `strictRequired`), `FORM_PARTS` :31. `readCommand` (end of file): the lean yes or no first; on yes the reader (free, or Apple's required mode). `strict` also asks `kindQuestion` :86 (0a94d4ad's first question, word for word, moved from the probe into the app) at the same moment (`Promise.all`) and acts only when `KIND_FAMILY` covers every command (:445). Probe (`scripts/probe/probes/replay-commands-lib.mjs`): `measureSet` :225 asks the yes or no once per sentence for all four forms; on yes the free reader beside the kind question, then the required reader beside it; each form reads the same answers. The rule, set before the run: `chooseForm` :159, the form that acts on the most commands among those with no false start and no wrong action on both sets; else least harm, and then no kind goes live without Ty. Receipt `cmdChosenForm` (1 to 4 clean, 11 to 14 not clean, 0 not measured). Time: printed per set with the yes or no, each reader pair and A4's arms; about 6 minutes held, 8 first set, so the run is two commands (held first); the verdict reads the held set's numbers from this run or from this commit's held receipt in the outbox (`heldFromOutbox` :335). |
| A4 | DONE | The play tool's app is optional, absent means Music (`fieldsOf` :122, the `play` case :140). The media and play tools say once, in `TOOL_SAYS` :108, what tells them apart (media: "It takes no name."; play: "by the name he says"). The yes or no's time-left arm is `actQuestionTimeLeft` :75 (measured by the probe, not asked by the app). Probe arms (`replay-commands-slips`, first set): the time-left arm beside today's lean (decide only, every sentence that is not a pair); the free reader with d896dcc0's media and play declarations (`toolsAtD896` :305, word for word) beside today's, on the media and play commands and the sentences that must not act that the yes or no passed (not all 97, to keep the run near 14 minutes). |
| A5 | DONE | `plain`, `fewer`, `tools` alone, `gated` alone, `agreed` and `talkQuestion` are gone from the app with their tests (rule 19), and the collapse step file. The probe keeps the arms that need no app code path, for auditioning another local model later: the lean yes or no, its time-left arm and the kind question. |
| A6 | DONE | Cause from Ty's file: `agreed` ran both questions prewarmed on c01 to c03; c04's question threw (`apple-model-error`); `putWarm` ran only after a successful `decide` that had taken a warm session, so that question's slot stayed empty and it ran cold for the rest (91 of 97 one warm, one cold). Fix: `Senses/AppleModelModule.swift` :551, `defer { if warm != nil { putWarm } }` right after `takeWarm` :545 (refilled whatever the outcome); the prewarm op answers only once the session is held (:346). Two-key audit: two different questions at once have two keys and never share a slot; the same instructions asked twice at once leave the second cold (none of the forms does that). The receipt counts `FirstPrewarmed` and `KindPrewarmed` per form. |
| A7 | DONE | `passingKinds`, `passingBoth` :150 and `labelOnly` in `replay-commands-lib.mjs`: a kind passes on a set when no false start and no wrong action named it and the yes or no's median on sentences that must not act is under 500 ms; `passingBoth` needs both sets and (the builder's addition, Ty's to change) at least one act in the run. A timer of the right length with its label left out is `LabelLeftOut`, not a wrong action. Receipt `<p>PassKinds` per form per set, and `cmdBoth<Form>PassKinds`. |
| A8 | DONE | `TRIAL_COMMAND_READ` :37 is `'strict'` until the run names a form (the safer one); `TRIAL_COMMAND_KINDS` :44 is empty. The switch's line (`src/components/insights/DeepTrial.tsx` `deepTrialLine` :20) says, with no kinds, that each sentence is read on this Mac but nothing is run from it yet and every sentence still goes to the deep brain; with kinds it names them. Also fixed: the typed router's own read (`createTypedRouter`) ran the read's commands without the kinds filter; both router reads now go through `router.ts` `readKinds` :139. |

## Gate O: his order

| Item | State | What it is |
|---|---|---|
| O1 | DONE | Cause from Ty's file: a batch's two calls arrive 0 to 1 ms apart in any order (all 22 pair answers), and arrival order was kept. Fix: `Senses/AppleToolOrder.swift` (new; reads the session's transcript `.toolCalls` entries after the last prompt; stands alone and is typechecked by itself first, `scripts/tai-native/build.mjs` `toolOrderFlags` :154, flag `LOCAI_TOOL_ORDER`; a wrong spelling cannot stop LocAI Senses building) puts `toolCallOrder` in `respond`'s answer (`AppleModelModule.swift` :443, :470); `askToolsBy` :356 reads it (:375) and `inModelOrder` :342 reorders (`trace.order` is `'model'`). Else `wordPlace` :310: where each command's own words first come in his sentence (`'words'`). Else (the planner's note of 11:35) neither runs on this Mac: the turn goes on to the deep brain with both as `tried` (`orderLine` :422; `'unknown'`, :460). The stand-in `fixture-broker.mjs` sends `toolCallOrder` and, with behave `apple-tool-calls-reversed`, delivers the second call first; `apple-no-tool-order` sends none. |
| O2 | DONE | What the deep brain keeps (the planner's note). Private cloud: `scripts/locai-pcc-service.mjs` `readChatStream` emits each call after the stream by its index (:322 to :332): the model's order. OpenAI-style senders (`src/utils/api.ts` about :2751), Claude (`src/utils/anthropic.ts` about :1184) and Gemini (`src/utils/geminiInteractionsEngine.ts` about :793) hand a batch's calls over one by one, awaited, in the order written. The paid engine: `brains/paidBrain.ts` `onCall` sent only the first call and dropped the rest. Fixed: every call of the first batch is sent as its own `tool` event in the model's order, at most `MAX_PAID_CALLS` = 4 (:98; send at :136), ids `call_<id>`, `call_<id>_2`, and so on; the turn still ends there. Proven at the wire (fetch stubbed, real `sendClaudeMessage` and real `geminiTurn`) in `tests/live-session/v6888-s7-gate-o2.ts`, and through the deep seat both become one `runMacCommands` call in order; the old behaviour put back fails. See Kickoff corrections 3. |
| O3 | DONE | Per form and set, `<p>FirstMs` (the yes or no on a sentence that must not act: what such a turn pays) and `<p>CommandMs` (his sentence to the command in hand, median over the commands and pairs acted on). `simple`'s time is the yes or no plus its reader's own time (asked beside the kind question, so possibly a little long); `strict`'s is the yes or no plus the pair's wall time. |

## Gate S (track 2): one way of saying a date

| Item | State | What it is |
|---|---|---|
| S1 | DONE | `src/utils/tai/dateWords.ts`: `sayDate` :52 (full weekday and month, the day, the year only when it is not this year unless `year: 'always'`, the time when asked), `sayDateRange` :63, `sayTime` :28, `sayWeekday` :34, `sayDayOfYear` :40. en-US. |
| S2 | DONE | Every listed place now words its date with it (lines are the call sites): `origin/approvalSummary.ts` :8, :14, :18; `scribe/minutes.ts` :156; `scribe/scribeIntent.ts` :54; `scribe/minutesDelivery.ts` :165 (`minutesFileName` :60 KEPT: a file name); `capabilities/verifiedMemory.ts` :16; `capabilities/appleTools.ts` :67; `senses/readers.ts` :160 and :161 (a birthday :96 uses `sayDayOfYear`); `senses/calendarRange.ts` :15; `errands/days.ts` :28 (and `sayDays`; `dayOf` KEPT: a stored key); `senses/hostFirst.ts` :53; `senses/calendar.ts` :39, :47, :160; `save/saveThis.ts` :78 (a heading that is also the file name: converted; the saved file's name changes form, Ty's to say if he wants file names kept); `memory/handoverNote.ts` :57, :155; `brains/pccQuota.ts` :93 to :95 ("today", "tomorrow" and a weekday within the week stay relative on purpose; `dayOf` KEPT); `brains/pccServe.ts` :59; `brains/pccAccount.ts` :65. About 20 more places worded dates by hand and were converted (`now.ts` output unchanged; spoken `toLocaleString()` in `actionRecords`, `actionClaims`, `dispatch`, `reminderCreate`, `calendarIntent`; `calendarDraft`, `calendarReplyGuard`, `standing/today`, `standing/board`, `sleep/client`, `analyst/finding`, `analyst/cleanup` (ISO in UTC), `memory/packer`, `objects/objectDesk` (en-GB)). Guard: `tests/live-session/v6888-s7-date-words.ts` scans `src/utils/tai/**` outside `dateWords.ts`; its KEEP list has 8 entries, each with its reason (file names: `acceptance.ts` `acceptanceFileName`, `bench/runner.ts` `benchExportName`, `minutesDelivery.ts` `minutesFileName`; stored day keys: `errands/days.ts` `dayOf`, `pccQuota.ts` `dayOf`, `paidSpend.ts` `paidDayOf`; a value a program reads: `standing/live.ts` `isoDay`; and `calendarReplyGuard.ts` `key`, a comparison key never shown). |
| S3 | DONE | `src/utils/instructions/registry.ts`: a new entry for `dateWords.ts`; the `hostFirst.ts` and `handoverNote.ts` entries name the new forms. The replay judge was checked: `replay-lib.mjs` has no date wording; all 30 cases of `scripts/probe/replay-script.json` have no date in `has` or `hasNot`; `calendarRead` reads the route; a test holds it. The picks-up eval dataset's 16 handover fields were re-rendered. |
| S4 | DONE | Pushed as `2e3cabcf` `[skip ci]`; its files are not Track 1's. The CI run on the push before the pause checks it together with Track 1. The Track 2 agent had no Agent tool, so it wrote and ran its tests itself (rule 18 not followed; see Kickoff corrections 7). |

## PAUSE

| Item | State | What it is |
|---|---|---|
| PAUSE step 1 | DONE (written in RESUME) | Get the code and restart: Ty's steps, about 5 minutes, no private-cloud call. |
| PAUSE step 2 | DONE (written in RESUME) | The probe, on this Mac only, two commands (held set first, about 6 minutes; then the first set, about 8), no private-cloud call; then the two answer files. |
| PAUSE step 3 | DONE (written in RESUME) | Gate T, never yet tried: four sentences and the export (about 8 minutes, about 5 private-cloud calls). |
| PAUSE step 4 | NOT DONE | Waiting on Ty's receipts and files. The builder reads them, sets `TRIAL_COMMAND_KINDS` to the kinds that passed on both sets with the form the rule named, pushes, and writes step 4 in RESUME (trial switch on, then one sentence per passing kind and two that must not act). |
| PAUSE step 5 | DONE (written in RESUME) | Gate S's look: "What's on my calendar tomorrow?" once; she names the day in full (1 private-cloud call). |

## Gate L: on Ty's word after step 4

| Item | State | What it is |
|---|---|---|
| L1 | NOT DONE | Waiting on Ty's receipts, files and word (after step 4). Then: `LIVE_COMMAND_READ` is the form the rule names, `LIVE_COMMAND_KINDS` the kinds he rules live; the trial switch and the chip's note go; the word rules a live kind replaces go with their tests only if calendar event and reminder are among them. |
| L2 | NOT DONE | Waiting on Ty's receipts, files and word. The kinds not ruled live stay on the deep brain; this report then says per kind what missed, from the file. |
| L3 | NOT DONE | Waiting on Ty's word. Stale text named in the planner's PART147 section 693 is corrected in the files that session touches. This session's paperwork (RESUME, BUILD_STATE, CODEMAP, PROBE_KIT, TEST_DISPOSITION) is written for the pause. |

## Kickoff corrections found against the code

1. A1's first sentence ("every brain's Mac calls pass the same place, the deep brain's too") and its added sentence ("apply A1 grounding to the on-device command read only") conflict. Built as the added sentence: deep brain calls resolve "it" and names from the conversation, so they are not held to his words.
2. A2's "nothing in the checks asks again whether he named a browser" and its added sentence ("keep the on-device search check requiring a named browser or search engine") conflict. Built as the added sentence; c39 goes to the deep brain.
3. The planner's O2 note said the paid engine's second call never reaches LocAI. It did reach `onCall`: both engines catch what `onCall` throws and go on to the next call, so the second call was there and was ignored by `if (!called)`.
4. The run is about 14 minutes (from the file's own timings), so it is split in two commands (held set first), as A3 allows; the verdict still names the form from both sets.
5. The held set's guard found three collisions before any measurement; their text was rewritten by the same writer.
6. A4's old-declaration arm runs on the media and play commands and the sentences that must not act that the yes or no passed, not all 97 (time).
7. S1's "year only when it is not this year" clashes with the clock line and kept text (memories and minutes are read next year): `year: 'always'` is used there only. The Track 2 agent did not follow rule 18 (it had no Agent tool).

## Tests

New (rule 22 where a stand-in is involved):
- `tests/live-session/v6888-s7-gate-a.ts` (15): A1, A2, the four forms.
- `tests/live-session/v6888-s7-gate-o.ts` (7): O1 through the stand-in (reversed delivery with `toolCallOrder`; words; unknown runs neither).
- `tests/live-session/v6888-s7-gate-o2.ts` (6): O2 at the wire for Claude and Gemini, and through the deep seat.
- `tests/live-session/v6888-s7-date-words.ts` (7): `dateWords.ts` and the scan that holds it.
- `scripts/probe/replay-commands.test.mjs` (41): rewritten (rule 19).
- `scripts/tai-native/tool-order.test.mjs` (13): `toolOrderFlags`, the Swift source proofs for O1 and A6, the stand-in tagger's bounds, `fixture-broker`'s `toolCallOrder`.
- `scripts/probe/command-samples-held.test.mjs` (3): the held set's guard.

Rewritten (rule 19; each has a line in `docs/TEST_DISPOSITION.md` under "v6.8.8.8 session 7"): `tests/live-session/v6888-s6-gate-g.ts`, `v6888-s6-gate-d.ts`, `v6888-s6-gate-t.ts`, `v6888-s5-gate-f.ts`, `v6888-s4-gate-r.ts`, `v6888-s3-gate-r.ts`, `v6888-s3-gate-c.ts`, `v6887-s4-command-read.ts`, `v6887-s4-countdown.ts`, `v6887-s5-two-commands.ts`, `v6887-s5-decide-kinds.ts`, `v6887-s5-explicit-keep.ts`, `v6887-s4-paid-brain.ts` (one assertion: the paid answer's second call is its own `tool` event), `tests/mounted-ui/v6887-s4-checkup-rows.tsx`; and Gate S's: `v6861-scribe-session.ts`, `v6862-gate-s-r2.ts`, `v6874-continuity.ts`, `v6874-picks-up-skill.ts` with its dataset, `v688-gate-a-analyst.ts`, `v6886-s5a-gate-f.ts`, `tests/mounted-ui/v6886-s5a-today-errand.tsx`, `v6873-kept-objects-desk.tsx`, `tests/storage-integrity/v6873-memory-tiers.ts`.

The pass counts above are the builder's runs on Linux. On the CI Mac (run [48997211178](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48997211178)) every test file passed (379 of 380 quick-lane files; the one failure was the document-size check, fixed in the next push).

## Swift

Two Swift files changed: `scripts/tai-native/Senses/AppleModelModule.swift` (the `defer` after `takeWarm`, the prewarm answer, `toolCallOrder` in `respond`) and `scripts/tai-native/Senses/AppleToolOrder.swift` (new). The container has no Swift, so neither was compiled here. The CI Mac compiled LocAI Senses with both (run [48997211178](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48997211178): built in 42.6 s, no compiler error). Whether AppleToolOrder.swift's own typecheck passed (so that `-D LOCAI_TOOL_ORDER` was on) is not in the run's log or receipt; Ty's run says it: a receipt with `OrderModel` above 0 means it was on, all two-command answers under `OrderWords` or `OrderUnknown` means it was not. `build.mjs` changed, so every LocAI Mac app rebuilds at Ty's restart.

## Known

- Nothing in this session was tested on Ty's Mac.
- The command read stays off live (`LIVE_COMMAND_READ` null); the trial switch acts on no kind (`TRIAL_COMMAND_KINDS` empty), so every sentence still goes to the deep brain until Ty's numbers name the kinds.
- No grid dispatch and no merge. `package.json` stays 6.8.8.7.
