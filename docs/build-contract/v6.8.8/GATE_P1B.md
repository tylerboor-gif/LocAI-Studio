# v6.8.8 Block P, P1b: Apple's Dynamic Profiles and the turn judgement - report

**Gate.** Gate P1b (plan amendment 1, section 6.4 P1). Branch `claude/zealous-lamport-joay5y`. The candidate is the branch tip named in the session report.
**Linux only. Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Swift is not compiled in the Linux container; the sandbox Mac compiles LocAI Senses on push, and the `afm-3` programs compile only on Ty's Mac.

**Status: items 0 to 5 built. Item 0 is proven on Ty's Mac (receipt below). Items 1 to 5 are Linux only, not verified on his Mac. Swift is not compiled on Linux. Checkpoint P (end of this report) is pending.**

## Item 0: which Permissive route works (probe part `afm3-permissive-split`)

- **Cause.** Stage `afm-3` part `afm3-permissive-profile` hung on Ty's Mac (RUN_TIMED_OUT at 90 s on `d41f15ae`). The program asked both variants and wrote its result only at the end, so the receipt could not say which one hung, or where.
- **Change.** One new part in stage `afm-3`, after the old one: `afm3-permissive-split`. No owner step, no spend. Four small programs, each compiled and run by itself with its own 20 s limit. Each writes its result line before it opens the session, before every ask and after it, so a hang names the ask it hung in.
  - `profileBare`: `Profile { Instructions }.model(permissive)`, no tools. One plain ask.
  - `profileTool`: the same with one stub tool. A plain ask, then an ask that needs the tool.
  - `dynamicBare`: `LanguageModelSession(model: permissive, dynamicInstructions:)`, whose conditional instruction block is off for the first ask and on for the second.
  - `dynamicTool`: as `dynamicBare`, and the conditional block also carries the stub tool. A third ask needs the tool.
- **Beyond the brief (one variant).** The brief named three variants; `dynamicTool` is a fourth. A dynamic-instructions route for item 1 has to carry tools, and without this variant that would be built unproven.
- **Spellings not yet proven on Ty's SDK** (from Apple's "Composing dynamic sessions with instructions and profiles" and the `LanguageModelSession` reference): `struct X: DynamicInstructions { var body: some DynamicInstructions { ... } }` with a plain `if`, and `init(model:dynamicInstructions:history:)`. The reference lists `history:`; Apple's article leaves it out. Both spellings are tried in order (`<variant>SpellingUsed` 1 or 2). A variant that does not compile is named with the compiler's first error, and the others still run.
- **Receipt.** Per variant: `<variant>Compiled`, `<variant>Opened`, `<variant>TimedOut`, `<variant>Pass`, `<variant>RunMs`; per ask `<variant><Ask>Answered`, `<variant><Ask>FirstMs` (first-word time), `<variant><Ask>Correct`; `<variant>ToolCalls`; error codes as numbers. When not everything passes, detail carries one word per variant: `PASS`, `TIMED_OUT_OPENING`, `TIMED_OUT_IN_<ASK>`, `ERROR_IN_<ASK>` (with the error's type, case and domain), `STOPPED_IN_<ASK>`, `RUN_EXIT_<n>`, `DOES_NOT_COMPILE`.
- **Step codes.** `ALL_FOUR_WORK` (pass). Otherwise the step reads **fail** and its code says which route item 1 can be built on: `BOTH_ROUTES_WORK`, `PROFILE_ROUTE_WORKS_ONLY`, `DYNAMIC_INSTRUCTIONS_ROUTE_WORKS_ONLY`, `BOTH_WORK_WITHOUT_TOOLS_ONLY`, `PROFILE_WORKS_WITHOUT_TOOLS_ONLY`, `DYNAMIC_INSTRUCTIONS_WORK_WITHOUT_TOOLS_ONLY`, `NO_PERMISSIVE_ROUTE_WORKS`. A "fail" here is still the answer the build needs. Not run: `PLATFORM`, `SDK_27_REQUIRED`, `AFM_UNAVAILABLE`, `MACOS_27_REQUIRED`.
- **Length.** Not measurable on Linux. From the parts: four to six compiles and four runs of at most 20 s each, so under 3 minutes unless the compiler itself is slow. The receipt's `durationMs` gives the measured length.
- **Files.** `scripts/probe/probes/afm3-lib.mjs` (`permissiveSplitPrograms`), `afm3-steps.mjs` (`runPermissiveSplit`, `splitVerdict`, `judgeSplit`), `afm3-permissive-split.mjs`, `scripts/probe/probe-list.json`; `afm2-lib.mjs` `compileAndRun` also returns `timedOut` and `exit`.
- **Tests.** `scripts/probe/afm-3.test.mjs`, three new script tests (15 in all, all pass): the four programs and their spellings; a verdict per variant and the route they prove; a fake Mac where one variant hangs and one spelling does not compile.

### Item 0 result (Ty's receipt)

- **Run.** Ty ran it on `5a9c4ea7044139ed5385cc5497696f873854bb2a`. Receipt: issue #101, comment 7069828970, VALID, macOS 27.2.1, M2 Pro. Step `afm3-permissive-split`: PASS, `ALL_FOUR_WORK`, 9,815 ms for the whole step.
- **`profileBare`:** answered; first word 2,228 ms (the run's cold start).
- **`profileTool`:** the plain ask answered, first word 970 ms (its answer did not contain "5", so `profileToolPlainCorrect` is false); the tool ask answered, first word 648 ms, the tool was called 2 times.
- **`dynamicBare`** (spelling 1, without `history:`): off 218 ms, on 168 ms.
- **`dynamicTool`** (spelling 1): off 216 ms, on 333 ms, tool ask 671 ms, tool called once.
- **What it proves.** The permissive model works inside a profile, with and without a tool. Item 1's Permissive path is the same one session with profiles as Default, each profile set to the permissive model.
- **Not explained.** Why `afm3-permissive-profile` hung at 90 s on `d41f15ae`. That program differed from the one that passed in two ways: it asked without streaming, and it made a new model value for each profile. The app's profile path uses the two forms that passed (always streamed; one model value held per conversation), and TypeScript bounds the first word (item 1). The cause of the old hang is not named.

### Ty's step for item 0 (no spend, no speaking, under 3 minutes)

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Terminal, LocAI-Studio folder: `npm run probe -- --stage afm-3 --only afm3-permissive-split --sha <tip>`
3. Paste the receipt (or its comment number on issue #101) into the P1b session. The other parts read NOT_SELECTED; that is expected with `--only`.

## Verification (item 0 push, as written then)

Linux container, before the push:
- `npm run test:quick -- --pre-push`: PRE-PUSH PASS, the boot check (its build includes the typecheck) and 203 test files (2 NOT RUN, need macOS: `tai-senses.ts`, `v686-mic.ts`); 404 left to the push (sandbox-ci). For the milestone run it lists the same entries as P1a and M2 (E1 `suites.ts` against `origin/main`, UNCOVERED `boot-check.mjs` and the three layout tests' `entry.tsx`).
- `node scripts/preflight.mjs`: PREFLIGHT_METADATA_PASS.
- `node --test scripts/probe/afm-3.test.mjs`: 15 pass. `afm-2.test.mjs` and `probe.test.mjs`: 128 pass.
- Swift: the four programs are not compiled anywhere until Ty runs the step.

## Item 1: one Apple session per conversation, with profiles

- **Cause.** `appleBrain.ts` kept two native sessions per conversation (one with tools, one tool-less for light turns), each caught up on the other's turns by re-sent text. On Ty's Mac no profile had ever run: `appleMakeSession` used the native profile only when the setting was not Permissive and there were no tools.
- **Change, Swift.** New file `scripts/tai-native/Senses/AppleTurnProfiles.swift`: `AppleTurnProfiles<T: Tool>`, a `DynamicProfile` with a light profile and a tool profile over one fixed tool set (zero to eight tools).
  - Light: the light instructions; the tools are declared but every call is refused in `.onToolCall` (it throws `AppleProfileToolRefusal`); `.historyTransform` shows the last 8 history entries (4 turns, as measured), opened on an owner prompt. The stored history is whole.
  - Tool: the tool instructions and the same tools. `capabilities/dispatch.ts` still decides and runs every call (TypeScript). The hook is a second guard only.
  - Both: `.model(state.model)`, one model value held per conversation: the permissive model under Ty's setting, the default model otherwise.
- **Change, LocAI Senses.** `AppleModelModule.swift`: `open` takes `profiles: true` and `lightInstructions` and answers `profiles`: "native", or why not ("not-compiled", "no-light-instructions", "not-asked"). `respond` takes `profile` ("light" or "tool"); a session with profiles is always asked streamed; the result carries `profiles`, `profile`, `profileSwitched`, `guardrails`. A tool call the light profile refused ends the call with code `profile-tool-refused`. Compaction restarts a profile session with the same two profiles, each carrying the summary. `availability` reports `turnProfiles` (whether the profiles compiled).
- **Build safety.** `scripts/tai-native/build.mjs` `turnProfileFlags` typechecks `AppleTurnProfiles.swift` by itself first and passes `-D LOCAI_TURN_PROFILES` only if it compiles. The native build result carries `turnProfiles: { compiled, firstError? }`. A wrong spelling cannot stop LocAI Senses building.
- **Change, TypeScript.** `appleBrain.ts` opens the tool session asking for the profiles. When LocAI Senses answers "native", one session answers light and tool turns. The turn's `profile` comes from `isLightTurn`, which is set by LocAI's rules and the typed decision, never by the turn's words. There is no second light session and no catch-up text between sessions (a turn Qwen or the cloud answered is still caught up once). The light profile's fixed instructions are the light persona (without the `lc.tools` fact) plus the existing sentence "Answer directly. No tools are needed for this." (`NO_TOOLS_NEEDED_LINE`, the sentence `scopeLine` already used; no new wording). The working line stays in the prompt (measured: no cost there, +572 ms inside the instructions).
- **Never a hang.** `PROFILE_FIRST_WORD_MS` is 8,000 ms. A profile session that gives no first word (or tool call) in that time is cancelled and closed. The same turn is answered on the two-session path (each session caught up from the shared history), and that turn's and later turns' records say why. Once per conversation.
- **A tool call the light profile refuses.** The turn runs again in the tool profile (`appleProfile.lightRefusedATool: true`).
- **A tool-set change** (a capability switched) reopens the session as before; the next turn is caught up from the shared history. `prewarm()` is unchanged. The fixture twin (`scripts/tai-native/fixture-broker.mjs`) mirrors `open`, `respond` and `decide`.
- **Turn record.** `route.appleProfile = { session: 'profiles' | 'sessions', name: 'light' | 'tool', switched, guardrails, notRun?, lightRefusedATool? }`. The `notRun` reasons: "this LocAI Senses build did not compile the profiles (see the native build report)", "this LocAI Senses build predates profiles", "a profile session gave no first word within 8 s, so this conversation went on with the two sessions", "the light profile was given no instructions".
- **The routing decision runs under Ty's guardrails setting.** `router.ts` `appleDecide` sends `guardrails` when it is not Default; LocAI Senses `decide` opens its session on that model. If the permissive model cannot give a typed decision (any error but a refusal or a cancel), it asks once more on Default and says `guardrails: "default-after-permissive-failed"`. The decision's record says which ran (`route.decisionParts.guardrails`). The model card's sentence changed from "Typed decisions always keep Default" to "The routing decision runs under the same setting" (`modelConfig.ts`; `tests/mounted-ui/tai-model-cards.tsx` updated).
- **Not proven on Ty's SDK.** Three spellings in `AppleTurnProfiles.swift`: a plain `if` around a tool inside a Profile's own builder (the split probe proved it in a dynamic-instructions body; Apple's reference gives Profile the same builder); `case .prompt` over the history's entries; and `.model`, `.historyTransform` and `.onToolCall` together on one profile. If one does not compile, the native build report says so (`turnProfiles.firstError`) and the two-session path runs.
- **Not changed.**
  - The older native working profile (`AppleWorkingProfiles.swift`, a tool-less Default session with the working line inside its instructions) still exists and is used only when the profiles do not run on a Default-guardrails Mac. It is the form measured at +572 ms when the line changes.
  - A turn rerun after a light refusal can read `switched: true`.
  - If compaction (a context overflow) takes longer than 8 s before the first word, the bound would wrongly fall back to the two sessions. The conversation continues and the record says so.
  - Under Permissive, the profiles' first-word times at TAI's real size are not measured (the split probe used small programs). Checkpoint P's export shows them.

## Item 2: the fresh-information field

- **Cause.** The app sent the `needs_fresh_information` description that existed before P1b (kept in the probe as `BEFORE_P1B_DESCRIPTION`). The result of P1a's comparison of it with the candidate is not restated here.
- **Change.** `ROUTER_SCHEMA`'s `needs_fresh_information` description (`router/intents.ts`) is the measured candidate, word for word. `ROUTER_VERSION` is 2 (the registry's lock text says a change ships as a new router version). The two check-up datasets that carry the router's schema were updated to match (`scripts/tai-native/evals/datasets/routing-accuracy.json`, `typed-output.json`: description and router version 2).
- **Not changed.** The `afm-3` part `afm3-fresh-field` still compares the two: the description before P1b is kept in the probe (`BEFORE_P1B_DESCRIPTION`), the metrics are still named today and candidate, and its probe-list title says so.
- **Not verified.** The twelve questions are tested with a stand-in decision in the Linux tests. How Apple's real decision answers them with this description in the app is for Checkpoint P's export.

## Item 3: every turn's judgement comes from the typed decision

- **Cause.** Word lists and a pre-screen (words in the sentence) decided whether the decision was asked and whether a turn was fresh. A fresh follow-up was never looked up, and a decision slower than the 600 ms hold was never used.
- **Change: the word lists and the pre-screen are removed.**
  - Removed: `QUESTION_WORD`, `SPECIALIST`, `PRESCREEN_MIN_WORDS`, `preScreen`, `followUpKind` (`router/conversation.ts`); `FRESH_WORDS` as an export and the follow-up rule that read it (`hybridBrain.ts`); `NEWS_CUE`, `OWNER_THINGS`, `freshNewsQuery` and the news lookup before routing (`browser/webLookup.ts`); the 'prescreen' arrangement, `loadRoutingArrangement`, `saveRoutingArrangement` (`localBrain.ts`) and `createHybridBrain`'s `arrangement` option. A saved `locai:tai:routing-arrangement:v1` value is no longer read.
  - Kept: `QUESTION_OPENERS`; `completeRequest` (now without the mid-sentence question-word list: it ends in "?", opens as a question, or opens with explain, describe, compare or tell me, and has 5 words or more); the conversation state (continues, cut short, asked).
- **Change: the new flow, with conversation routing active (Automatic, macOS 27).**
  - A turn one of LocAI's own rules owns takes no decision, as before: a look, a file search, a calendar turn, small talk ("thanks", "nice"), a sum, a unit conversion, a definition.
  - A turn that already carries something LocAI read for it takes no second decision. Web page text is answered by Qwen from the pages (so Apple cannot hand a lookup's own answer up again: Ty's P1a answer 1). Any other read (a page or mail summary, a shelf, the Mac's own read) is answered by Apple as a light turn.
  - Every other turn takes one typed decision. Alongside it, unheard: Apple's light answer; or, when Qwen or the cloud answered the turn before, Qwen's head start.
  - Apple's first words are held for the decision at most `DECISION_HOLD_MS`, now 2,500 ms (was 600). At 600 the hold ran out on every turn on Ty's Mac (decision 1,083 to 2,364 ms) and the decision would never have been used. When 2,500 ms runs out, Apple's answer goes ahead and the record says `decisionLate`.
  - `needs_fresh_information` sends the turn to LocAI's existing lookup.
  - After a turn Qwen answered: the thread stays with Qwen when the state says so (the words continue the turn before, the reply before was cut short, or it asked Ty something); otherwise the decision says who answers. A turn it gives to Apple there is a remark and carries no recalled memory (P1a item 5, unchanged).
  - A turn the typed decision gives to Apple is a light turn (path light, the light profile). Before, only LocAI's rules made a turn light.
  - `reasoning_depth`: Apple answers only when the decision says `fast_lane_ok`, light, not fresh, not frontier and the intent is in the fast set (the router rule, unchanged). The recipe sum with moderate or deep goes to Qwen (tested).
- **Also built from Ty's P1a answers.** Answer 1 (above). Answer 2: a hand-up's earlier question is looked for only in Ty's last two turns (`webLookup.ts` `HAND_UP_LOOK_BACK_TURNS`). Answer 3 (a Hands task is "just finished" for 10 minutes) is not built.
- **One word list is left, a question for Ty.** `router.ts` still has one word list, no longer exported, renamed `NOT_A_SIMPLE_SHAPE` (it was `FRESH_WORDS`). It decides nothing about fresh information now. Its one use: a message naming any of those words is not claimed by the three shape rules (a sum, a unit conversion, a definition), so it goes to the typed decision. Without it "how many meetings are in my schedule" would read as a unit conversion.
- **Untouched, not named in the brief.** The small-talk rule (whole-message pleasantries) and `appleBrain.ts` `TIME_WORDS` (a light turn gets a short date line only when its words touch a date or time).
- **Older probe parts moved to the new flow.** `pickup-routing-flagged` (metric `flaggedPreScreened` is now `flaggedDecided`; the decisions for its light and non-answer sentences are scripted light, `lightDecisionScripted`). The `talk` probe's `RuleFollowUp` (tier rules and `preScreen` follow-up) will read false, because a follow-up's decision is now tier `apple-model`.

## Expected first-word change per turn type

Built from numbers measured on Ty's Mac. **None of these changes is measured in the app yet.** Checkpoint P's export gives the real ones.

Numbers used:
- Apple light first word 530 ms (two sessions) and 513 ms (one session, Default guardrails).
- Apple tool turn 960 ms (two sessions) and 1,139 ms (one session).
- The decision: 1,083 ms standalone; 1,134 ms alongside Apple's answer; 1,278 ms alongside Qwen (short prompt); 2,067 to 2,364 ms in Ty's 11-21 conversations.
- Qwen's first token +39 ms with the decision alongside; Qwen's first words in a conversation about 1.2 s (Checkpoint A).

| Turn type | Before | Now | Change |
|---|---|---|---|
| Rule-owned turn that is light ("thanks", "nice", a sum, a calendar question) | no decision, about 530 ms | no decision, about 513 ms | about the same |
| Rule-owned tool turn | about 960 ms | about 1,139 ms | about +180 ms |
| Light turn the rules do not own (a plain short question) | about 0.5 s, no decision | Apple's words wait for the decision: about 1.1 to 1.3 s if the in-app second does not show beside Apple's answer, 2.1 to 2.4 s if it does; never more than 2.5 s | +0.6 to +1.9 s |
| Follow-up after a turn Qwen answered | about 1.2 s, straight to Qwen, no decision | Qwen's words wait for the decision: about 1.3 s to 2.4 s | +0.1 to +1.2 s |
| Fresh question | looked up only when a word list flagged it and the decision said fresh; a fresh follow-up was never looked up | every fresh turn: the decision (1.1 to 2.4 s), then the lookup's own time; a fresh follow-up that before got Qwen's answer from memory in about 1.2 s is now looked up | longer, by the decision plus the lookup |
| First-turn question the decision gives to Qwen (for example the recipe sum) | when the word list flagged it, Qwen's head start ran beside the decision | Apple's light answer runs beside the decision, so Qwen starts when the decision lands | about +0.2 s (his measured first token) to +1.2 s (his first words in a conversation) |

Under Permissive the profiles' first-word times at TAI's real size are not measured. The 513 and 1,139 ms are Default-guardrails numbers.

## The in-app decision's extra second

- **Not named. Stopped and reported.**
- **Why.** The brief said to find it from the turn timings in Ty's transcripts. Those transcripts are not in the repository and were not given to this session, so their timings could not be read. It was read from the code and the receipts instead.
- **What the code says.** `decideMs` is LocAI Senses' own time from the call arriving to the answer (`AppleModelModule.swift` `decide`). So the extra second is inside LocAI Senses or the model, not the launcher.
- **Ruled out as the whole cause, by measurement.** Apple's light answer alongside (`pickup-routing-cost` on `9ea94cd6`: the decision took 1,134 ms alongside it). Qwen generating a short prompt alongside (`afm-3`: 1,278 ms through the real LocAI Senses decide).
- **Not ruled out.**
  1. Qwen reading his real, large prompt on the same GPU at the same moment (the `afm-3` contention prompt was two short lines; Checkpoint A's 1.2 s against 7.6 s was at real size).
  2. More fields and longer instructions when the desk or the Hub is in play.
  3. Waiting for LocAI Senses' main thread during a live conversation.
  4. The two prewarms that fire when Ty starts speaking (voice turns only).
- **Built instead (no probe).** Each decision's record now carries where its time went and what ran beside it:
  - `route.decisionParts`: `queuedMs` (waiting for LocAI Senses' main thread), `setupMs` (schema and session), `modelMs` (the model), `fields`, `instructionChars`, `guardrails`.
  - `route.decisionAlongside`: any of `apple-answer`, `qwen-head-start`, `summary`.
- **How Checkpoint P's export names it.** Compare `modelMs` on turns with and without `qwen-head-start`, and against `fields`. A large `queuedMs` points at LocAI Senses' main thread.

## Item 4: an honest "I don't know" about Ty is an answer

- **Cause.** On 11-21, "What am I building above my desk?" (nothing in memory): Qwen asked what he meant, that was caught as a non-answer to a complete question, and Apple's private cloud was asked. 14.5 s to first sound for "I don't know".
- **Change (state, not words).** When the typed decision's intent is `memory` and nothing was recalled for the turn, `ownThings` is true. Then Qwen's reply is not judged as a non-answer (a hand-up is still a hand-up), the private cloud is not asked (neither for a deep or frontier decision nor after a reply), and the record says `ownThings: true`.
- **Not verified.** Whether Apple's decision labels Ty's sentence intent `memory` on his Mac. The schema has no description for each intent. If Checkpoint P's export shows another intent for that turn, this rule did not apply, and the next step is a measured change to the schema (a field or an intent description), which this gate did not make.
- **Not changed.** With a memory recalled, or another intent, the old catch still applies (tested).

## Item 5: the working-mode control

- **Cause.** `src/components/TaiWorkingMode.tsx` drew the working mode as the shared Select, a caret menu. Ty rules those out.
- **Change.** One shared Segmented in its fill form: Auto plus the six states P1a keeps, values unchanged. Choosing a state pins it; Auto unpins. The conversation-style control is separate and untouched.
- **Layout, measured in the built app in headless Chromium.** The rail is 272 px and the control gets 245 px. Seven choices on one line leave 22 px of text each, which clips six of the seven short labels; so they are an even grid, four a row (4 + 3). The full names do not fit a cell either (48 px; "Conversation" needs 74 px), so the visible labels are short: Auto, Talk, Sources, Plan, Inspect, Do, Verify. Each choice's full name (Conversation, Review sources, Planning, Inspection, Execution, Verification) is its hover text and its spoken name. The widest label, Sources, uses 45.7 of 48 px (measured with Inter on Linux; not checked on a Mac).
- **Auto on a local session.** The state the last reply ran in carries a mark (a dashed edge and a corner dot, not colour alone) and the help line names it: "Auto · last reply ran as Planning." Before any reply: "Auto follows what TAI is doing." Pinned: "Pinned to Planning. Auto lets TAI pick. Permissions stay the same." Not a local session: the choice is shown and cannot be changed ("Saved for local TAI. This session keeps its current settings.", unchanged).
- **Shared building block.** `Segmented` (`src/components/ui/index.tsx`, `src/styles/78-ui-blocks.css`) gained four optional things, none changing existing callers: `columns` (a grid), a per-choice `title`, `mark`, `disabled`.
- **State.** `workingMode.ts`: `noteWorkingState` and `lastWorkingStateRan` hold the state the last reply ran in, noted by `appleBrain.ts` and `qwenResponder.ts` when they ask their model (a Qwen head start only once it is adopted). `route.workingState` is on the turn.
- **Not verified.** The enabled, marked and pinned looks were checked in a harness with the app's stylesheet at 245 px (light and dark). Only the not-local state was seen in the real rail, because no launcher runs on Linux. Nothing was seen on a Mac.
- **For Ty to judge.** Someone using voice control hears the full names, while the buttons show the short ones.

## Tests

**New files** (the two live-session files and the mounted one are in `V688_REGRESSIONS`; their claims are declared in `planIntent.ts`):

- `tests/live-session/v688-p1b-turns.ts`, 12 proofs. Claims `v688.p1b.fresh_field` (2), `v688.p1b.judgement_from_the_typed_decision` (9), `v688.p1b.own_things_honest_answer` (1).
  - `v688.p1b.the_fresh_field_is_the_description_measured_on_tys_mac`
  - `v688.p1b.the_twelve_fresh_field_questions_take_their_expected_sides`
  - `v688.p1b.a_first_turn_takes_one_decision_with_apples_light_answer_alongside`
  - `v688.p1b.a_follow_up_is_judged_alongside_qwens_head_start_and_a_current_one_is_looked_up`
  - `v688.p1b.conversation_state_keeps_the_thread_with_qwen_otherwise_the_decision_says`
  - `v688.p1b.the_recipe_sum_is_kept_from_the_light_lane_by_reasoning_depth`
  - `v688.p1b.no_word_list_decides_who_answers`
  - `v688.p1b.a_decision_slower_than_the_hold_lets_apples_answer_go_ahead_and_says_so`
  - `v688.p1b.a_turn_that_carries_a_read_takes_no_second_decision`
  - `v688.p1b.the_released_today_question_reaches_the_lookup_by_the_decision`
  - `v688.p1b.the_decision_record_carries_its_parts_and_runs_under_tys_guardrails`
  - `v688.p1b.tys_desk_question_with_nothing_recalled_is_answered_honestly_no_cloud`
- `tests/live-session/v688-p1b-profiles.ts`, 8 proofs, claim `v688.p1b.one_apple_session_with_profiles`.
  - `v688.p1b.the_not_run_reasons_name_why`
  - `v688.p1b.one_session_answers_light_and_tool_turns_and_each_turn_names_its_profile`
  - `v688.p1b.the_profiles_run_under_permissive_and_the_record_says_so`
  - `v688.p1b.when_the_profiles_did_not_open_the_two_sessions_run_and_every_turn_says_why`
  - `v688.p1b.a_silent_profile_session_falls_back_once_and_the_same_turn_is_answered`
  - `v688.p1b.a_tool_call_the_light_profile_refuses_runs_the_turn_again_in_the_tool_profile`
  - `v688.p1b.a_switched_capability_reopens_the_session_and_nothing_is_lost`
  - `v688.p1b.through_the_launcher_the_twin_opens_the_profiles_and_its_light_profile_refuses_a_tool`
- `tests/mounted-ui/v688-p1b-working-mode.tsx`, 4 proofs, claim `v688.p1b.working_mode_control`.
  - `v688.p1b.working_mode_is_one_radiogroup_of_seven_not_a_caret_menu`
  - `v688.p1b.choosing_a_state_pins_it_and_auto_unpins`
  - `v688.p1b.auto_marks_and_names_the_state_the_last_reply_ran_in`
  - `v688.p1b.not_local_shows_the_choice_and_cannot_change_it`
- `scripts/tai-native/turn-profiles.test.mjs`, 4 script tests (node `--test`).
- `scripts/probe/afm-3.test.mjs`, 15 script tests (3 new for item 0; 1 changed for item 2).

Script tests are not listed anywhere, as before.

**Changed to the new promises, none weakened, no proof deleted without a replacement:**

| File | Change |
|---|---|
| `tests/live-session/v6873-conversation.ts` | `v6873.d1.prescreen_arrangement_and_owner_choices` → `v6873.d1.every_unrecognised_turn_is_decided_and_owner_choices`; `v6873.d1.prescreen_and_non_answer_rules` → `v6873.d1.state_rules_and_non_answer_rules` |
| `tests/live-session/v6874-floor-routing.ts` | `v6874.d1.follow_up_rule_skips_the_typed_decision` → `v6874.d1.a_follow_up_takes_the_typed_decision_alongside_qwens_head_start`; other proofs set up after a Qwen-answered turn; path light is now decision-made |
| `tests/live-session/v6875-gate8-router.ts` | one arrangement |
| `tests/live-session/v688-p1a-turns.ts` | the same outcomes reached through the typed decision; Ty's P1a answers 1 and 2 added |
| `tests/live-session/v688-u2-turns.ts` | `v688.u2.hub_in_play_one_decision_with_apple_started_alongside_in_both_arrangements` → `v688.u2.hub_in_play_one_decision_with_apple_started_alongside` |
| `tests/live-session/v688-u3-turns.ts` | `v688.u3.question_openers_are_one_closed_class_used_by_both_rules` → `v688.u3.question_openers_are_one_closed_class_of_grammar` |
| `tests/live-session/v688-u4-web.ts` | `v688.u4.a_follow_up_qwen_hands_up_is_looked_up_without_a_routing_decision` → `v688.u4.a_follow_up_qwen_hands_up_is_looked_up` |
| `tests/live-session/v6871-web-lookup.ts` | `v68713.news_questions_are_fresh` replaced by `v68713.a_news_question_is_claimed_by_no_rule_and_reaches_the_typed_decision`; `v68713.news_question_looked_up_before_routing` replaced by `v68713.news_question_looked_up_when_the_decision_says_fresh` |
| `tests/mounted-ui/tai-model-cards.tsx` | the card's sentence about the routing decision |
| `scripts/probe/pickup.test.mjs` with `probes/pickup-routing-flagged.mjs` | moved to the new flow |

**Registries.** No registry (`suites.ts`, `planIntent.ts`, `scripts/quick-lane-data.json`, `docs/TEST_DISPOSITION.md`) named an old proof id, so none needed a rename. Two older gate reports still name old ids (`GATE_U2.md`: `v6874.d1.follow_up_rule_skips_the_typed_decision`; `GATE_U4.md`: `v688.u4.a_follow_up_qwen_hands_up_is_looked_up_without_a_routing_decision`). They are left as written.

**A real bug the moved tests caught, fixed.** `qwenResponder.ts` wrote the working-state route fact before a head start was adopted. It now waits for adoption, like every other fact of a head start.

## Not done

- The in-app decision's extra second is not named (section above).
- Item 3 answer 3 of P1a (a Hands task counts as just finished for 10 minutes) is not built.
- Nothing in items 1 to 5 is measured or seen on Ty's Mac. Swift (`AppleTurnProfiles.swift`, `AppleModelModule.swift`) is not compiled on Linux; the sandbox Mac compiles LocAI Senses on push.
- Under Permissive, the profiles' first-word times at real size are not measured.
- Whether Apple's decision labels "What am I building above my desk?" as intent `memory` is not verified.
- The older tool-less native working profile is left in place.
- The cause of the old `afm3-permissive-profile` hang is not named.

## Questions for Ty

1. **Item 3: Apple's first words now wait up to 2.5 s for the routing decision on every turn the rules do not own (it was 600 ms, which the decision never met on your Mac). Keep 2.5 s, or name another bound?**
2. **Item 3: one word list is left in `router.ts` (not exported, renamed `NOT_A_SIMPLE_SHAPE`). It only stops a sum, unit-conversion or definition rule claiming a message that names things like "schedule" or "file"; it decides nothing about fresh information. Remove it too (then "how many meetings are in my schedule" could read as a unit conversion), or keep?**
3. **Item 3: the small-talk rule (whole-message pleasantries such as "thanks" and "nice") and the date-word list that gives a light turn a short date line were not in the brief and are untouched. Leave them?**
4. **Item 3: a turn that carries web pages LocAI read is now always answered by Qwen, and any other read (a page or mail summary) by Apple as a light turn, with no second decision. Agreed?**
5. **Item 4: "about your own things" is read as the decision's intent `memory` with nothing recalled. If Checkpoint P's export shows another intent on "What am I building above my desk?", the rule did not apply; the next step would be a measured change to the decision's schema. Go ahead then?**
6. **Item 5: the working-mode buttons show short names (Talk, Sources, Plan, Inspect, Do, Verify) because the full names do not fit the rail; the full names are the hover text and spoken names. Are the short names right?**
7. **Item 1: the older tool-less "native working profile" is still used when the profiles cannot run on a Default-guardrails Mac. Remove it in a later gate?**
8. **P1a answer 3 (a Hands task counts as just finished for 10 minutes) is still not built. Which gate?**

Answered by Ty (2026-11-21, P1b): Permissive stays; the `afm3-permissive-split` receipt (issue #101, comment 7069828970) says `ALL_FOUR_WORK`.

## Checkpoint P

About 10 minutes, typed, no spend.

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI (LocAI Senses rebuilds once).
2. Already done: `npm run probe -- --stage afm-3 --only afm3-permissive-split` passed on `5a9c4ea7` (`ALL_FOUR_WORK`). Not needed again.
3. Web pages on: Hub › Test Lab › What TAI can do › Discover capabilities › Reminders and Mail › Let TAI open, search and read web pages.
4. Hub › Test Lab, Qwen + Apple Intelligence, a new conversation, typed one at a time: "What can you tell me about the latest ChatGPT models?" · "thanks" · "Has Apple released a new MacBook this month?" · "What am I building above my desk?" · "What's on my calendar tomorrow?" · "A recipe for 4 people uses 300 grams of flour. I'm cooking for 10 and have 200 grams. How many more do I need?" · "nice". End it; export the conversation (JSON).
5. Look once at Hub › Test Lab › the settings rail › Working mode: seven buttons on two rows, no caret; after the conversation, with Auto chosen, one state is marked and named under it.

### What the export should show

- **Every Apple turn:** `route.appleProfile` with session `profiles`, name light or tool, `switched`, guardrails `permissive-content-transformations`. Or session `sessions` with a `notRun` reason: then that reason is the thing to report, together with the native build report's `turnProfiles.firstError`.
- **Every decided turn:** `decideMs`, `decisionParts` and `decisionAlongside`.
- **Turn 1 ("latest ChatGPT models") and turn 3 ("new MacBook this month"):** `needsFreshInformation` true, and looked up.
- **"thanks" and "nice":** no decision (LocAI's rule), answered light.
- **"What am I building above my desk?":** its `intent`. If it is `memory` with nothing recalled: `ownThings: true` and no cloud call.
- **"What's on my calendar tomorrow?":** LocAI's calendar rule, no decision.
- **The recipe sum:** `reasoningDepth` and who answered. It must not be Apple's light answer unless the decision said light.
- **Every turn:** `workingState` and the first-word time.

## Verification

Linux container, on the tree as pushed (P1b merged with M2b, `3b72b8ff`, which another session pushed meanwhile; two conflicts, both in registries, both gates' entries kept):

- `npm run test:quick -- --pre-push`: **PRE-PUSH PASS**, the boot check (BOOT CHECK PASS, 62 views, 0 failed; its build includes the typecheck) and 203 test files (2 NOT RUN, need macOS: `tai-senses.ts`, `v686-mic.ts`). 411 test files left to the push (sandbox-ci). For the milestone run it lists the same entries as P1a and M2: E1 `src/utils/bench/suites.ts` (planned against `origin/main`), UNCOVERED `scripts/boot-check.mjs` and the three layout tests' `entry.tsx`. It was run twice: before the merge (PASS, 410 left) and after it.
- `npx tsc -b --pretty false`: no output. `node scripts/preflight.mjs`: PREFLIGHT_METADATA_PASS. `npm run check:artifacts`: OK.
- Run by hand after the merge, all pass: `v688-p1b-turns` (12), `v688-p1b-profiles` (8), `v688-p1b-working-mode` (4), `v688-p1a-turns`, `v688-u4-web`, `v6873-conversation`, `v6874-floor-routing`, `tai-persona-registry`, and M2's and M2b's `v688-gate-m2-recall`, `v688-gate-m2b-tagger`, `tai-memory`.
- Run by hand before the merge: every test file that imports a changed module directly (60 files): 57 pass; 3 end only in their Swift simulations' NOT RUN lines (`tai-senses`, `v686-iphone-senses`, `v6862-apple-tools`). A wider run by a helper before the last two fixes (161 files that reach the changed modules, plus the probe, native and store script tests): 153 pass, 7 NOT RUN for Swift only, and `v6865-live-beats-background.ts` failed once under four-at-a-time load and passed twice alone (an ordering test in the memory indexer, not touched here).
- Script tests: all 776 in `scripts/` passed before the new `turn-profiles.test.mjs` was added; then `turn-profiles.test.mjs` (4), `afm-3.test.mjs` (15) and `pickup.test.mjs` (10) pass.
- Sandbox CI on the item 0 push `5a9c4ea7`: success (run 44953424183). The verdict for this push had not landed when this was written.
- **Not run, said plainly.**
  - Swift is not compiled here: `AppleTurnProfiles.swift` and the changes to `AppleModelModule.swift` are first compiled by the sandbox Mac on this push, and on Ty's Mac when LocAI restarts. If the profile file does not typecheck there, LocAI Senses still builds, and every Apple turn's record says the profiles did not run.
  - Nothing in items 1 to 5 has run against Apple's model or Qwen. The fixture twin stands in for both.
  - The new proofs were not each checked to fail with their fix reverted.
  - The local, marked and pinned looks of the working-mode control were seen only in a harness with the app's stylesheet, not in the running app.
