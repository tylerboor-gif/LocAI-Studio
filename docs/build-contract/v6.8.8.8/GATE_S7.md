# v6.8.8.8, session 7 and session 7B: session 7B closed at Gate L, CI pending on the last code push (Gates V, A, O, S built in session 7; Gates C, F and L built in 7B; PAUSE 2 not run)

Base: `05924cb0` (session 6's close; its code tip `d896dcc0`). Branch `claude/keen-faraday-rs7esi`. Kickoff [SESSION_7](SESSION_7.md) (version 2 of 12-12 10:25 ET, with the planner's two notes of 12-12 11:35: Gate O1 "unknown" runs neither; O2 the paid engine's second call). Built and checked on Linux; nothing here is owner-Mac acceptance. `package.json` stays 6.8.8.7. The on-device command read stays off live (`LIVE_COMMAND_READ` is null) and the trial switch acts on no kind (`TRIAL_COMMAND_KINDS` is empty).

## Commits and CI

| Gate | Commit | CI |
|---|---|---|
| V | `c8ee524b` | `[skip ci]` |
| work in progress | `a79b2930`, `5442eb80`, `7ac10739`, `44a87b20`, `a027605b`, `69454115`, `65cfe7b7` | `[skip ci]`: Gate A and Gate O's code, the probe split in two commands, the planner's two notes, and the tests as they were written |
| S | `2e3cabcf` | `[skip ci]`. It is the Track 2 commit `59b40565` cherry-picked, with the skip marker added to its message, so the one CI run is the push before the pause. |
| O, with the PAUSE in RESUME | `4cfb62c3` (runs CI) | run [48997211178](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48997211178) **failure** on one check: the quick lane ran 380 files, 379 passed, 0 flaky, 0 escalations; the one that failed is `scripts/check-no-artifacts.mjs`, DOC_SIZE: `docs/TEST_DISPOSITION.md` was 530 KB (a document is at most 512 KB; this session's lines took it over). Everything else passed: receipt VALID, typecheck and build, LocAI Senses built (42.6 s) with the other three apps, the Swift-only tests 19 of 19, the preflight, the model integration tests 8 of 8, the browser simulation 32 of 32. |
| the fix | next commit (runs CI) | v6.8.8.7's rule-19 lines (74 KB, closed and merged) moved word for word to `docs/build-contract/v6.8.8.7/TEST_DISPOSITION.md` with a pointer in their place (house rule 11); the page is 469 KB; `check-no-artifacts` OK. Its run [48998988911](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/48998988911) **success**, 16:40Z to 16:54Z on 12-12: receipt VALID, 14 pass, 0 fail, 0 not run (the LocAIEvals package check N/A: needs full Xcode; the two Chromium checks N/A: browser unchanged); quick lane PASS, 380 files, 379 passed, 0 failed, 0 escalations, 1 flaky (`tests/surface-parity/source-iterative-authority.tsx`, failed beside other lane processes and passed alone; not this session's file), planned from the last green run `b9de4eb2`; LocAI Senses built (49.7 s); the Swift-only tests, the preflight and the model integration tests passed. **The session's green tip is `aa852729`.** |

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

## Session 7B (kickoff SESSION_7B.md)

Kickoff [SESSION_7B](SESSION_7B.md) (revised 12-12), a fresh session that closes session 7. Built and checked on Linux; nothing here is owner-Mac acceptance. `package.json` stays 6.8.8.7. Closed at Gate L: the on-device command read is live as `simple` for six kinds (`LIVE_COMMAND_READ`, `LIVE_COMMAND_KINDS`, `router/commandRead.ts` :40 and :47), behind his switch. Lines below are in the files as they stand at the commits named.

### Commits and CI

| Gate | Commit | CI |
|---|---|---|
| C | `0dcef40b` | `[skip ci]` |
| F, work in progress | `abbbc80d` | `[skip ci]`: the code of F1 to F7 |
| F, work in progress | `9cf55566` | `[skip ci]`: F7's tests; `actQuestionTimeLeft` removed (the probe's time-left arm is gone, so nothing asked it) |
| papers | `c9d44960` | `[skip ci]`: this section, RESUME at PAUSE 1, BUILD_STATE, CODEMAP, PROBE_KIT |
| F, work in progress | `6c5b65e4` | `[skip ci]`: the scripts side's tests and the app side's (`tests/live-session/v6888-s7b-gate-f.ts` new, 14; nine files rewritten, rule 19; registered in `suites.ts`) |
| F whole, PAUSE 1 | `faa8b58d` (runs CI) | CI: run [49019045344](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/49019045344) on `faa8b58d`: **green** (success, 19:55Z to 20:07Z on 12-12). Receipt VALID: 14 pass, 0 fail, 0 not run, 3 N/A (the LocAIEvals package check, NEEDS_FULL_XCODE; the two Chromium checks, BROWSER_UNCHANGED). Quick lane PASS: 245 files, 245 passed, 0 failed, 0 flaky, 0 escalations, 3 deferred, 314 s, planned from the last covering run `aa852729` (run 48998988911), nothing carried. Typecheck 0 errors; production build; LocAI Senses built in 51.2 s (Voice 17.4 s, Browser 5.8 s, Shape 2.8 s); the Swift-only tests 19 of 19; preflight 801 tests OK; model integration 8 of 8; LocAI Browser simulation 32 of 32; native simulations passed; design lint pass. **The session's green tip is `faa8b58d`.** Before it: `npx tsc -b`; `node scripts/preflight.mjs --runs-ci` (metadata pass, no skip marker, hygiene OK); the tests written or edited, each passed on Linux (the scripts side 109 of 109 on its named files and 1096 of 1097 over `scripts/tai-native` and `scripts/probe`, one neither passed nor failed; the app side per file in TEST_DISPOSITION). |
| papers | `7332773a` | `[skip ci]`: the green run on `faa8b58d` in GATE_S7, BUILD_STATE, RESUME, AGENTS |
| L, work in progress | `61980f54` | `[skip ci]`: Gate L's code (`simple` live for six kinds behind his switch; the other seven forms, the word rules and the trial gone) |
| L, tests, and the push after Gate L's tests (runs CI) | the tests commit, then the push | CI: pending. The last code push; its run is not read yet. Nothing of Gate L was tried on Ty's Mac. |

### Gate C: CI

| Item | State | What it is |
|---|---|---|
| C1 | DONE | `scripts/preflight.mjs` with `--runs-ci` (:187) now also runs `scripts/check-no-artifacts.mjs`, through a new export `runsCiHygieneProblem` (:107; `repositoryProblems` is the other new export) and refuses the push with `PREFLIGHT_HYGIENE`. Cause: run 48997211178 went red on the document-size check alone, and the preflight did not look at it. Tested in `scripts/preflight-skip.test.mjs`. |
| C2 | DONE | `scripts/ci-last-failed.mjs` `baseCandidates` :42 and `baseOf` :51: a finished red run whose lane completed and covered the branch is a base, as a green one is. Its failed files are carried (in `main`'s runs the lists are unioned). Tested with the 12-12 pair: red `4cfb62c3` (run 48997211178) and `aa852729`, whose lane would plan from it. `scripts/probe/probes/ci-quick-lane.mjs` `BASE_WORDS.green` :31 says "last covering run (green, or red with its failures carried)". `scripts/ci-last-failed.test.mjs` rewritten. |
| C3 | NOT DONE | Not a bounded change. A step outside the lane would answer N/A from an earlier run's pass only if each step's own inputs are named and the base run's per-step results are read. No step records its inputs today, and the receipt does not keep per-step results in a form that can be read back. The kickoff says to write it NOT DONE with the reason. |
| C4 | DONE | House rule 20 rewritten (`docs/HOUSE_RULES.md`:24): "Ty pulls only a green tip" and "holds the next push until it ends" are out. The builder never waits on a run; a `[skip ci]` push cancels nothing; a red run's passes count, and its fix's run runs again what failed and what changed since. |
| C5 | DONE | The rule-19 lines of v6.8.8.2, v6.8.8.4, v6.8.8.5 and v6.8.8.6 are moved word for word to `docs/build-contract/<version>/TEST_DISPOSITION.md`, with a pointer in their place (rule 11). v6.8.8.3 had no section of its own. `docs/TEST_DISPOSITION.md` went from 469 KB to about 202 KB of 512. Those four folders hold only that file on this branch; they move to the archive branch at v6.8.8.8's close. |

Tests: `scripts/ci-last-failed.test.mjs` (rewritten) and `scripts/preflight-skip.test.mjs` (extended): 57 pass, with the ci-stage and check-no-artifacts tests.

### Gate F: the read finished

Lines are in `src/utils/tai/router/commandRead.ts` unless said.

| Item | State | What it is |
|---|---|---|
| F1 | DONE | A play's name. `playDeclaredValues` :339 reads the play tool's own declared values (its `app` and `what_is` values) from the declaration; `playNameCheck` :344 refuses a play whose name (`what`) is one of them. `what_is: "unsure"` stays valid when `what` is a real name. It is called with the other checks in `settle` (:539); the turn goes on with `tried`. In Ty's files this stops n14, p12, h-c29 and h-n11 and no right command. |
| F2 | DONE | A play that belongs in a browser. (a) `SEARCH_ENGINES.youtube` in `src/utils/tai/mac/macCommand.ts` :103. (b) `namesBrowserOrEngine` :355 and `browserPlayCheck` :366: a lone `play` or `media` command read from a sentence that names one of his browsers or an engine LocAI holds is not a command when no `browser` command came with it on that turn; a mixed pair is not blocked. (c) Samples: c52 and c53 in `scripts/probe/command-samples.json`, h-c52 and h-c53 in `command-samples-held.json` ("Open Chrome and go to YouTube and play ..."). A Sonnet agent that had seen neither `src/` nor the first set's new ones wrote the held two; it reworded h-c53 once, because the held-set guard found six words of it in `commandRead.ts`. Both sets are now 53 commands each. Checked on the first set only (not the held set): no right command of the first set is stopped by F1 or F2. The first set's sentences that must not act and name a browser or an engine are n16 and n19. |
| F3 | DONE, then measured and removed in Gate L (the second opinion did nothing: L2) | A second opinion that names the act. `CONFIRM_INSTRUCTIONS` :88 is one fixed string; `confirmQuestion` :90; `actWords` :95 says LocAI's own wording of the act; `confirmPrompt` :110 sends his sentence and "Proposed action: ..." inside the prompt. `readCommand` asks it after the checks for the confirm forms (:599); a no stops the turn (`why: 'confirm: no'`). `CommandAsk` takes the prompt, and `router.ts` `appleCommandAsk` :95 sends it. `prewarmCommandRead` (`router.ts` :137) prewarms the lean yes or no and the second opinion, once each. Swift: `AppleModelModule.swift` `decide`'s warm slot also refills when the instructions were prewarmed before (`decideWarmKnown` :253, `warmKnown` :271, used :568), so every ask after the first runs on a prewarmed session. `strict`, `strictRequired`, `kindQuestion` and `KIND_FAMILY` are gone with their tests (rule 19; lines in `docs/TEST_DISPOSITION.md`). `actQuestionTimeLeft` (session 7's A4 time-left arm) is gone from `commandRead.ts` too: the probe no longer asks it, so nothing did (rule 19); the probe keeps the lean yes or no as its decide-only arm. Note: the app itself never prewarmed the yes or no before; only the probe did. |
| F4 | DONE, then measured and removed in Gate L (the first-batch reading did not make browser clean: L2) | Where the read ends. Swift: `appleToolCallBatch` (`Senses/AppleToolOrder.swift` :69, under `LOCAI_TOOL_ORDER`, typechecked alone first as before) reads the turn's `.toolCalls` entry from the transcript; `AppleToolSink.batchOf` (`AppleModelModule.swift` :57, set :322, used :78) puts `batchCount` and `batchIndex` on each `toolCall` chunk. TypeScript: `batchOf` :413, `firstBatchOf` :422 and `askToolsBy`'s `firstBatch` :432 (:453): no tool is answered, the read ends when the whole batch is in, and the session is closed. Without a batch, today's whole read stands (the calls before any answer taken, at most two). The stand-in `scripts/tai-native/fixture-broker.mjs` runs a turn's calls at once, with the batch (rule 22). n19 (the guard this removes): whether the first-batch forms acted on it is in each batch form's `StartMask` on the first set and in `command-read.jsonl`; the confirm-batch forms say whether F3 stopped it. |
| F5 | DONE, then measured; seven of the eight forms removed in Gate L, `simple` kept (L1, L2) | The forms. Eight: `simple`, `simpleRequired`, `simpleBatch`, `simpleRequiredBatch`, `confirm`, `confirmRequired`, `confirmBatch`, `confirmRequiredBatch` (`COMMAND_READ_CANDIDATES` :32); `FORM_PARTS` :37 has three parts, `required`, `confirm`, `batch`. The probe asks the yes or no once per sentence; each reader once (its whole reply; the batch forms read the first batch from the same answer); the second opinion once per distinct act. 16 form steps (eight per set) and `replay-commands-verdict`; the `-slips` and `-strict` steps, A4's arms, the kind question and the time-left arm are gone. Every step holds at most 64 numbers (tested). |
| F6 | DONE, and it named `simple` (Gate L) | The rule, set before the run: `passingBoth` (`scripts/probe/probes/replay-commands-lib.mjs` :153), `cleanRight` :160, `chooseForm` :164. The form named is the one whose clean kinds hold the most right single commands on both sets together; on a tie the faster; none clean: nothing goes live. A kind is clean in a form when no false start and no wrong action named it on both sets, it was acted on at least once, and the yes or no's median stays under 500 ms. `TRIAL_COMMAND_READ` is `'confirm'` until the run names a form; `TRIAL_COMMAND_KINDS` is empty. |
| F7 | DONE | Who read a turn. `src/utils/tai/conversationBrains.ts` `whoReadLabel` :14 and `brainOfTurn` :25 (using `deepLabelOf` from `brains/deepBrainNames.ts`) name who read it and who did it for the private cloud, Cloud Pro, the paid brain and the on-device read. `src/components/insights/turnsView.ts` `whoLabel` :15 reads it, so a turn a deep brain read and LocAI ran no longer says "Rules only". `sessionEvidence.ts` :139 (`turnRefs`) reads `brainOfTurn`. The Turns filters say "Deep brain" and "Apple then the deep brain" (`turnsView.ts` `whoAggregateLabel` :31, used in `InsightsTurns.tsx`). No new test file: the F7 tests are in `tests/live-session/v6884-gate-b-truth.ts` (new test `v6888.s7b.f7…`, 7 of 7) and `tests/mounted-ui/v6872-insights-turns.tsx` (the filters' new words); F2a's YouTube address is in `tests/live-session/v6888-s3-gate-c.ts`. |

Lesson 28 (find every sentence a guard stopped before removing it): the kind question's own stops (`strict`'s 1 and 0 false starts against `simple`'s 3 and 0) are in Ty's two answer files, which the builder did not have. F3 is what is measured in its place.

### PAUSE and Gate L

| Item | State | What it is |
|---|---|---|
| PAUSE 1 | DONE (written in RESUME) | Get the code and restart (about 5 minutes); the probe, two commands (about 20 minutes: held set first, then the first set; no private-cloud call); the two answer files. About 10 minutes each: Ty's receipts on issue #101 had the held set at 17:08 to 17:17 and the first set at 563 s; this run asks the same yes or no and the same two readers a sentence, plus the second opinion about once or twice for each sentence that said yes. |
| PAUSE 2 | not run: Ty's word went to Gate L | Ty read the receipts and files at `7332773a` and, on 12-12 at 16:15 ET (the planner's note at the end of SESSION_7B), ordered Gate L without PAUSE 2. The spoken check of the six kinds, two sentences that must not act, and "What's on my calendar tomorrow?" (Gate S's look, still owed) move to session 8's pause. |
| L1 | DONE | `src/utils/tai/router/commandRead.ts`: `LIVE_COMMAND_READ` is `'simple'` (:40) and `LIVE_COMMAND_KINDS` is timer, browser, calendar_event, reminder, open_app, play (:47). Ty ruled open_app and play live on 12-12 at 15:55, knowing h-n03 and h-n19. Gone with their code: the second opinion (`confirm`) and its prewarm (the yes or no's prewarm stays: `router.ts` `prewarmCommandRead` :137); the required reader (Swift `Senses/AppleRequiredTools.swift` deleted, `build.mjs` `requiredToolsFlags` gone, the Swift `open` no longer takes `toolMode`); the first-batch reading (Swift `appleToolCallBatch` and `appleCanonicalJSON`, the sink's `batchOf`; TypeScript `batchOf`, `firstBatchOf`). Kept: the model's order (`AppleToolOrder.swift` `appleToolCallOrder`) and `decide`'s self-healing warm slot. `TRIAL_COMMAND_READ` and `TRIAL_COMMAND_KINDS` are gone. The probe keeps the live form only: steps `replay-commands`, `replay-commands-held` and `replay-commands-verdict`; the verdict now says the live kinds and which are not clean (`cmdLiveKinds`, `cmdLiveKindsClean`). About 6 minutes a set. The tests pinned to the removed forms went with them (rule 19; lines in `docs/TEST_DISPOSITION.md`). Swift changed, so LocAI Senses rebuilds at Ty's restart; the container has no Swift, so nothing of it was compiled here. |
| L1b | DONE | The switch is the control and no longer a trial. `router/intents.ts` `commandReadOn` and `setCommandReadOn` (on by default, kept on this Mac); `src/components/insights/CommandReadSwitch.tsx` (was `DeepTrial.tsx`): TIA > Check-up > Skills, "Read your Mac commands on this Mac"; its line names the six kinds. Off: every sentence goes to the deep brain, as before this session. The trial (`setDeepTrial` and the rest) and the chip's trial note (`TiaQuotaChip.tsx`) are gone. Session 8 replaces the switch with one pill per kind. |
| L1c | DONE | The word rules are gone: `calendarCreateRequest` (`senses/calendarDraft.ts`), `reminderCreateRequest` and `withReminderRequests` (`senses/reminderCreate.ts`). `withCalendarRequests` (`senses/calendarIntent.ts`) keeps "add it again" and the honest move, change and delete refusal. `host.ts` no longer wraps with `withReminderRequests`. The drafts stay. Note for Known: with the word rules gone, in a mode with no on-device read in front (Qwen alone, Apple alone, typed chat), "remind me to ..." now reaches the brain and its `add_reminder` tool, not a word rule. |
| L2 | DONE | Below. |
| L3 | DONE for what was found; the planner's PART147 section 693 itself was not given to this builder | Stale text found in the files Gate L touched was corrected: the comments in `router.ts` and `brains/hybridBrain.ts` about "two small questions" and the trial, and the header of `router/commandRead.ts`. Anything section 693 names that is not in those files was not seen. |

### L2: what held each kind back, and the forms removed

From Ty's two answer files at `7332773a` (held set run about 20:35Z on 12-12, the first set after; receipts on issue #101), under `simple`. Nothing of this was tried on Ty's Mac beyond that probe.

- First set: commands right 37 of 53, pairs right 10 of 12, false starts 0 of 34. Held set: commands right 40 of 53, pairs right 9 of 12, false starts 3 of 34.
- False starts under `simple`: held h-n03 (opened Maps), h-n12 (ran the shortcut Yurt Lights Off), h-n19 (played a held name). First set: none.
- Wrong actions under `simple`: c07 (media: paused on "Resume the music."). c23 and h-c06 were timers of the right length with the label left out (not wrong).
- Right commands per kind under `simple`, both sets together: open_app 11, media 6, play 11, timer 16, shortcut 10, browser 16, calendar_event 3, reminder 4.
- Clean kinds on both sets: timer, browser, calendar_event, reminder (39 right commands). `confirm` tied at 39 and was slower.
- The yes or no on sentences that must not act: 402 ms (first set) and 440 ms (held set), median. Sentence to command in hand, median: `simple` 2,365 ms (first) and 2,592 ms (held).

| Kind | State | Sentences that count against it |
|---|---|---|
| media | stays on the deep brain | c07: paused on "Resume the music." |
| shortcut | stays on the deep brain | h-n12: ran the shortcut Yurt Lights Off on a remark |
| open_app | live (Ty's ruling) | h-n03 opened Maps on a sentence that must not act |
| play | live (Ty's ruling) | h-n19 played a held name on a sentence that must not act |
| timer, browser, calendar_event, reminder | live, clean on both sets | none |

The four YouTube sentences (c52, c53, h-c52, h-c53) were read as opening YouTube as a page plus a play in Music, and refused as "a page with no address"; none became a play.

The forms removed, with their numbers, so nobody builds them again without knowing:

| Form | What it did | Numbers |
|---|---|---|
| First-batch reading (`simpleBatch`) | The read ended at the first batch of calls | Calendar events 7 of 8 (`simple`: 3); 1,821 ms first and 1,953 ms held (about 0.6 s faster). But n19 ("How do I clear the cache in Firefox?") became a Firefox search for "cache" (a false start), so browser was not clean in it. LocAI Senses knew the batch on 136 of 137 reads (the Swift batch reading worked); the model's own order put 19 pairs in order (10 first set, 9 held). |
| Second opinion (`confirm`) | A second question naming the act | Asked 49 times (first) and 53 (held). It said yes on every false start (h-n03, h-n12, h-n19) and no on one right command a set (c04, h-c41). 2,703 ms first and 2,972 ms held. |
| Required reader (`simpleRequired`) | Apple's required tool mode | One more false start (h-n13, opened Photos); wrong h-c28 (opened Spotify on "Hit play on Spotify.") and h-p09 (a search with engine Spotify). Media 7, calendar_event 5, reminder 5. 2,177 ms first and 2,384 ms held. |

### Swift

Two Swift files changed in 7B: `scripts/tai-native/Senses/AppleModelModule.swift` and `scripts/tai-native/Senses/AppleToolOrder.swift`. The container has no Swift, so neither was compiled here. The CI Mac compiled LocAI Senses with both Swift changes in run [49019045344](https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/49019045344) (51.2 s, no compiler error). The log does not say whether `AppleToolOrder.swift`'s own typecheck passed, so whether `LOCAI_TOOL_ORDER` was on; Ty's run says it (BatchKnown above 0 and OrderModel above 0 in the receipt mean it was on). Ty's Mac rebuilds LocAI Senses at restart.

### Known

- Nothing in session 7B was tested on Ty's Mac.
- Gate L: `simple` is live for six kinds behind his switch (on by default). Nothing of Gate L was tried on Ty's Mac; its CI run is pending. Swift changed, so LocAI Senses rebuilds at his restart.
- With the word rules gone, in a mode with no on-device read in front (Qwen alone, Apple alone, typed chat), "remind me to ..." now reaches the brain and its `add_reminder` tool, not a word rule.
- Still owed: the spoken check of the six kinds and "What's on my calendar tomorrow?" (session 8's pause).
- Lesson 28 above: the kind question's stops were not visible to the builder.
- No grid dispatch and no merge. `package.json` stays 6.8.8.7.
