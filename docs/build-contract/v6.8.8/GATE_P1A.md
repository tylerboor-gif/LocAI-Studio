# v6.8.8 Block P, P1a: how a turn reaches Apple - report

**Gate.** Gate P1a (plan amendment 1, section 6). Measurement plus six bounded fixes to how a turn reaches Apple. Branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip named in the session report.
**Linux only. Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Swift is not compiled anywhere yet: there is no `swiftc` in the container, the sandbox Mac compiles LocAI Senses on push, and the `afm-3` programs compile only on Ty's Mac.

## Causes and what changed

### Item 1: probe stage `afm-3` (measures only)
Files: `scripts/probe/probe-list.json` (stage and seven steps), `scripts/probe/probes/afm3-lib.mjs` (the Swift programs and the app's text), `afm3-steps.mjs` (runners and pure judges), thin modules `afm3-<part>.mjs`. `afm2-lib.mjs`'s `compileAndRun` now takes a stage folder, so the programs and the compiler output stay in `.locai/probe/logs/afm-3/` on the Mac.

Steps: `kit-self-check`, `os-build`, `locai-launcher`, `native-apps-build`, `senses-sdk27-build`, `afm3-switch-real`, `afm3-one-session`, `afm3-permissive-profile`, `afm3-guided-light`, `afm3-fresh-field`, `afm3-decide-warm`, `afm3-qwen-contention`. No owner step, no desk step, no spend.

TAI's real text comes from the app's own code, bundled at run time:
- the compact persona (`personaFor` of the apple-intelligence manifest, 907 characters at this tip);
- 8 tool declarations from `appleToolList` over a fixed fixture snapshot (`calendar_read`, `spotlight_search`, `projects_files_list`, then five synthetic read shortcuts `shortcut_probe_read_1` to `_5`);
- `appleLightPrompt` with the memory packer and five synthetic memory lines;
- `ROUTER_SCHEMA` and `ROUTER_INSTRUCTIONS`;
- the `workingGuidance` lines.

The standalone parts are Swift programs. Their tools are stubs that return a fixed line. Receipts are numbers and codes only.

**a. `afm3-switch-real`.** Four conditions: `stay` (the tool profile throughout), `switch` (light and tool profiles alternating), `instrLine` (the working line last in the instructions, changed each turn), `promptLine` (the working line in the prompt, today's way). 12 synthetic history turns per condition, 5 measured.
- Metrics: `<cond>Turns`, `<cond>MedianMs`, `<cond>WorstMs`, `<cond>Recalled`; `<cond>CostMedianMs` against `stay`; `historyFailed`; `toolCalls`.
- Codes: `MEASURED`, `SOME_TURNS_GAVE_NO_WORDS`, `FACT_NOT_RECALLED_AFTER_SOME_CONDITIONS`, `FACT_NOT_RECALLED_AFTER_EVERY_CONDITION` (detail `notRecalledAfter`).
- Recall is checked once, after each condition's five turns.

**b. `afm3-one-session`.** Two ways to run the same ten scripted turns, light and tool alternating: (i) as today, two sessions caught up by re-sent text; (ii) one session, `DynamicProfile`, with a light profile (`historyTransform` to the last 8 transcript entries, which is 4 turns; the 8 tools declared but refused by `onToolCall`) and a tool profile, one fixed tool set. Two spellings of the transform are tried in order (`variantUsed`).
- Metrics: per turn `twoTurnNMs` and `oneTurnNMs`; light and tool medians and worsts both ways; `twoRecalled`, `oneRecalled`; `lightRefusals`.
- Codes: `MEASURED`, `SOME_TURNS_GAVE_NO_WORDS`, `LIGHT_PROFILE_TOOL_CALL_REFUSED_A_TURN`, `FACT_NOT_RECALLED_ONE_SESSION`, `FACT_NOT_RECALLED_TWO_SESSIONS`, `FACT_NOT_RECALLED_EITHER_WAY`.

**c. `afm3-permissive-profile`.** Does Apple's permissive content transformations model work inside a profile, with and without tools.
- Codes: `PERMISSIVE_PROFILE_WORKS`, `PERMISSIVE_PROFILE_WORKS_WITHOUT_TOOLS_ONLY`, `PERMISSIVE_PROFILE_WORKS_WITH_TOOLS_ONLY`, `PERMISSIVE_PROFILE_FAILS`, with the error type, case, domain and code.

**d. `afm3-guided-light`.** Three ways to ask Apple's light turn: (i) today's hand-up line with the memory lines; (ii) the same without memory lines; (iii) no hand-up line, and a guided reply (`DynamicGenerationSchema` `LightReply`: `hand_up` none, reasoning or current_facts first, then `reply`), streamed. 5 samples of each of the 3 `light-facts` questions.
- Counts: memory, bare and guided, each by Fact, Current and Reasoning, each as Asked, Right, Wrong, Plain, Typed; plus `<variant>Errors`.
- First words: `memoryFirstMedianMs` and `WorstMs`; `guidedFirstMedianMs` and `WorstMs` (the first character of the `reply` field); `guidedFirstCostMedianMs`.
- The guided variant is its own program, so a wrong spelling loses only (iii): code `GUIDED_DOES_NOT_COMPILE_OR_RUN`, with the text variants still counted.
- Other codes: `MEASURED`, `APPLE_CALLS_FAILED` (not run), `GUIDED_CALLS_FAILED`.
- The standalone program uses the default guardrails, as `light-facts` asks through LocAI Senses. It does not use Ty's permissive setting.

**e. `afm3-fresh-field`.** LocAI Senses' decide as the app makes it (`ROUTER_INSTRUCTIONS`, `ROUTER_SCHEMA`, temperature 0), on 12 fixed questions, 3 samples each, under today's `needs_fresh_information` description and a candidate. Measures only; the app's schema is not changed.
- Fresh questions (`FRESH_QUESTIONS`): "What can you tell me about the latest ChatGPT models?", "Has Apple released a new MacBook this month?", "Who is the current CEO of Microsoft?", "What is the newest version of macOS?", "Who won the most recent Formula 1 race?", "What is the latest news about the James Webb Space Telescope?".
- Stale questions (`STALE_QUESTIONS`): "What is the capital of Australia?", the flour recipe for 10 people, "What does a compressor do on a vocal?", "How many minutes are in three and a half hours?", "Why do minor chords sound sad?", "How do I tune a guitar to drop D?".
- The candidate (`CANDIDATE_DESCRIPTION`): "True if a correct answer could have changed since you were trained: the latest or current version or release of anything, recent events and news, who holds a role now, prices, schedules, weather or live data."
- Metrics: today and candidate, each by Fresh and Stale, as Asked and Right; errors.

**f. `afm3-decide-warm`.** The decision three ways on 10 questions (`WARM_QUESTIONS`: the first five fresh and the first five stale): a fresh session per call (today); one kept session whose profile's `historyTransform` passes no history; a fresh session with `prewarm()` (its instructions are the decision instructions; `promptPrefix` is not used) and a 2 s wait before the ask.
- Metrics: `fresh`, `kept`, `warm` each as Median, Worst and Answered; `keptMatches` and `warmMatches` (values equal to today's way on the same input); `keptTranscriptEntries`.
- Codes: `MEASURED`, `SOME_DECISIONS_FAILED`, `KEPT_VALUES_DIFFER`, `PREWARM_VALUES_DIFFER`, `KEPT_AND_PREWARM_VALUES_DIFFER`.

**g. `afm3-qwen-contention`.** Qwen's first-token time through the launcher (`/tai/local/generate`, as `hands-local-model-eval` reaches it) on one fixed synthetic follow-up prompt: 5 alone, and 5 with LocAI Senses' decide started at the same moment. Checkpoint A measured 1.2 s against 7.6 s.
- Metrics: alone and together, each Median and Worst; `contentionMedianMs`; `decideMedianMs`.
- Codes: `MEASURED`, `QWEN_GAVE_NO_WORDS`; not run: `QWEN_NOT_LOADED` (this step never launches Qwen), `LOCAI_NOT_RUNNING`, `REAL_LOCAL_MODEL_REQUIRED`.

**Common codes** (as `afm-2`): `DOES_NOT_COMPILE` with `errorLine`, `errorBodyLine`, `errorKind` and the scrubbed message; `PLATFORM`; `SDK_27_REQUIRED`; `AFM_UNAVAILABLE`; `MACOS_27_REQUIRED`; `RUN_TIMED_OUT`; `RUN_EXIT_<n>`; `TOOL_SCHEMA_FAILED`; `APP_CODE_NOT_READ`.

**Spellings beyond `afm-2`.** The programs use what `afm-2` proved for dynamic instructions: a `DynamicProfile` body re-evaluated per request whose `Instructions` read a class-held line. The type name `DynamicInstructions` is not used, because it is not proven on Ty's SDK.

**Stage length.** Ty's rule is under 15 minutes. It cannot be measured on Linux. From the call counts the estimate is about 10 to 14 minutes: part a about 72 short turns, b 20 turns, c 2, d 45 asks, e 72 decisions, f 30 decisions plus 20 s of waits, g 10 Qwen replies; 6 Swift compiles; setup steps as `afm-2`. The receipt's per-step `durationMs` gives the measured length. If it is over 15 minutes the planner trims e's samples first.

### Item 2: the current-facts reason was untrue
- **Cause.** The reason was written when Apple handed up, before the lookup, and said "web pages are off or there was nothing to look up" whatever happened next. In Ty's "of Australia?" record `handUp.web` was answered, with that reason still on the record. The web lookup's answer is written through the same hybrid brain again (`webLookup.ts` `answerFromDocs`, with a host read and no lookup of its own). Apple handed that inner turn up too, its reason was the old line, and the outer turn's `handUp` fact merged over it.
- **Change.** The lookup reports its outcome: `responder.ts` `FreshLookupOutcome` (answered, nothing-found, off, no-query, asked-first, stopped, refused); `webLookup.ts` `LookupResult.outcome`; `freshLookup(decision, report)`. `hybridBrain` sets the reason after the lookup (`currentFactsReason`) and, when the lookup's reply is the turn's, puts it on the record last. The inner turn's reason now says it answers from what LocAI read and has no lookup of its own.
- **Not changed (question for Ty):** whether that inner answer-from-pages turn should be offered Apple's current-facts hand-up at all.

### Item 3: one source for the working line
- **Cause.** `AppleWorkingProfiles.swift` kept its own goals table, a second copy of what TypeScript's `workingGuidance` says.
- **Change.** The table is gone. TypeScript (`workingMode.ts` `workingGuidance`) sends `workingLine` on open (Ty's pinned mode, else conversation) and on every respond. Swift places it after the instructions as sent (at most 600 characters, otherwise invalid) and no longer adds "Permissions, tools, egress and communication style are unchanged." The mode name stays for the record. `afm-working-profiles.mjs` now sends the app's own line (bundled), and `hands-native.test.mjs` checks it.
- **Left for P1b:** on a native-profile session the conversation line still also rides in the prompt, as before.

### Item 4: Auto reads state, not words
- **Cause.** `workingProfileFor` chose a mode from a keyword regex on the owner's words.
- **Change.** The regex is gone. `workingProfileFrom(state)` with `workingStateOf(context)`: Ty's pinned choice; else inspection (a look: Qwen's look, or a desk-look turn `lookFirst`); research (web passages supplied: `hostData` items `web-passage`, `web-chunk`, `web-notes`); planning (the typed decision's intent, now carried as `context.routeIntent`, set by `hybridBrain`); execution or verification (`hands/taskContext.ts` `handsTaskState`: running is a native rehearsal running or a pilot task executing; finished is confirmed or uncertain, until dismissed or replaced; no timer); otherwise conversation. `appleBrain.ts` and `qwenResponder.ts` use the same function.
- **Finding, not changed.** `withHandsTaskContext` still decides whether to attach the Hands projection with a word list (`relevant`). That is not the working state. For P1b.

### Item 5: a remark turn carries no recalled memory
- **Cause.** Recall runs before the hybrid brain decides (`memory/withMemory.ts` wraps it), so the order does not allow skipping it. The recalled list was still on the record and sent for a turn the remark rule had sent to Apple.
- **Change.** The recalled list is discarded for a turn the remark rule sent to Apple, for whichever model answers that turn (Apple, or Qwen after a hand-up), so the record stays true: `route.memory = { recalled: 0, ids: [], scores: [], withheld: { count, reason: 'remark' } }` (`sessionProtocol.ts`). `noteRecall` is cleared so nothing unused is judged as used. A speculative Apple answer begun with memory is not adopted. The last exchange still reaches the model (Apple's catch-up or its own transcript; the history). Every other turn's memory is unchanged.

### Item 6: a hand-up asks the real question
- **Cause.** A hand-up's turn that is not a complete request (such as "go ahead") was looked up as it stood.
- **Change.** `webLookup.ts` `handUpQuestion`: when the hand-up's turn is not a complete request (`router/conversation.ts` `completeRequest`), the question and query are the owner's most recent turn in this conversation that is one (no age bound). They are still the owner's words. `freshLookup` is told it serves a hand-up (`decision.handUp`). `askFirst` is unchanged and shows the real query.
- Test: Ty's 11-21 sequence looks up the ChatGPT question.

## Tests

New, `tests/live-session/v688-p1a-turns.ts`, 8 proofs, in `V688_REGRESSIONS`:
- `v688.p1a.the_current_facts_reason_is_set_after_the_lookup_from_what_it_did`
- `v688.p1a.locai_senses_is_sent_typescripts_own_working_line`
- `v688.p1a.auto_picks_the_working_state_from_state_never_words`
- `v688.p1a.the_apple_brain_reads_state_for_the_working_mode`
- `v688.p1a.the_hybrid_passes_the_decisions_intent_to_the_answering_model`
- `v688.p1a.a_remark_carries_the_last_exchange_and_no_recalled_memory`
- `v688.p1a.handup_question_is_the_latest_complete_request`
- `v688.p1a.tys_go_ahead_looks_up_the_chatgpt_question`

New, `scripts/probe/afm-3.test.mjs`, 12 script tests (node `--test`; a script test is not listed anywhere, as `afm-2.test.mjs` is not):
1. the stage: setup steps, then the seven parts, each with its module;
2. the programs are complete and carry the app's own text; probe text is synthetic;
3. a. switch-real: medians, worsts and the cost against staying; a lost fact or a silent turn fails;
4. b. one-session: per-turn first words both ways, light and tool turns apart, recall at turn 10;
5. c. permissive-profile: pass, or which side failed with its error class;
6. d. guided-light: counts per variant and kind; the guided program alone failing leaves its variant unmeasured;
7. e. fresh-field: right per description and side;
8. f. decide-warm: three ways timed, values matched with today's;
9. g. qwen-contention: alone against alongside the decision;
10. standalone parts on a fake Mac: run and judged; a spelling that does not compile is named; Linux is not run;
11. d on a fake Mac: the text variants are counted even when the guided program does not compile;
12. e and g through a fake launcher: the app's decide; Qwen not loaded is not run.

Changed to the new promises, none weakened:
- `tests/live-session/v687-working-mode.ts`: the keyword asserts are replaced by state inputs; one new assert that the working line sent is `workingGuidance(...)`.
- `tests/live-session/v6872-apple-answers.ts`: asks for the plain-turn guidance from an empty state.
- `tests/live-session/v6874-prompt-layers.ts`: planning now comes from `routeIntent`, not from the word "plan".
- `tests/live-session/v688-u4-web.ts`: the lookup argument now carries `handUp: 'apple'` or `'qwen'`; the web-answered Apple hand-up now carries a true reason ("...LocAI looked it up on the web and answered from the pages.") instead of none.
- `scripts/probe/hands-native.test.mjs`: checks the app's own working line.

## Verification

Linux container, before the push:

- `npm run typecheck`: pass. `npm run build`: pass. `node scripts/preflight.mjs`: PREFLIGHT_METADATA_PASS.
- `node scripts/boot-check.mjs`: BOOT CHECK PASS (62 views, 0 failed).
- `npm run test:quick -- --pre-push`: PRE-PUSH PASS, the boot check and 203 test files (2 NOT RUN, needs macOS); 403 left to the push (sandbox-ci). For the milestone run: UNCOVERED `scripts/boot-check.mjs` and the three layout `entry.tsx` files, E1 `src/utils/bench/suites.ts` (planned against `origin/main`, so the whole branch; not new in P1a).
- Every touched test run by hand: `v688-p1a-turns` (8/8), `v688-u4-web`, `v687-working-mode`, `v6872-apple-answers`, `v6874-prompt-layers`, `v686-macos27-readiness`, `tai-apple-brain`, `tai-model-config-wire`, `v688-u2-turns`, `v688-u3-turns`, `v688-gate-m-memory`: all pass. `v6862-apple-tools`: every assertion passes except its Swift simulation, NOT RUN (no `swiftc` here). Script tests `afm-3.test.mjs` (12), `afm-2.test.mjs`, `probe.test.mjs`, `hands-native.test.mjs`: 153 pass, 0 fail.
- Swift (`AppleWorkingProfiles.swift`, `AppleModelModule.swift`): not compiled anywhere yet; the sandbox Mac compiles LocAI Senses on push. The afm-3 programs compile only on Ty's Mac.
- Stage length: not measurable here (no Apple model, no Swift); the receipt's per-step times give it.

**Corrective (sandbox CI on `8c8049cf` failed on two causes; only these were fixed):**
- LocAI Senses did not compile: `AppleWorkingProfiles.swift:31:64` "cannot find type 'LanguageModelSession' in scope". Cause: the item 3 rewrite replaced the span from the file's header comment to its first function, which held `import Foundation` and `import FoundationModels`. Both restored. This also broke `ci-build` and `native-apps-build`.
- `tai-persona-registry.tsx` (`v685.m2.every_instruction_site_registered`): `scripts/probe/probes/afm3-steps.mjs` carries a fixed system message for Qwen and had no entry in `src/utils/instructions/registry.ts`. Entry added. No other `afm3-*` file matches the scan (checked file by file).
- Then, in the Linux container: the registry test passes (5/5); `npm run typecheck` and `npm run build` pass; `node scripts/boot-check.mjs`: BOOT CHECK PASS (62 views, 0 failed); `node scripts/preflight.mjs`: PREFLIGHT_METADATA_PASS; `v686-macos27-readiness`, `tai-apple-brain`, `toolchain.test.mjs`, `afm-3.test.mjs`, `hands-native.test.mjs` pass. Swift is still not compiled here; the sandbox Mac compiles it on this push.

## Not done

- Nothing is measured yet: every `afm-3` question is answered only by Ty's run.
- The Hands projection's word list (`relevant`), and the conversation line also riding in the prompt on a native-profile session: P1b.
- Swift is not compiled; no change to which model answers a turn.

## Questions for Ty

Answered by Ty on 2026-11-21 (recorded in RESUME.md; answers 1 to 3 are not built yet):
1. Item 2: the inner answer-from-pages turn is not offered Apple's current-facts hand-up (it already has the pages; a hand-up there can only loop).
2. Item 6: the earlier question is limited to the owner's last two turns before this one; older than that, no lookup, and the turn goes on as before.
3. Item 4: a Hands task counts as just finished for 10 minutes, or until dismissed or replaced, whichever comes first.
4. Item 5: yes, Qwen also gets no recalled memory on a remark turn Apple hands up (as built).

## Ty's step

No spend, no speaking.
1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI, with Qwen + Apple Intelligence chosen.
2. Terminal, LocAI-Studio folder: `npm run probe -- --stage afm-3 --sha <tip>`. Leave the Mac alone until it finishes.
3. Afterwards: LocAI › Hub › Test Lab › TAI Activity › TAI memory › TAI learned shows "Skipped: a scripted run" and nothing new noticed (this is also Gate M's item 4).
