# v6.8.8.9 session 5: gate report

Built and checked on Linux; nothing here is owner-Mac acceptance. Kickoff [SESSION_5](SESSION_5.md) (saved unchanged, with the first line Ty asked repeated). No model download, no private-cloud or paid call from the container.

## Gate 0: Gemma holds a conversation, a failure says why, and each local model is counted apart

| Item | Status | Where |
|---|---|---|
| 0.1 LocAI Voice's exit says how it ended | DONE | `scripts/tai-native/exit-record.mjs` `exitCauseOf`, `jetsamSince`, `memoryWasLow`; `scripts/locai-tai-services.mjs` (the `helperExited` event carries `exit`; `/tai/speech/status` `lastExit`); `src/utils/tai/voiceStartFailure.ts` `voiceExitLine`, `voiceExitOf`, `voiceLostEntry` |
| 0.1b Her memory is known before she loads | DONE (figures from his records; the floor is provisional, measured at the pause) | `scripts/local-models.json` `memoryGb`, `stayUpFloorGb`, `prefixCacheTightGiB`; `scripts/locai-qwen-service.mjs` `roomVerdict`, `roomFor`, `useRoom`; `scripts/locai-doc-service.mjs` `releaseIdle` |
| 0.1c A dead helper does not end the conversation | DONE | `appleSpeechAdapter.ts` `onVoiceLost`, `textOnly`, `voiceDown`; `sessionProtocol.ts` event `voice.lost`, `TaiSessionV1.voiceLost`; `TaiConversation.tsx` `[data-tai-voice-lost]` |
| 0.1d The readiness walk starts the seated model | DONE | `taiReadiness.ts` (`qwenLaunch(profile)`, `seatedLocal`, ready only for that profile, row labelled with its name) |
| 0.1e Everything warm before he speaks; never an Apple voice | DONE in code; the memory at rest per profile is measured at the pause | `src/utils/tai/warmWalk.ts`; `TaiAppHost.tsx`; `host.ts` `warmLocalSeat`; `qwenResponder.ts` `warmStart`; launcher `appleAllowed = false`; `sayAloud.ts` (no `warmOrAppleMs`) |
| 0.2 A failed model start says why | DONE | worker `load()` names its step; service `failedStarts` per profile and `workerLines` (last 20); `localModels.ts` `localFailureLine`, `failedStartOf`, `noteLocalStart`; selector line `[data-tai-local-start]`; Diagnostics card; session error `localStart` (export) |
| 0.3 Her name is the profile's where the seat shows | PARTLY: the card, the selector, the deep-seat lines, route reasons, the turn chips, conversation list, Diagnostics, Health, Skills and turn list names are done; the rest of the sorted list is owed (below) | `localModels.ts` `name`, `seatedName`, `localNameOfKey`; `deepBrainNames.ts`; `modelConfig.ts` `modelCardFor` |
| 0.4 Each local model is counted apart | PARTLY: the turn record, the store, the check-up subject, Health's speed, the turn list's "who answered" and filter, the Diagnostics card and Candidates speeds are per model; the Skills table's columns and the use pane are owed | `turnRecorder.ts` `localModel`; `telemetry.mjs` `localKeyOf`, `localModels`; `evals.mjs` `localModel`, `useLocalModel`; `useCheckup.ts`, `InsightsSkills.tsx`, `InsightsHealth.tsx`, `turnsView.ts`, `InsightsTurns.tsx`, `CandidateSpeeds.tsx`, `TaiReliabilityCard.tsx` |
| 0.5 The folder card has a chooser | DONE | `locai-doc-service.mjs` `chooseFolderWith`, `POST /tai/docs/choose-folder`; `TaiRetrievalApprovals.tsx` `chooseFolder`; the save folder's sheet uses the same one |
| 0.6 Her prefix cache's ceiling | DONE: the bar is corrected | `locai-qwen-worker.py` `prefix_cache_ceiling`, `note_prefix_cache` (GiB); `local-models.json` `prefixCacheMaxGiB` |
| 0.7 The session's model is the seat's | DONE | `deepSeat.ts` `seatNow` |

### 0.1: how LocAI Voice ended

LaunchServices starts LocAI Voice, so macOS gives the launcher no exit status (`exit-record.mjs` says so since v6.8.7). The kickoff's "code and signal reached the launcher" holds for the legacy helper only (`locai-tai-services.mjs` `launch`, a child of the launcher). What is known for LocAI Voice, and how it is read now:

- `heartbeat`: LocAI ended it after it stopped answering (the supervisor's own kill).
- `crash`: macOS wrote a crash report for it newer than its launch (its signal number).
- `memory`: a JetsamEvent report newer than its launch names it (macOS ended it for memory), or no crash report while memory was low by the reading (pressure not normal, or less available than the stay-up floor).
- `locai`: LocAI stopped it. `unknown` otherwise.

The memory reading is the one `replay-qwen` takes: available MB from `vm_stat` and pressure from a running LocAI app (`system.resources`, never starting one). Lines: "LocAI Voice was stopped by macOS (memory was low: N GB free)", "LocAI Voice stopped unexpectedly (code N)", "LocAI Voice stopped answering, so LocAI ended it". An exit before the session connected is the start's failure with the same line (code `VOICE_EXITED`), so "The microphone didn't start" carries it too, with the exit's fields in its Activity row.

### 0.1b: room before a load

Needs, from his records: Qwen 4.98 GB (MLX peak, 12-18), Gemma 6.41 GB (12-17). The stay-up floor is **2.0 GB, provisional**: on 12-17 her voice lived with 2.7 GB available beside Qwen and died beside Gemma, about 1.4 GB less (near 1.3 GB). The pause measures LocAI Voice's and LocAI Senses' resident memory with her voice loaded (`insights-hardware-sample`: `voiceMb`, `sensesMb`), and the floor is set from that.

Before a launch the service reads available memory. When the need would leave less than the floor, LocAI first stops an idle document worker (the other local worker is already stopped on a switch), then starts her with her prefix cache's ceiling lowered to 0.5 GiB. Still short: she is not started (HTTP 507 `no-room`), and the line says the numbers and what would make room. The line is under her choice in the selector and is the conversation's error line. A start that needed room says so as the conversation's first line. The reading is taken only on the Mac with real workers (not with a stand-in worker or in tests).

### 0.1c: the conversation stays

When LocAI Voice ends mid-conversation: the reply in flight ends as text, whole (`response.text-only` reason `voice-lost`; what was heard stays in `heardMs`); the microphone is down; typing works (every sentence is shown, not spoken, while the voice is down); LocAI Voice is started once more and capture resumes if it was on. A second exit is said and not retried. No tunable of the voice path changed. Activity: "LocAI Voice stopped, and was started again" or "LocAI Voice stopped". The export keeps `voiceLost`.

### 0.1e: warm before he speaks

At LocAI's start (3 s after the page opens, as keep-ready did), in order and each finished before the next: LocAI Voice with her Pocket voice loaded; LocAI Senses; the local model in the seat, loaded with its stable start read (the conversation's own responder, then left loaded). Keep-ready's first pass follows the walk. The composer says "Getting ready: her voice, LocAI Senses, Gemma"; a voice start waits for the walk; a typed turn never does. She stays loaded while LocAI is open and she holds the seat (her tools on or off). Removed with their tests (rule 19): "Load the voice" (`pocketPreload`), "Use the Apple voice while warming up" (`appleWhileWarming`), the launcher's Pocket-to-Apple fallback (`appleAllowed` is false: a sentence her voice cannot say in time is held and shown), and a Say's "warm or Apple" wait (`warmOrAppleMs`). The model card no longer says an Apple voice stands in.

**Memory at rest per profile: NOT MEASURED (pause step 7b and 5).**

### 0.2: the failed start

The worker names the step its load stopped at (`load`, `self-check`, `probes`) and the seconds in. The launcher keeps the last failed start per profile until that profile next starts: `check` (folder or Python missing), `room`, `start`, `load` (exited before ready, or not ready within the deadline), or the worker's own step; with the last 20 lines its process wrote (the home folder written as ~). Checked: the worker prints only its protocol line; everything else in those lines is the runtime's own output, with no prompt text.

### 0.6: the prefix cache's ceiling

mlx-vlm 0.7.8 (`mlx_vlm/apc.py`, read from the released wheel): `memory_max_gb` is multiplied by 2^30, so the ceiling is 1 GiB = 1.074 GB, and `_make_room` evicts oldest-first (the pinned stable start last, `PinnedOrder`) to stay under it. The worker reported its resident size in decimal GB (÷ 10^9) against the ceiling's "1". So 1.05 to 1.07 GB was under the ceiling of 1.074 GB, not over it: it evicts, and it was the report's bar that was wrong. The worker now reports in GiB (`unit: "GiB"`). The ceiling is unchanged at 1 GiB for both profiles (`prefixCacheMaxGiB`), 0.5 GiB when room is short.

### 0.3: the sorted list

Short names: each profile has `name` ("Qwen", "Gemma"), shown and said where the seat is named; `label` is the selector's whole name.

Done in this gate:

- Route reasons (`reasonInBrainTerms`): a local turn's reasons name its local model. This covers every reason string in `hybridBrain.ts` and `router.ts` that says "Qwen".
- The card's title and its line (`modelCardFor`), `DEEP_BRAIN_LABEL.qwen`, `DEEP_BRAIN_SENTENCE.qwen`, `hybridLabel`, `deepLabelOf`. The turn chips ("Apple routed in 2.6 s → Gemma"), the conversation list (`brainOfTurn`), its dot and the usage pane (they compared the label with "Qwen": a fault, fixed with `isLocalName`).
- The deep seat's lines (`deepSeat.ts`: "is answering on this Mac", "have Gemma answer", "is not ready"), "Ask Gemma", the fallback lines (`TaiDeepFallback.tsx`).
- The local worker's readiness and errors (`qwenResponder.ts`; the launcher's "is not ready" and "is restarting" lines name the profile, and the page's lost-worker check reads them without the name), the readiness walk's row and line, the transcript note and the conversation's intelligence line (the model's label).
- Insights: the Skills table's column, "Also check", Health's process and speed rows, the turn list's labels and filter, the Overview's names, Candidates speeds, the Diagnostics card.

- Her parameters' heading (`SECTION_LABEL.qwen`), the Deep brain help (`deepBrainHelp`), the local-brain order ("Gemma first") and its reasons (`localBrain.ts`).

Owed to session 6 (seat-facing, still "Qwen"): `appleBrain.ts:79`, `deepChoice.ts:28`, `manifests.ts` (10, 12), `modelConfig.ts` (98, 100), `host.ts:88` `TRANSPORT_LABEL`, `localTextAdapter.ts` (9, 11), `appleSpeechAdapter.ts:1710` label, `senses/look.ts` (56 to 76, 445), `sessionEvidence.ts:143`, `qwenConductor.ts` (35, 74, 80, 83), scribe minutes (`minutesBrains.ts`, `minutesPipeline.ts`, `minutes.ts:174`), `insights/workbench.ts`, `perf/harness.ts:53`, `acceptance.ts`, `tuning/tuningSession.ts`, `insights/targets.ts`, `insights/verdicts.ts:118-126`, `bench/runner.ts`, `localSeat.ts` constants `QWEN_TOOLS_LABEL`/`QWEN_TOOLS_LINE` (superseded by `localToolsLabel`), and in components `TaiModelSettings.tsx:75`, `TaiAppHost.tsx` (446, 898), `TaiVisionEvidence.tsx`, `TaiReliabilityCard.tsx:117`, `TaiCloudLanes.tsx:42`, `TaiTuningWorkspace.tsx`, `TaiAlwaysOnPanel.tsx:44`, `TaiBehaviorEditor.tsx:9`, `InstructionRegistry.tsx:9`, `RoutingLab.tsx`, `InsightsWorkbench.tsx:14`, `TaiModelsLens.tsx:19`, `FeelsFast.tsx`, `InsightsTurns.tsx:107-109`, `InsightsOverview.tsx:46`, `PictureCompare.tsx`, `ApplePictureTrial.tsx:72`. Each becomes `seatedName()` (the seat now) or the turn's `localNameOfKey(route.localModel)`.

Qwen's own (stays): the Alibaba Qwen provider space and `registry.ts`; the Governor's Qwen (`src/utils/governor`, Decision Lab, `GovernorPreferences.tsx`: the Governor keeps its own Qwen); release notes (`Releases.tsx`); stored records and storage keys; suite and bench names; the retired Qwen3-TTS voice; model-facing persona, prompt and router text (`router/intents.ts`).

### 0.4: counted apart

A turn's record carries `localModel` (the profile key) when a local model answered; a record without one that the local seat answered is Qwen's. The store keeps `localModels` beside `models.qwen` (which stays the deep seat as a whole, so old readers and exports still read). The check-up's local subject runs on the model the run names (`localModel`), loaded before its first step; "On this Mac only" with "Also check" runs the seated model; each other installed model has its own button with its minutes. Owed: the Skills table's one column per local model (its results carry `localModel` now) and the use pane's rows.

### 0.5: the chooser

There was no folder chooser in LocAI (the save folder's sheet was typed too), so this is the first and only one: the Mac's own "choose folder" through `osascript`, opened by the launcher on his click; it answers the folder's path or that he cancelled. The documents card shows the chosen folder before "Approve this folder" is enabled; the save folder's sheet has the same button.

### Gate 0 tests

New: `tests/live-session/v6889-s5-gate-0.ts` (22), `tests/live-session/v6889-s5-gate-0b.ts` (7), `scripts/tai-native/evals-local-model.test.mjs` (3), `tests/mounted-ui/v6889-s5-gate-0-ui.tsx` (3). Each named test of the kickoff is among them: the start order (voice, senses, model, each after the last; the microphone waits), no path in an Apple voice (a reply, a Say), a stand-in LocAI Voice exiting with a signal mid-reply (streamed, and a reply said as one utterance), the room check with the numbers, a failed start at each step (line, selector, export), a made-up second profile named on the card, selector, loading line and tools switch, two profiles' turns in two series (a keyless record is Qwen's), the folder card with no known folder.

Faults the tests found, fixed: a reply said as one utterance (a responder that does not stream) stayed "speaking" when LocAI Voice ended under it (`onVoiceLost` ends it as text); the page and the store read a malformed `localModel` key differently; her parameters' heading, the Deep brain help and the local-brain order still said Qwen with Gemma seated.

Rule 19 rewrites are listed in `docs/TEST_DISPOSITION.md` (13 files).

Push check: `npx tsc -b` and `preflight.mjs` pass; 405 files from `PUSH_TEST_FILES`: all pass but 13 NOT RUN (Swift); `v6875-gate10-candidate-speeds.tsx` and `v684-local-text.ts` pinned the old Qwen-only row and note and were rewritten (rule 19), then pass.

## Gate B: the brief at LocAI's start

| Item | Status | Where |
|---|---|---|
| B1 A missed reminder is delivered once | DONE | `standing/startBrief.ts` `gatherStartBrief` (the queued notices are the missed list; a missed run a notice covers is not listed again); `standing/live.ts` `runStartBrief` (`consumeTriggerNotice` with `spoken` or `text-shown`); `triggers/nextConversation.ts` (a notice the shown brief holds leads no conversation) |
| B2 Said in her voice, shown where he looks | DONE | `runStartBrief` waits for the warm walk (`warmWalkDone`), says it through her Say (no Apple voice); when it is not said it is shown at the top of Today and on the Companion page (`StartBriefCard`) as well as in Mini TIA, until he closes it |
| B3 What is undelivered since he last looked | DONE | the start is Today's mark (`todaySeenAt`), else when LocAI was last open; notices, missed runs, Reminders due, jobs that finished, new models, what waits; delivered items are kept (`deliveredBriefKeys`) |
| B4 Its outcome on record | DONE | one TIA Activity row per start (`tia.start-brief`): said, shown or nothing to say, and why |

**B1, the cause.** When a Say or "Remind me" came due with LocAI closed, the launcher recorded the run as missed and queued a notice for his next conversation (`triggers.mjs` `keepSayForNext`). The brief read the missed runs only, so the notice led the first answer of his next conversation, whenever that came (12-13, 12-17). Now the notice is the brief's, consumed when the brief is heard (`spoken`) or when he closes it where it is shown (`text-shown`). While it is shown and not closed, the notice leads no conversation. Cut short, or never closed, it stays for the next brief.

**B2.** The brief is said only after LocAI Voice, her voice, LocAI Senses and the seated model are warm. "Cannot be said" is quiet hours, a conversation already live, his Stop, or her voice not ready: then it is shown on Today, the Companion page and Mini TIA. Closing it anywhere closes it everywhere and delivers it.

**B3.** Nothing is fetched from the web for it.

**Gate B tests.** Push check: `tsc -b` and `preflight.mjs` pass; 481 files from `PUSH_TEST_FILES` (based on the last CI commit, so Gate 0 is in it too) all pass but 11 NOT RUN (Swift). New: `tests/live-session/v6889-s5-gate-b.ts` (5), `tests/mounted-ui/v6889-s5-gate-b-ui.tsx` (2): a missed Say with LocAI closed is in the next start's brief once (its notice and its run are one item), said and consumed, and does not lead the next conversation; cut short it is shown, held from conversations and in the following brief; a brief that cannot be spoken (a live conversation, quiet hours) shows on Today, the Companion page and Mini TIA, and closing it anywhere delivers it; the brief waits for her voice; nothing missed writes one row "nothing to say" and says nothing. Rule 19: `v6887-s4-her-day.ts` (the template's words, the start's mark, delivery on close). A fault the tests found, fixed: a missed run that a notice covered came back in a later brief after the notice was consumed (its key is now delivered with the notice). Quiet hours are read when the brief would be said (after the wait for her voice), on purpose.

## Gate H: her hands in Notes, by cause (Swift)

| Item | Status | Where |
|---|---|---|
| H1 A typing refusal carries its reason code and numbers | DONE | `HandsExecutor.swift` acquire (`HandsError.diagnosed(.notReadyForText, …)` with `ready`, `role`, `places`, `visited`, `walkMs`, `cutShort`, `byTime`, `waitedMs`); `HandsFront.swift` `HandsPlacesWalk`; `HandsRules.swift` `handsReadyCodes`, `NOT_READY_FOR_TEXT`; `hands-acts.mjs` `HANDS_READY_CODES`; `appHands.ts` `typingReadyOf`; `mac/commands.ts` → `route.macCommand.hands` (and the export, which keeps the route) |
| H2 The probe names the case | DONE in the probe; the result is his Mac's | `hands-front.mjs` page `/notes-like.html` (a list with the focus beside one text area), checks `notesLikePlaced`, `notesLikeTyped` (`NOTES_LIKE_NOT_TYPED`), numbers `typingNumbers` |
| H3 A walk cut short by time says so | DONE | `handsNotReadyLine("walk-out-of-time")`: "I ran out of time looking for where to type in Notes." |
| H4 Typing into a web page after she places the cursor | Cause named as far as Linux can: the read-back, below; to be proven at the pause | `HandsFront.swift` `handsReadBackLate`; `HandsExecutor.swift` insert reports `readBackTries`; probe numbers `onePlaceAxCode`, `onePlaceReadBackTries` |
| H5 A failed ask does not teach her to stop | DONE | the refusal she is told is one plain clause: "There was nowhere to type in Notes that she can use: click where the text should go." No wording about trying again was added to her instructions. |
| M1 Play when Music is closed | NOT CHANGED | Ty tests it while this session builds; no export showed `played: false` with `launchedMs`, so nothing rides with this rebuild. |

**H1.** Before, a typing refusal at `acquire` sent no details (`HandsExecutor.swift` caught `refused` and left acquire uncoded), and the default line "offers no text insertion she can use" was said for three different readiness codes. Now every typing refusal before anything is typed is coded `NOT_READY_FOR_TEXT` with: the readiness code (`no-focused-field`, `not-a-text-field`, `no-insertion`, `no-window`, `no-document`, `dialog`, `sensitive-field`, and the walk's own `no-place`, `places-many`, `walk-out-of-time`, `cursor-not-placed`), the focused element's role (an Accessibility role word), the places found, the elements visited, the walk's ms, whether it was cut short and by time, and the readiness wait. Codes and counts only.

**H4: what is known.** `ONE_PLACE_NOT_TYPED` on his Mac: the cursor was placed (`placedCursor`), so the failure is at the write or its read-back. The write is one Accessibility insertion, read back at once from the field's value. A web page's text area in Chrome reports its new value to Accessibility from the page's own process, a moment after the write, so a read at once can see the old value and the step reads "uncertain". The read-back is now read again, at most five more times 100 ms apart (never written again), and the number of reads is reported. If the pause shows `onePlaceReadBackTries` above 1, that was the cause; if the read-back still fails (`0`) with `onePlaceAxCode` 0, the write itself did not reach the page, and the next session starts from those numbers.

**Only his Mac can prove:** the Notes-like page and the web page in practice Chrome (`hands-front`), and "Type milk and eggs in notes." in Notes with nothing clicked, whose numbers now name the step.

**Gate H tests.** New: `tests/live-session/v6889-s5-gate-h.ts` (6: the route's `macCommand.hands` and her line for no place, out of time and two places; a typing that works carries none; codes and counts only); new cases in `scripts/tai-native/fixture-senses-hands.test.mjs` (the stand-in's details read the same list, rule 22), `scripts/tai-native/hands-acts.test.mjs` (the codes and lines equal Swift's; the three failure lists equal and end with `NOT_READY_FOR_TEXT`), `scripts/probe/hands-front.test.mjs` (the Notes-like step, `typingNumbers`), `tests/support/hands-rules/main.swift` (the CI Mac runs it). Rule 19: `fixture-senses-hands.test.mjs` (no-insertion is `NOT_READY_FOR_TEXT`), `v6888-s9-gate-h.ts` (its line), `v6888-s10z-gate-f-hands.ts` (two source pins), `hands-front.test.mjs` (its order, pages and grant count). A fault the tests found, fixed: the probe's numbers made its receipt 66 metrics, past the 64 a receipt keeps (now five per attempt). Push check: `tsc -b` and `preflight.mjs` pass; 291 script tests and 224 suite files pass; 33 NOT RUN (Swift).
