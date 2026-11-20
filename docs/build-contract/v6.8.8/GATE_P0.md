# v6.8.8 Block P, P0: Apple's Dynamic Profiles measured, and a real side-by-side for picture reading - report

**Gate.** P0 (plan amendment 1, section 6.4). Branch `claude/zealous-lamport-joay5y`. Measurement and Workbench only: nothing about how TAI takes or answers a turn changed. No change to routing, prompts, persona, or which model reads a picture in a conversation.
**Not verified on Ty's Mac.** Nothing here is owner-Mac acceptance. Swift is compiled nowhere yet: the Linux container has no `swiftc`; the sandbox Mac compiles on push; Checkpoint P0 compiles it on Ty's Mac. Pushed on the branch; the candidate is the branch tip named in the session report.

## Causes

- **Workbench refused big pictures (house rule 15).** `readDroppedPicture` refused over 200 KB (`BRIDGE_MAX_PICTURE_BYTES`). The brief named the launcher's 300 KB request limit (`services.mjs` `readBoundedJson`). The code shows two more caps after it: the supervisor's 256 KiB argument cap (`supervisor.mjs` `MAX_ARGS_BYTES`; "large data goes through the exchange directory") and the 1 MiB broker frame cap, in both Node and Swift (`BrokerCore.swift` `BROKER_MAX_FRAME`). Raising the launcher limit alone could not carry 4 MB, and raising the frame cap would change the protocol for every LocAI Senses module.
- **Finished jobs stayed on Today.** In `src/components/TaiJobs.tsx` "Got it" only set `seen`. Finished jobs were never removed, and Today kept the newest twelve.
- **Side-by-side was one look.** `lastLook.ts` kept one look, so there was nothing to compare across.

## What changed

### Item 1: probe stage `afm-2`
Steps: `kit-self-check`, `os-build`, `locai-launcher`, `native-apps-build`, `senses-sdk27-build`, `afm2-pcc-as-model`, `afm2-tools-per-profile`, `afm2-modifiers`, `afm2-tool-call-hook`, `afm2-history-transform`, `afm2-continuity`, `afm2-switch-cost`, `afm2-picture-in-session`, `afm2-picture-compare`. One y at most: the private-cloud step asks first, so the y comes at the start.
- `scripts/probe/probe-list.json`; programs in `scripts/probe/probes/afm2-lib.mjs`; judging in `afm2-steps.mjs`; one thin module per step, `afm2-<case>.mjs`.
- Each case is its own standalone Swift program, compiled (`xcrun swiftc -parse-as-library -swift-version 5`) and run on the Mac. It prints one line `AFM2-RESULT {json}` of numbers, true/false and error codes. Programs and compiler output stay in `.locai/probe/logs/afm-2/`.
- A program that does not compile fails with `DOES_NOT_COMPILE` and carries `errorLine` (in the program), `errorBodyLine` (in the case body in `afm2-lib.mjs`), `errorCol`, `errors`, and in detail `errorKind` (`CANNOT_FIND`, `NO_MEMBER`, `ARGUMENT_LABEL`, `CLOSURE_SHAPE`, `TYPE_MISMATCH`, `RESULT_BUILDER`, `NOT_AVAILABLE`, `COMPILE_ERROR`) and the scrubbed compiler message.
- Common not run: `PLATFORM`, `SDK_27_REQUIRED`, `AFM_UNAVAILABLE`, `MACOS_27_REQUIRED`. Run failures: `RUN_TIMED_OUT`, `RUN_EXIT_<n>`.
- `afm2-pcc-as-model`: first line of its question: "This step spends two calls of your free daily Private Cloud Compute allowance (one from a small test program, one from LocAI Senses)." Fixed prompt "Reply with the single word ready." A standalone program with `Profile{...}.model(PrivateCloudComputeLanguageModel())`, and LocAI Senses through the new probe-only module `afm2Probe`, op `pccProfile` (`scripts/tai-native/Senses/AppleProbeAFM2.swift`): it ignores the caller's arguments, makes at most two calls per run of LocAI Senses, and answers numbers and codes only. `.model(_:)` is unproven, so `scripts/tai-native/build.mjs` typechecks those exact lines first (`pccProfileFlags`, `PCC_PROFILE_CHECK_LINES`) and passes `-D LOCAI_PCC_PROFILE` only if they compile. A wrong spelling can never stop LocAI Senses building; the op then answers not-compiled. Pass `BOTH_ANSWERED`; fail `STANDALONE_ONLY`, `SENSES_ONLY`, `NEITHER_ANSWERED`, `STANDALONE_DOES_NOT_COMPILE`; not run `OWNER_CHECK_NEEDED`, `OWNER_SKIPPED`. Detail `sensesErrorCode` (`SENSES_HAS_NO_AFM2_PROBE`, `SENSES_SPELLING_NOT_COMPILED`, `pcc-error`, ...), `sensesErrorType`, `sensesErrorCase`, `sensesErrorDomain`; metric `sensesErrorNsCode`; the same for the standalone program.
- `afm2-tools-per-profile`: two profiles in one `DynamicProfile`, a tool (`lookupCode`) only in the first. Pass `TOOL_ONLY_IN_FIRST_PROFILE` (or `..._SECOND_ERRED`). Fail `FIRST_TURN_FAILED`, `MODEL_DID_NOT_CALL_TOOL_IN_FIRST`, `TOOL_CALLED_ANSWER_LACKS_ITS_RESULT`, `TOOL_CALLED_IN_SECOND_PROFILE`, `SECOND_PROFILE_GAVE_THE_TOOLS_ANSWER`. Metrics `callsInFirst`, `callsInSecond`, `codeInFirst`, `codeInSecond`, `firstMs`, `secondMs`.
- `afm2-modifiers`: four programs: `.temperature(0.2)`, `.reasoningLevel(.light)`, `.reasoningLevel(.deep)`, `.model(SystemLanguageModel.default)`. Per variant `<v>Compiled`, `<v>Answered`, `<v>Correct`, `<v>Ms`. Pass `ALL_MODIFIERS_RAN`; fail `SOME_MODIFIERS_FAILED`, `NO_MODIFIER_RAN`.
- `afm2-tool-call-hook`: `.onToolCall` throws. Pass `HOOK_REFUSED_ERROR_REACHED_CALLER` (or `..._WRAPPED`). Fail `TOOL_RAN_DESPITE_HOOK`, `MODEL_DID_NOT_CALL_TOOL`, `HOOK_THREW_BUT_TURN_ANSWERED`, `HOOK_ERROR_REACHED_CALLER_WRAPPED_UNNAMED`, `OTHER_ERROR_REACHED_CALLER`. Metrics `threw`, `errorIsHookRefusal`, `hookCalls`, `toolBodyRuns`, `ms`.
- `afm2-history-transform`: a profile with `.historyTransform` keeping the last 2 entries; two spellings tried in order (`Array(history.suffix(2))`, then `Transcript(entries: history.suffix(2))`), the first that compiles runs (`variantUsed`). Pass `TRIMMED_VIEW_STORED_HISTORY_KEPT`. Fail `TRANSFORM_NEVER_CALLED`, `TRIMMED_PROFILE_STILL_RECALLED`, `STORED_HISTORY_CHANGED`, `STORED_HISTORY_NOT_RECALLED_AFTER`. Metrics `transformCalls`, `transformSawEntries`, `countBefore`, `countAfterShort`, `countAfterFull`, `recalledUnderShort`, `recalledAfter`.
- `afm2-continuity`: a fact under profile A recalled under profile B two turns later in one session. Pass `FACT_RECALLED_ACROSS_SWITCH`. Fail `FACT_LOST_ACROSS_SWITCH`, `HISTORY_RESET_BY_SWITCH`, `TURN_AFTER_SWITCH_FAILED`. Metrics `recalled`, `countBefore`, `countAfter`, `recallMs`.
- `afm2-switch-cost`: time to first words (`streamResponse`) for five turns staying on one profile and five just after a switch, the same prompts, each session warmed by one turn. Metrics `stayMedianMs`, `stayWorstMs`, `switchMedianMs`, `switchWorstMs`, `switchCostMedianMs`. Pass `MEASURED`; fail `SOME_TURNS_GAVE_NO_WORDS`.
- `afm2-picture-in-session`: a synthetic red square attached in a profile session with two turns of history, then a text recall. Pass `PICTURE_ANSWERED_IN_SESSION` (or `..._OTHER_WORDS`); fail `PICTURE_NOT_ANSWERED_IN_SESSION`. Metrics `pictureMs`, `saidRed`, `countBefore`, `countAfterPicture`, `recalledAfterPicture`.
- `afm2-picture-compare` (platform any): reads the newest numbers-only row (suite `picture-compare`, last 3 hours, this commit) the Workbench writes. With Ty at the keyboard it waits up to 20 minutes without a question, printing `THIS STEP IS WAITING FOR YOU`, until every answer is marked. Metrics `looks`, `appleScaled`, `qwenAsked`, `qwenAnswered`, `qwenMarked`, `qwenRight`, `qwenMedianMs`, `qwenWorstMs`, `appleAsked`, `appleAnswered`, `appleMarked`, `appleRight`, `appleMedianMs`, `appleWorstMs`, `waitedMs`. Pass `MARKED`, `PARTLY_MARKED`; not run `NO_PICTURE_COMPARE_ROW`, `APPLE_NOT_ASKED`.

### Item 2: the Workbench picture trial takes any picture
- Instead of raising the launcher limit, a picture larger than 180 KB (`INLINE_MAX_PICTURE_BYTES`) goes through the existing exchange directory (`POST /tai/native/exchange`, already used for dropped images to Vision). `appleModel.respondImage` accepts `image.path`: LocAI Senses reads the file once and deletes it at once, before any other check (`appleImageTrialReadExchange`, the same directory check as `DropSource`). The launcher also deletes it when the request closes, on every path (`services.mjs`). Smaller pictures still go inline, unchanged.
- In the page, `fitPictureForApple` reads the PNG/JPEG header. A picture inside Apple's bound (4 MB, 2,048 pixels) is sent as it is. A larger one is drawn smaller on a canvas in the page (JPEG), and the panel says "This picture was made smaller to fit what Apple takes (4 MB, 2,048 pixels), here on this Mac." Nothing is stored.
- **Finding, not fixed here.** The Desk Lab's no-conversation hand-over (`deskLook` `appleLook` → `askApplePicture` → `pictureFromDataUri` at 200 KB) can fail with `args-too-large` for a picture between about 192 and 200 KB, because 200 KB in base64 exceeds 256 KiB. The new live test proves `args-too-large` for a 195 KB picture. It is a TAI path, so it is left for the planner.
- Swift changed in `AppleModelModule.swift` (the `respondImage` path), the new `AppleProbeAFM2.swift`, and `SensesModules.swift` (registration). Compiled nowhere yet.

### Item 3: side-by-side on the last eight desk looks
- `src/utils/tai/senses/lastLook.ts` keeps the last eight desk looks (`LOOKS_KEPT`), newest first, in page memory only. They are forgotten on reload, after the existing 15 minutes per look (`LAST_LOOK_KEEP_MS`, unchanged), and by "Forget these pictures".
- New `src/components/insights/PictureCompare.tsx` in the same Workbench panel (LocAI › Hub › Decision Lab › TAI's models › Workbench › Try Apple on a picture): a table, one row per look. Each row shows the picture and question, Qwen's answer and time, Apple's answer and time, and Right / Wrong buttons (the shared `Button` with `aria-pressed`) per answer. "Ask Apple about all of them" asks each in turn, with Stop. Totals per model: "right of asked", median time.
- One line in the panel: "A picture you drop in this panel goes to Apple only. Qwen is shown only what the camera or screen captured for TAI." Nothing is sent to Qwen from here; `scripts/locai-qwen-service.mjs` `holdImage` is unchanged.
- `src/utils/tai/bench/pictureCompare.ts` keeps Apple's tries and marks in page memory and writes one numbers-only row (suite `picture-compare`) through the existing `probeRowWriter`.
- The old single-look side-by-side became this table.

### Item 4: Today's finished jobs
In `TaiJobs.tsx` (`onToday`): a done or failed job leaves Today when Ty presses "Got it". A job whose result the conversation gave (`inTurn`), or TAI's own housekeeping (origin heartbeat), leaves as soon as it ends (done, failed or cancelled). Hub rows keep their own rule. TAI › Activity › Actions › Activity history lists every one.

## Tests that changed and why

- `tests/mounted-ui/v6874-apple-picture-trial.tsx`: its "over 200 KB" refusal assertion was rewritten, because Ty reversed that promise on 2026-11-20 (any size is taken). It now asserts that an unreadable file is refused plainly and never sent (house rule 7: tests protect today's promises).
- `tests/live-session/v686-macos27-readiness.ts`: unchanged and passing. `AppleModelModule.swift` still has no `PrivateCloudCompute` text and three `LOCAI_SDK_27` blocks; the probe-only module is its own file.
- New: `tests/mounted-ui/v688-p0-workbench-today.tsx` (Workbench takes any picture; side-by-side on the last eight desk looks; finished jobs leave Today) and `tests/live-session/v688-p0-picture-exchange.ts` (real launcher and fixture LocAI Senses: a picture of any size reaches Apple through the exchange directory and is deleted), both in `V688_REGRESSIONS`. New: `scripts/probe/afm-2.test.mjs` (stage `afm-2`: fake toolchain and fake LocAI Senses).

## Verification

Linux container, before the push:

- `npm run typecheck`: pass. `node scripts/boot-check.mjs`: BOOT CHECK PASS (62 views, 0 failed).
- `npm run test:quick -- --pre-push` (planned against `origin/main`, so it carries the whole branch): one FAIL, `tests/mounted-ui/gallery-radial-preview.tsx`, because this cloud clone is shallow and the test reads commit `94815e99` with `git show`. After fetching that one commit the file passes on its own. Not caused by P0. The P0 tests and the direct importers of the changed files were over its 240 s budget and left to the push, so they were run by hand (below).
- Run by hand, all pass: `scripts/probe/afm-2.test.mjs` (10), `scripts/probe/probe.test.mjs`, `onit-a-picture.test.mjs`, `onit-a.test.mjs`, `hands-native.test.mjs`, `scripts/tai-native/toolchain.test.mjs` (164 in all); `tests/mounted-ui/v688-p0-workbench-today.tsx`, `v6874-apple-picture-trial.tsx`, `v6874-jobs-board.tsx`, `v688-u1.tsx`, `v688-gate-c.tsx`, `v6875-gate8.tsx`, `v6872-insights-workbench.tsx`, `decision-lab-apple-candidate.tsx`, `native-capabilities-lab.tsx`, `tai-native-rail.tsx`; `tests/live-session/v688-p0-picture-exchange.ts`, `v686-macos27-readiness.ts`, `tai-native-broker.ts`, `tai-native-launcher.ts`, `tai-native-build-stall.ts`, `launcher-resilience.ts`, `apple-bridge.ts`, `tai-qwen-vision.ts`, `v6873-desk-sense.ts`, `v6873-desk-look-senses.ts`, `v6873-desk-senses.ts`, `v6873-object-lift.ts`, `v6874-continuity.ts`.
- `tai-senses.ts` and `v686-shortcuts.ts`: everything ran passes except their Swift simulations, NOT RUN (needs macOS).
- Swift: not compiled anywhere yet (no `swiftc` here). The sandbox Mac compiles LocAI Senses on push; the `afm-2` programs compile only on Ty's Mac.

## Not done

- The desk hand-over's 192 to 200 KB failure (finding above): a TAI path, left for the planner.
- Nothing is measured yet: every Dynamic Profiles question is answered only by Checkpoint P0.

## Questions for Ty

1. A picture over 180 KB goes through the exchange directory instead of a raised launcher limit. The launcher limit was not the only cap (256 KiB argument cap, 1 MiB frame cap), and raising the frame cap would change the protocol for every LocAI Senses module. Agreed?
2. The Desk Lab's no-conversation hand-over can fail for a picture between about 192 and 200 KB. Fix it in a later gate?
3. A desk look is kept 15 minutes (unchanged). Longer?

## Checkpoint P0

About 10 minutes, no spend (two calls of the free daily Private Cloud Compute allowance).
1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin.
2. Quit and restart LocAI.
3. Terminal, LocAI-Studio folder: `npm run probe -- --stage afm-2 --sha <commit>`
4. The side-by-side: after asking TAI about a few desk objects in a conversation (within 15 minutes), go to LocAI › Hub › Decision Lab › TAI's models › Workbench › Try Apple on a picture › "Ask Apple about all of them", then mark each answer Right or Wrong. The probe's last step waits up to 20 minutes for the marks.
