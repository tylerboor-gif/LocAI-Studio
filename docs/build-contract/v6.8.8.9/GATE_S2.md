# v6.8.8.9 session 2: gate report

Built and checked on Linux; nothing here is owner-Mac acceptance. No Swift changed. Kickoff [SESSION_2](SESSION_2.md); plan [PLAN](PLAN.md) (Ty's of 12-14, session 2 rewritten on session 1's numbers, saved unchanged).

## Gate 0

| Item | Status | Where |
|---|---|---|
| 0.1 The trial switch recorded at a conversation's start | DONE | `src/utils/tai/turn/sessionSettings.ts`: `SettingsAtStart.qwenTools`, read by `qwenToolsOn()` beside `deepBrain` |
| 0.2 Two holes in the replay's judge | DONE | see below |
| 0.3 "LOCAI EVALUATIONS PREFLIGHT: FAIL (exit 1)" | NOT NEW | see below |

### 0.2

- `scripts/probe/probes/replay-lib.mjs`: a new check `inWords` (in `EXPECT_ORDER` after `hold`): no tool was called on the turn (`route.deepTool.called` empty), LocAI did not hold it (`request` hold), and a reply was heard that holds words of hers (`modelText`). Its miss names the tool.
- `scripts/probe/replay-script.json`: f2 gains `inWords`; h1 gains `has: ["microphone", "mic"]` (what the SM7B is). Both are test data about her reply to a made-up sentence, never a reading of Ty.
- Re-judged, the 12-14 run under Qwen (Ty's export `locai-tia-replay-2026-12-14-17-46.csv`, read here and not committed): **22 of 30** (was 24). f2 now misses (she called `wait`, "I am waiting."); h1 now misses ("a solid, compact recorder for vocals" names no microphone). The other 22 are unchanged.
- The private cloud's stored runs live on Ty's Mac. They are re-judged the same way by a new step, `replay-rejudge` (part of `replay`, so PAUSE step 4 runs it): the newest finished run with the local seat before the one read (`priorLocalRight`, mask, found) and every finished private-cloud run the store still holds (`priorPccRight` of the newest, `pccBestRight`, `pccRunsRejudged`). Its numbers come back with his step 4.

### 0.3

A Sonnet sub-agent read the logs.

- The line prints on `150f1353` (run 49343206687, log line 227) and on `b85ddd33` (run 49347345949, green).
- `main` has no sandbox-ci runs (the workflow runs on `claude/**` and `locai/**` pushes only). v6.8.8.8's last branch runs, the code that merged to `main`, print the same line: run 49192219058 on `65d706d9` (log line 224) and run 49172646709 on `140e6e0a`.
- So the line is **not new**. The step is "Evaluations pre-flight" in `.github/workflows/sandbox-ci.yml` (advisory: `continue-on-error`, `exit 0`), unchanged since v6.8.8.6.
- The runner Mac has the Command Line Tools only (`Installed Xcode: (none)`, `DEVELOPER_DIR` empty), and Swift 6.4.2 there cannot resolve the module `Evaluations`. That is a toolchain fact of the CI Mac, not of this code.

## Gate A: her first turn is warm, and less is read again each turn

| Item | Status | Where |
|---|---|---|
| A1 The first warm read carries her tools | DONE | `src/utils/tai/qwenResponder.ts` option `seatTools` (the local seat's list while her tools are on, null when off), `warmTools()`; every warm read sends `tools`; a warm read is keyed by its system text and its tools (`warmKey`). `src/utils/tai/host.ts` `localSeatTools` (the list `deepSeat.ts` offers, in her wording) passed to the local responder; `qwenConductor.ts` passes it through. With the switch off `seatTools()` is null and every warm read is what it was |
| A2 What changes each turn comes after what does not | DONE | see below; `warmDifference` also compares `tool_calls` and `tool_call_id`, and the turn's `warmRead.differs` carries `toolsSame` |
| A3 After a tool turn the next start is read | DONE | `qwenResponder.ts` `primeNext({ history, currentTurnId, replyTurnId, userText, reply, route })`; `brains/deepSeat.ts` `askQwen` merges the turn's route parts as the session does and calls it after LocAI ran her call. The session keeps her reply as `a-<responseId>` (`sessionProtocol.ts` `replyTurnIdOf`), which both adapters now pass as `replyTurnId`, so the call ids the warm read renders are the ones the next request renders |
| A4 The checkpoint interval measured | DONE | step `replay-qwen-cache` (part of `replay-qwen`): eight made-up turns under 512, 256 and 128, Qwen restarted for each through the launcher's measure launch (`scripts/locai-qwen-service.mjs` `/tai/local/launch` `checkpointInterval`, one of `MEASURE_CHECKPOINT_INTERVALS`, for that worker only). Per interval: fresh prompt tokens (median and first turn), prompt-reading ms, MLX peak, the prefix cache's own peak against its 1 GB ceiling (the worker now reports mlx-vlm's `APCManager.resident_bytes` as `prefixCacheMemory` in its health), and `cacheChoice` for Gate L. No setting changes |
| A5 First turns and later turns apart | DONE | step `replay-rejudge` (part of `replay`): `promptReadMetrics`: median cached prompt tokens and prompt-reading ms for the first turn of each of the replay's conversations and for the later turns |

### A2: exactly what moved

For the local seat with her tools (`seatTools()` not null: Deep brain on the model on this Mac, "Qwen uses her tools (trial)" on, or a replay pill that holds tools for her):

- **Moved:** her handover note (`HANDOVER_HEADER` and the note `withHandoverNote` fitted to the turn). It left the system message's slow layer and now rides in the turn's own final message, after LocAI's turn note and the tools' rule, before her recalled memory and any host data.
- **Stays in the system message** (the same across a conversation): the fixed layer (identity, truthfulness, conversation, the capability facts, the boundaries) and the slow layer without the note (personality, Ty's style, the learned habits).
- **Unchanged:** for the private cloud, Cloud Pro, the paid brain and Qwen with her tools off, the system message still holds the note, as on `b85ddd33`.

## Gate B: when she calls a tool, measured three ways

| Item | Status | Where |
|---|---|---|
| B1 A seat's own wording | DONE | `src/utils/tai/turn/tools.ts` `ToolWording`, `wordedTools`, `toolRuleFor`; `src/utils/tai/router/intents.ts` `LIVE_TOOL_WORDING` (all W0), `toolWordingNow(brain)` (always W0 for the private cloud and the paid brain); `brains/deepSeat.ts` `toolsOffer` |
| B2 W0, W1, W2 | DONE | W1: `wait`, `remember` and `look_up` descriptions (a question is answered in words; asking what she remembers is a question; a look-up is made, not offered) and `W1_RULE_LINE`; W2: W1 and `TOOLS_PERSONA_LINE`. The persona line rides with the rule in the turn's message, so the system message (and the warm read) is the same under every wording. No sentence of the replay or the command samples is in any wording |
| B3 `turns-30` | DONE | step `replay-qwen-wordings` (part of `replay-qwen`; alone with `--only-list turns-30`): the 30 sentences with their conversations, as the app asks the local seat (her real system message from `qwenPrompt.ts`, the turn note, the wording's rule, the short list in the wording). Per wording: right of 30, mask, `wait`/`remember`/look-ups where unwanted, look-ups offered and not made, failures, median ms; `bestWording` |
| B4 The rule | DONE | `bestWording`: most right; then fewest unwanted calls; a tie with W0 keeps W0; between W1 and W2 the smaller change, W1; a wording with a failed ask never beats W0 |
| B5 The pills | DONE | `src/utils/tai/telemetry/replay.ts`: "Deep brain first, short list" (W0), "· W1", "· W2", for the local seat; `runSettings` sets the wording for that run only; the run row records `wording` |

## Gate C: she never says she did what she did not

| Item | Status | Where |
|---|---|---|
| C1 l1's claim | DONE | Cause: the action-truth guard (`capabilities/actionTruth.ts`) read a claim only in the forms of a dispatched action ("I've added", "I've saved"), and a keep is said otherwise ("got that down", "noted", "I'll remember that"); under deep brain first no reading of LocAI's own asks for the keep, so a keep happens only when the seat calls `remember`. Fix for every seat: `actionState.ts` `claimsKeep`, checked against the turn's own record of a keep (the keeper's outcome, or the learner's `memory.remember` dispatched on the turn); the sentence waits until the turn's work ends; with no keep it becomes `KEEP_NOT_DONE` and the route says `keepClaim: 'replaced'` |
| C2 a4's empty reply | DONE | `turn/deepTools.ts` `orLine`: when `remember` kept and the seat's answer after it is empty (or fails), LocAI's own line (`keptSaidLine`) is the reply, host-marked; the same for `calculate` |
| C3 o2's sentence twice | DONE | `turn/deepTools.ts` `withoutRepeats` drops from the answer after a call any sentence already said; the local seat's answer after a call is told what she said (`saidThisTurn`, `qwenResponder.ts` `saidBeforeLine`; the clouds' requests unchanged) |
| C4 A failure is not carried | DONE | `memory/rollingSummary.ts` `actionNotDone` (a Mac command or a step of one `not-done`, or her tool `failed`, read from the record) and `leftOutTurns(…, notDone)`: the exchange is left out of the carried thread (`memory/thread.ts`) and of the summary, the noticer and the handover note (`memory/observer.ts`), as an echo is. In its own conversation it stays |
| C5 She tries again | DONE | `scripts/probe/probes/replay-readers-lib.mjs`: mh9 and mh10 with made-up histories holding a command that was not done (`FAILED_HISTORIES`, `historyOf`); the `mac-history` list has 10 cases |

## Gate F: every brain's use in one place

| Item | Status | Where |
|---|---|---|
| F1 Paid use in the launcher | DONE | `scripts/locai-paid-account.mjs` (`.locai/tai/paid/usage.jsonl`, 60 days; `/tai/use/paid`, `/tai/use/paid/rows`, `/tai/use/paid/move` once, a marker file), wired in `scripts/locai-tai-services.mjs`; `src/utils/tai/brains/paidSpend.ts` moves the browser's rows once (`syncPaidSpend`), then reads the launcher's and writes each new row there |
| F2 The model on this Mac | DONE | `.locai/tai/local/usage.jsonl`: `scripts/locai-qwen-service.mjs` writes a row per completed reply (`setUseSink`): tokens, `turn` or `probe`, $0 |
| F3 One table | DONE | `src/utils/tai/brains/brainUse.ts` (`readBrainUse`, `brainUseRows`, `brainUseLine`); `src/components/PrivateCloudUse.tsx` `BrainUseList` (Check-up › Health, above the private cloud's detail); `TiaQuotaChip.tsx` hover line. Activity and Today show no allowance or spend today (checked: `TaiToday.tsx`, `TaiActivityLedger.tsx`), so nothing was added there (no new layout) |
| F4 A paid receipt's fields | DONE | `brains/paidBrain.ts`: its metrics carry `promptTokens` and `outputTokens` at the top, as the other seats' do, beside `paid` |

## Gate E: the Qwen card retired, the seat named and tinted

| Item | Status | Where |
|---|---|---|
| E1 The list | DONE | below |
| E2 The card retired | DONE | `modelConfig.ts` (out of `MODEL_CARDS` and `HER_VOICE_CARDS`; `cardForMode` maps the two modes to `qwen-apple`); `brains/deepSeat.ts` `retireQwenCard` (run once when TIA's host mounts); `TaiAppHost.tsx` `CARD_MODES`. Its settings sections (`apple`, `qwen`) are on the Apple + deep brain card |
| E3 The selector's third choice | DONE | `brains/deepSeat.ts` `LOCAL_OPTION_LABEL` "On this Mac: Qwen 3.5 4B" from `scripts/local-models.json`; stored value `qwen` unchanged |
| E4 The tint | DONE | `brainAccent.ts` `accentOfCard('qwen-apple')` is `qwen` while Deep brain is the model on this Mac; `subscribeTaiBrain` also follows the Deep brain; `TaiModelSettings.tsx` reads `accentOfCard`. The stylesheet already maps `data-tai-brain="qwen"` |

### E1

| File | What names `qwen-local`/`qwen-text`/the card | Needs |
|---|---|---|
| src/utils/tai/modelConfig.ts | the card `qwen` in MODEL_CARDS and HER_VOICE_CARDS; cardForMode maps both modes to it | card removed; both modes map to `qwen-apple` |
| src/components/TaiAppHost.tsx | CARD_MODES `qwen` (Spoken / Text only); mode sets for ambient, voices, composer; Vision's "start local" | the CARD_MODES entry removed; the mode sets stay (a stored or running session of the old mode still works) |
| src/utils/tai/voicePrefs.ts | the saved mode's allowed list | none (the migration is `deepSeat.ts` `retireQwenCard`) |
| src/utils/tai/brainAccent.ts | through cardForMode | E4 |
| src/utils/tai/sessionProtocol.ts, src/utils/testLab/events.ts | the mode and responder-source types | none: stored sessions and telemetry still read |
| src/utils/tai/host.ts | TRANSPORT_ORDER and LABEL, the factories | none: the modes still run; no card offers them |
| src/utils/tai/qwenResponder.ts, qwenConductor.ts, brains/deepSeat.ts, localTextAdapter.ts, appleSpeechAdapter.ts | `source: 'qwen-local'` (the responder source every local seat uses), the transport type | none (`brains/deepBrainNames.ts` already says the internal name stays) |
| src/utils/tai/brains/manifests.ts | brainForMode for the two modes | none |
| src/utils/tai/memory/observer.ts, memory/thread.ts, keepReady.ts, typedTurn.ts, senses/look.ts, sessionEvidence.ts, taiReadiness.ts, perf/baselines.ts, telemetry/turnRecorder.ts, sessionController.ts | mode sets (learning, carrying, keep-ready, typed start, looks, evidence, readiness, perf, recorder, stop on error) | none: a session of the old mode keeps its behaviour |
| src/components/TaiSessionUsage.tsx, TaiTranscriptHistory.tsx, TaiTuningWorkspace.tsx, insights/turnsView.ts, tai/TaiConversation.tsx, src/utils/tai/acceptance.ts, conversationBrains.ts | labels and readers of stored turns by mode or source | none: old conversations still read |
| scripts/locai-tai-services.mjs, scripts/tai-store/noticer.mjs, scripts/tai-store/telemetry.mjs | capture modes, noticing modes, the telemetry query of `qwen-local` turns | none: stored telemetry still reads |
| src/components/TaiModelSettings.tsx | `card.id === 'qwen'` for the accent | reads `accentOfCard` (E4) |

## Gate G: a check-up that costs nothing, and one that checks tools

| Item | Status | Where |
|---|---|---|
| G1 "On this Mac only" | DONE | `scripts/tai-native/evals.mjs` `ON_THIS_MAC_SUBJECTS`, `onThisMacPlanOf` (the list's `onThisMac`: subjects, time, with Qwen, 0 private-cloud calls, its line); `useCheckup.ts` `startOnThisMac`, `onThisMacLine`; `InsightsSkills.tsx` the third button and its line under the buttons |
| G2 "Uses her tools" | DONE | `scripts/tai-native/tools-evals.mjs` (`toolCases`: the short list's 18 and the Mac-history's 10; the probe's own reader and judge, `macRight`); `skills.json` (`runner: launcher-tools`) and `datasets/uses-her-tools.json`; `evals.mjs` `planRun` (the private cloud in Full only; `pccCallsOf` counts it: a Full check-up is now about 69 calls, Quick still 41) and `execute`. The private cloud's calls are made with purpose `checkup` |

## Pushes

| Push | What | CI |
|---|---|---|
| `52db30ee`, `11d04d79` | Gates 0, A, B, C, F, E and G saved, the draft report, the code map | `[skip ci]` |
| `4b2a8d81` | the tests of Gates C, F, E and G and their rule 19 rewrites, and four defects their push check found: the skill's missing name (`verdicts.ts` `SKILL_NAMES`); a repeated sentence that still streamed (the filter now holds it back in the stream); a not-done exchange whose reply is LocAI's line alone was still carried (found now on all turns); Qwen's parameters unreachable once the card was gone (on the Apple + deep brain card while she is the Deep brain). Also a change of mine undone: a keep claim on a keep whose result is not known keeps v6.8.8.8 s3's correction | `[skip ci]` |
| `bc926dd8` | the skill's plain meaning (`SKILL_MEANINGS`, the last push-check failure) and the last test rewrites | CI run 49383959701 **red on two files** (everything else green: quick lane 430 of 432 files, Swift tests 23/23, model integration 8/8, receipt VALID 13 pass 1 fail). See "CI run 49383959701" |
| `7cbc83c8` | the fix of the one code fault | `[skip ci]`; focus run 49389418851 (typecheck and `tests/mounted-ui/tai-composer.tsx` only, Ty 12-14: "CI only retesting the failed tests") |
| `1cb8dc82` | Gate B's tests, and two defects the push check found: the wordings step judged no row (every wording would have scored 0); the start-of-conversation key named Qwen in a private-cloud export (`v6884-a5-no-qwen`), now `localTools` | saved under `[skip ci]`; the CI push follows the push checks |

## CI run 49383959701 (on `bc926dd8`)

- **`tests/mounted-ui/tai-composer.tsx`: a code fault, mine (Gate F), fixed in `7cbc83c8`.** Three proofs failed on `network` 1 against 0: a rehearsal session made a fetch. Cause: `brains/paidSpend.ts`'s synchronous row reader started the launcher read itself, so anything that merely showed paid spend fetched. Now reading sends nothing; the launcher's rows are read where use is shown (`PrivateCloudUse.tsx`, the chip: `refreshPaidSpend`) and when a paid row is written. In the container, 15 files that read paid spend, the use page or the chip pass, `tai-composer.tsx` 5 of 5. Re-tested on the Mac by focus run 49389418851 on `7cbc83c8` (typecheck and that file only): **green**, receipt VALID 3 pass 0 fail.
- **`tests/live-session/apple-interruption-boundary.ts`: a test failure, noted and not changed this session (Ty, 12-14).** `apple.provisional_vs_confirmed_interruption_and_heard_truth` expects the heard text "Only heard", and the adapter gives "Fixture re". Its stand-in reports "Only heard" as heard of a reply whose text is `Fixture reply 1: I heard “A question”`, which cannot happen: what is heard is the start of what was spoken. Since session 1's V3 the double quote marks are not spoken, so the spoken text differs from the written one and the adapter maps the heard length back onto the written reply. Proven: `main` passes it, and `main` with only session 1's `src/utils/tai/speakable.ts` fails it exactly so. It was selected for the first time by this push (Gate A changed `appleSpeechAdapter.ts`). Carried to session 3: the stand-in's heard text made the start of what it spoke.

## Push check (rule 20), before the CI push

Run by Sonnet sub-agents in worktrees, three rounds (at `df569b5d`, `99089c16` and `4b2a8d81`), each `npx tsc -b`, `node scripts/preflight.mjs` (PREFLIGHT_METADATA_PASS) and the PUSH_TEST_FILES plus every test file changed since `b85ddd33`.

- Last round: about 1,160 PASS lines; every script test (`node --test`) passed; the files that failed were fixed or are below.
- New tests: `v6889-s2-gate-a.ts` 10, `-b.ts` 9, `-c.ts` 27, `-e.ts` 6, `v6889-s2-qwen-measure-launch.ts` 3; mounted `v6889-s2-gate-b-ui.tsx` 2, `-e-ui` 2, `-f-ui` 7, `-g-ui` 3; scripts `replay-qwen-cache.test.mjs` 9, `replay-rejudge.test.mjs` 8, `replay-qwen-wordings.test.mjs` 9, `locai-paid-account.test.mjs` 14, `tai-native/evals-gate-g.test.mjs` 9. All pass.
- NOT RUN here (Swift or macOS): `tai-ambient`, `tai-senses`, `tai-voice-bargein`, `tai-voice-yield`, `v686-iphone-senses`, `v686-mic`, `v6861-scribe-capture`, `v6861-tts-playback`, `v6862-apple-tools`, `v6886-s5b-gate-r-voice`, `v6873-desk-memory`, `v6873-desk-rate-swift`, `v6873-object-cutout`.
- Known, not this session's: `tests/live-session/apple-interruption-boundary.ts` fails in the container at `b85ddd33` too ("Fixture re" against "Only heard"); its CI run there was green.
- Held (rule 19, in `docs/TEST_DISPOSITION.md`): `tests/mounted-ui/tai-vision-evidence.tsx` and `tai-vision-turn-evidence.tsx` started a text-only Qwen session from the retired card's "Text only" pill. What they prove (a camera look in a live Qwen session) is still reachable in the app (the Vision pane's start, which starts the spoken mode), but the scripted launcher has no Apple speech stand-in, so that session never becomes ready there. A stand-in for it must take its operations from the real gate (rule 22): session 3.
- Three files failed once only inside a six-file parallel run, as in session 1 (`v6873-desk-senses`, `v6873-desk-tai`, `v6873-replicator`).

## The whole manifest (on `bc926dd8`, in the container)

`node scripts/run-suites.mjs --release current --full --no-cache`, by a Sonnet sub-agent: 850 files, 823 passed, 27 failed.

- 22 need Swift or macOS (NOT RUN: no swiftc here): `tai-ambient`, `tai-senses`, `tai-voice-bargein`, `tai-voice-yield`, `v686-iphone-senses`, `v686-mic`, `v686-shortcuts`, `v6861-scribe-capture`, `v6861-tts-playback`, `v6862-apple-tools`, `v687-hands-rules`, `v6873-desk-memory`, `v6873-desk-rate-swift`, `v6873-object-cutout`, `v6881-shape-math`, `v6884-a6-native`, `v6884-turn-native`, `v6886-s5a-gate-k-voice`, `v6886-s5b-gate-r-voice`, `v6888-s8-gate-v-voice`, `v6888-s9a-b11-voice`, `v6888-s9a-name-fold-native`.
- 4 known: `apple-interruption-boundary.ts` (the test failure above, carried); `gallery-radial-preview.tsx` (its pinned commit `94815e99` is not in this checkout, as in session 1); the two held vision tests.
- 1 real: `tests/mounted-ui/tai-composer.tsx`, the fault CI found, fixed in `7cbc83c8` (5 of 5 there in the container; focus run 49389418851 green on the Mac).

## Questions for Ty (none blocking)

1. The plan reached the session after its first message, as in session 1; it is saved unchanged.
2. The PAUSE takes about 25 minutes, not 20: the replay alone was 18 minutes on 12-14. My default: run it as written.
