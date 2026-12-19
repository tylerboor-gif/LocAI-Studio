# v6.8.8.9 session 9: gate report

Built and checked on Linux; nothing here is owner-Mac acceptance. Kickoff [SESSION_9](SESSION_9.md) (kickoff v2, saved unchanged). No model download, no private-cloud or paid call from the container, nobody on Ty's Mac.

## Scope

| Item | Status | How, or why not |
|---|---|---|
| 0.1 Every probe run keeps its own receipt | built as written | `kit.mjs` `runStamp`, `outboxPath(root, commit, stage, startedAt)` (`<commit>-<stage>-<YYYYMMDD-HHMMSSmmm>.json`), `outboxRuns`, `newestOutbox`; `receipt.mjs` `receiptKey(…, stamp)` ends `:run.<stamp>` so each run posts its own comment, `fullStageKeyPattern`, `sanitizeRun` and the receipt's optional `run` (steps asked, `--only`, `--with-calls`, `--only-list`, `--model`), its line in the comment; `verify.mjs` checks the newest run; `--resend` sends the newest; KIT_VERSION 1.2.0 |
| 0.2 A record of every local model load | built as written | new `scripts/local-loads.mjs` (`.locai/tai/local-loads.jsonl`, last 50): a `load` row at a worker's first ready health (when, model, seconds, memory and pressure before, each feature on or off with its reason, the load probe's reused tokens, the kept check's two numbers, prime supported and why), an `off` row when a feature that was on goes off (the worker's reason), a `kept-check` row; `locai-qwen-service.mjs` observes every health it reads, `GET /tai/local/loads`. Each local turn's route carries `warmRead.why` (≤120 characters) beside `warmRead.code` (`qwenResponder.ts`). Nothing about how the cache behaves changed |
| 0.3 Typing lands where he said; a cure finishes the job | built as written | `commandRead.ts` in_app gains `app` (`inAppNamed`: the open_app name check, `inAppOf`); `router.ts` `readCommandsFirst` returns `inApp`; `hybridBrain.ts` passes `actApp` with `actExpected`; `deepTools.ts` `withReadApp` (a type_text or press with no app, or an app not his word, takes the read's app); after a cure's steps all succeed and none was the stopped command's kind, the stopped command runs again once in that app, and its own line is the one said (`cure.again` on the route) |
| 0.4 A turn that answers her question is not read | built as written | `commandRead.ts` `answersHerQuestion` (her last reply's last mark is "?", and it is the last reply in the conversation); `hybridBrain.ts` skips the read and the deep brain answers; route `commandFirstSkipped: 'answers-her-question'` |
| 0.5 Documents | built differently (one part) | Headers, footers (first-page and even-page when set) and text boxes are parts, marked `where`/`section`, written back in place (`locai-doc-worker.py` `story_units`, `section_stories`, `text_box_units`; `inPlay.ts` `partLine` names them). The PDF path: `PDF_OFFER_LINE`, one card (`askPdfCopy`, `tai_document_pdf_copy`, both names and every change shown), then `create` of a Word file and `export` of a new PDF, one folder card at most. **Differently:** the edit is applied to the PDF's parts as the Word file is created (`pdfPartsEdited`), so one .docx is made rather than a copy and a "v2". Preview opens `PreviewPane` (`src/components/PreviewPane.tsx`, through `utils/preview.ts` `openPreview`, which now takes the file's bytes). `rollingSummary.ts` `cutOffReply` keeps a reply cut at its limit (finish reason `length`/`max_tokens`), with no call and no finished sentence, out of the carry and the summary |
| 0.6 The sleep pane lists every pass | built as written | Cause found: a pass he started resumed the pass left open at 9:02 (its row keeps its own start time), nothing said who started either, and the list read once at mount and never after "Run sleep now". Fixed: the plan row carries `by`, a resume is journaled with who resumed it, history gives `by`, `resumed`, `lastAt` (the list's order) and `teachers` (who was asked, how many, what differed); `SleepHistory` shows who started each pass and re-reads after a run (`refresh`) and every 60 s |
| 0.7 The star leaves the stage | built as written | `TaiConversation`'s `renderStar` and `TaiAppHost`'s supply are gone; the star stays in Activity › Conversations (`TaiTranscriptHistory.tsx`) |
| 0.8 The realtime voices on the top bar's chip | built as written | new `brains/realtimeSpend.ts`: the running estimate (Grok: the session meter; Gemini Live: its usage estimates), shown "est." beside the private-cloud count (`TiaQuotaChip.tsx`); a snapshot kept every few seconds; the receipt written at the end (Gemini Live's added in `voiceReceipt.ts`) and at next start after a crash (`recoverVoiceReceipt` from `host.ts`) |
| 0.9 `hear-me` | built as written (Lane H) | `scripts/probe/probes/hear-me.mjs`, stage `turn-1`, only when named (`--only hear-me --model gemma4-e4b`); twelve made-up sentences he reads; each turn's final from the event stream and its clip by reference through the launcher (`audio: { turnId, ms }`, the clip path session 8 built), dropped after each ask; the transcriber's and the model's words scored against the shown sentence; about 39 numbers, among them GATE_S8's bar (`barMet`) and the transcriber's confidence on right and wrong turns against `HEARD_UNSURE_BELOW`. No Swift changed. The stand-in Voice (`fixture-broker.mjs`) now keeps a clip at a simulated turn's close and refuses as LocAI Voice does (rule 22). The listening switch stays off. Found for Gate Z: the live clip is cut by a length from its end, likely losing his first 0.4 s or more |
| 0.10 The measure is the live turn | built differently (scope) | new `turn/liveRequest.ts` `liveLocalRequest` (the local seat's responder stopped at `requestOnly`, given her live tools, rule, his conversation style and the sampling) and `liveGenerateBody` (`qwenResponder.ts` `samplingFields`, one place for the body's sampling). `replay-readers-lib.mjs` `seatRequest` builds through it (its own wording copy removed); the wording and sampling steps and every close-9 ask use it. A test holds the two bodies equal for five sentences. **Not converted:** `replay-qwen`'s older list step (`qwenRead`, asked as the private cloud is asked, under named lists) and the older steps not run this session (documents-1, onit-a, hands-local-model-eval); none is asked of Ty |
| 0.11 The probe `close-9` | built as written | `scripts/probe/probes/close9-lib.mjs` and seven steps (`close9-records`, `-loads`, `-conversations`, `-says`, `-her-words`, `-read`, `-documents`), each its own row; about 25 minutes, 0 private-cloud calls, $0. The worker takes a measure-only `rawMarks` flag (the model's own special tokens seen in the raw stream, `metrics.rawMarks`); nothing a turn sends uses it. In the instruction registry |

## Rules bent

- **Rule 18 (Sonnet writes tests):** two small test lines were changed by the builder (`close-9.test.mjs`'s load numbers after the features became one number).
- **Rule 18 (the builder writes code):** the four lanes are sub-agents on the builder's own model, as the kickoff allows; the builder reads each lane's diff before it lands.

## Lane C (Gate C)

| Item | Status | How, or why not |
|---|---|---|
| C1 The two buttons leave the composer | built as written | `TaiAppHost.tsx` places neither; `TaiReadinessCheck` is a card in Settings › This Mac; readiness is checked quietly when a voice conversation starts (`checkReadiness(mode, { quiet: true })`); the side rail's one line points to Settings › This Mac (`READINESS_HOME`); an errand starts from his sentence by `start_errand`, untouched; Today keeps its errand pill |
| C2 The attached file's line | built differently (place) | the placeholder is in `LabComposer.tsx`, so the line ("<name> goes with your next message", with Remove) is there; the old line on the stage (`TaiImageDrop.tsx`) is gone |
| C3 "Mic off · Loading <model>" | confirmed | already the board's words (`LabComposer` `modelPostureWord`); Preview and the star are Gate 0's |
| C4 Today today only; "What she changed" moves | built as written | Today reads from the start of today; "Closed today"; `TaiKeptChanges` sits beside the sleep pane |
| C4 Wide rows | built as written | rows' buttons follow a 72ch text column; Activity rows capped at 1080 px (`78-ui-blocks.css`) |
| C4 The Activity card beside its rows | built as written | `.tai-activity-split`, a container query; the card first in reading order |
| C4 The scan look on window reads | confirmed (v6.8.8.8 s9A B10) | tested |
| C4 The sleep pane folded by day | built as written | today's passes one row each; each earlier day one line that opens in place; a pass he started stays listed |
| C4 The Mac commands card joins the stacked cards | not built (Lane C) | Abilities is Lane S's; see Lane S |
| C4 Other audio's volume while she listens | not built | nothing in LocAI lowers other audio; only Apple's voice processing does, on the Mac's own microphone, off for his USB microphone; building it touches the voice-processing (echo) path, which does not change without a cause from his records |

## Lane S (Gate S)

| Item | Status | How, or why not |
|---|---|---|
| S1 "All" becomes "Controls", four readouts | built as written | `TaiControls.tsx`; Abilities opens on Controls; Leaves this Mac, Can spend money, Acts without asking, Listening; the other areas as they were |
| S2 Eight masters | built as written | each card from `CONTROL_MASTERS`: toggle on the title line, chip, sentence, pills, "Changes:" line; every pill is the contract's switch (`on()`/`set()`), never a copy; a pill that needs a folder turns on only with the folder LocAI holds |
| S3 Off remembers, on restores; Zero-egress inverted | built as written | `setMaster`; a master that did not reach the state asked for says so. Contract corrections by the builder: an ability On her own by default reads on; a default-off ability (the Hub) reads off; Zero-egress turns back on only what it turned off; Hey TIA is what the Microphone master turns on |
| S4 Cloud and paid brains | built differently | four cards, dimmed with one line while Zero-egress is on; "What they may see" is a master (`cloud-see`); "What they may do" is the chosen paid model's own tools as pills; "What they may spend" shows the Spending master's switches; "What she learns from them" is text: no switch for it exists |
| S5 The brain in the seat | built differently | the Deep brain choice writes the side rail's own store (`saveDeepBrain`), paid brains among the others; a local model's parameters shown read-only in its tint ("Changed in the side rail"); the private cloud reads "Set by Apple"; a paid brain points to its Accounts card |
| S6 "Microphone always on" only here | built as written | the Hey TIA switch and its quiet-hours line left `TaiVoiceEngines`; the side rail differs only by those two rows |
| S7 Camera and screen | built differently | names Your screen, Webcam, iPhone camera, Desk view; its pills are the two switches that exist (`sense.look`, Desk view); one switch per source needs a change in `senses/lookDirect.ts` (v6.8.8.10) |
| S8 Events and reminders on her own | built as written | `resolve.ts` `OWN_CHOICE_CARD_IDS`; default Asks first; On her own: no card, a title, day or time not in his words refused, read back, Undo kept, delete always asks. The safer reading taken: from an automation or his phone it still asks (`dispatch.ts`) |
| S9 The Governor's model advice behind a switch | built as written | `capabilities/governorAdvice.ts` (`model_advice`, `defaultOff`, its evidence card as before; the model names the kind, no word match); offered by `host.ts` toolsFor and `turn/liveRequest.ts` only while his switch is on; run by `deepTools.ts` |
| S10 The private cloud's card tells the truth | built as written | cause: its readiness was the "TAI Cloud" shortcut's presence, which has not answered a turn since v6.8.8.2, and its switch was read twice; it now reads `fm serve` (`pccReadiness`) |

## Lane K (Gates K and B)

| Item | Status | How, or why not |
|---|---|---|
| K1 Three checks and their brains | built differently | `CheckRunCard.tsx`, `checkPlan.ts`, `useCheckRun.ts`; minutes, private-cloud calls and dollars from the page's own estimates; All runs each in turn; one Start, one Stop. Differently: a paid brain only for Conversation replay (the check-up has no paid subject); a replay for a brain not in the seat seats it and puts his Deep brain and paid choice back (`runSeat.ts`) |
| K2 Her as she is, silent; pills to Workbench | built as written | nothing appears or greys out while a run goes; Start becomes Stop |
| K3 Nothing lost | built as written | [K3_OLD_TO_NEW](K3_OLD_TO_NEW.md), 59 rows, each mounted or named by the test that mounts it |
| K4 Results in every tab, per brain | built as written | Overview a card per brain; Health speed per brain and "Teach her" its own card; Skills latest results per brain; Routing "Who answered"; Turns filters by brain |
| B1 Every brain the same way | built as written | one list (`brainList.ts`), `BrainRows.tsx`; a brain with nothing in the period shows its name with no numbers |
| B2 The use pane | built as written | "Every brain's use", bars coloured by who answered in each brain's tint, a legend that filters |
| B3 Labels follow who answered | built as written | the Check-up's labels; the replay export and the turns CSV follow-ups below |

## Across the lanes (by the builder, with an agent on the builder's model)

- B1 on Today ("Who answered today", from the turn records, by Today's own clock) and Activity › Conversations (one row of brain chips that filters; each conversation's dot in its brain's own tint: Gemma no longer wears Qwen's purple; the private cloud and Apple on this Mac now share Apple's tint).
- B3: the replay export names the local model from the record (`replay-lib.mjs` `localWords`; a record with no key stays Qwen's); the turns CSV gains `whoAnswered` beside `answeredBy` (`telemetry.mjs` `brainIdOf`, as `brainOfRecord`).
- S9's seam tests (off by default: no `model_advice` in the seat's tools or the request body; on: offered, run, said once; never a word match).
- The Controls bar does not wear the seated brain's tint (the guard that nothing else of TIA is tinted keeps one new reader only: the Check-up's brain pick, in its own brain's tint).
- Not done: Lane K's tint values in `79-insights.css` stay copies of the one table (folding them breaks pinned checks of the table); `insights/useCheckup.ts` is unused and goes at the close.

## For Ty

- **The Governor's import guard is narrower (rule 19).** `tests/storage-integrity/governor-evidence-integrity.tsx` used to keep the Governor out of nearly everything. Now the advice tool (`capabilities/governorAdvice.ts`) may import the Governor's evidence, store, audition and protocol files, file by file, and the test checks it reaches no routing or Hub code. `v6887-s1-turn-tools.ts` now counts `model_advice` as one of her tools while his switch is on. Say if you want the old guard back.
- **Lane K's open point.** A Conversation replay for a local model that is not loaded depends on the turn path loading her on demand. That is not proven here. The replay seats the model and puts your Deep brain and paid choice back, but nobody has watched a cold load happen through it.
- **Lane H's finding, for Gate Z.** In `hear-me`, the live clip is cut by a length counted from its end, which likely loses the first 0.4 s of what he says. The planner's addendum should say what the cut becomes.
- **Lane S's choice.** Events and reminders on her own still ask when they come from an automation or from his phone. Only a spoken ask at the Mac runs without a card (`dispatch.ts`). Delete always asks.

## Pushes and runs

All pushes carry the skip marker. No CI run yet in session 9; the last green run is 50434995094 on `d9c726fb`.

| Commit | What |
|---|---|
| `0ee24696` | Gate 0 code (WIP before tests) |
| `b5630b42` | Gate 0 tests |
| `115bb4ed` | Gate 0 fix-ups (live builder carries his style; close9-loads keeps 64 numbers; a turn token is not a thought) |
| `89f7b5e9`, `51f3c3b7` | the contract: one list of brains, the Controls masters, close-9 registered, GATE_S9 begun |
| `1a6e0b10` | Lane H (0.9, `hear-me`) |
| `b81185a5` | Lane C |
| `80fd8532` | Lane S |
| `b431c43a` | Controls contract follow-up (abilities On her own by default, event and reminder, Hey TIA) |
| `31d3f15a` | Lane K (Gates K and B) |
| `b5a292f5` | across the lanes: who answered, export and CSV, S9 seam tests |
| `bb949a87` | rule 19 tests for the Governor tool |

Local lane run (container, no CI): `node scripts/quick-lane.mjs --plan-only --no-budget --committed-only --base d9c726fb --json` planned 631 files, all run locally. 616 pass. 11 not run (they need macOS or Swift). 3 browser layout entries (`tests/support/*-layout/entry.tsx`) fail only because Node has no `window`; a probe drives them, not the lane. 2 tests were rewritten for rule 19 (`v6887-s1-turn-tools.ts`, `governor-evidence-integrity.tsx`). This is not a CI run.

Gate Z: waiting for `SESSION_9_ADDENDUM`; nothing of it is built.
