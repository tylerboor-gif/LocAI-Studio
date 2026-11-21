# v6.8.8 Gate M — TAI's memory learns only from Ty, plus five small probe fixes

**Status.** Built on branch `claude/zealous-lamport-joay5y`, checked on Linux only. **NOT owner-Mac acceptance.** The candidate is the branch tip named in the session report. NOT RELEASED · NOT QUALIFIED.

## Why

On 2026-11-21 Qwen answered "Where do I start?" with "three shelves above the studio desk for the small synths… you said earlier…". That is sentence 16 of the speed check (`scripts/probe/onit-script.json`).

The speed check types through the real composer. The voice probes have Ty speak scripted lines into a real conversation. Nothing marked those conversations as scripted. So the noticer kept the turns and a summary (an episode, tier `known`, never fading). Every use TAI made of a memory during them reinforced it (`PROMOTE_AFTER` 2 makes it `known`). Scripted lines became things TAI "remembered" about Ty.

## Item 1: scripted runs never feed memory

Files: `scripts/tai-store/memory.mjs`, `scripts/locai-tai-services.mjs`, `src/utils/tai/memory/{client,observer,learner}.ts`, `src/utils/tai/telemetry/speedScript.ts`, `scripts/probe/kit.mjs`.

- **Cause.** No record said a conversation was scripted.
- **The window.** The launcher keeps scripted windows in the memory store's settings table: `id`, `by` (`probe-kit` or `speed-check`), `startedAt`, `endedAt` (null while open). Timestamps only, never text. The last 50 are kept.
- **The route.** `/tai/memory/scripted`. POST `{action:'open', by}` gives `{window}`. POST `{action:'close', id}` gives `{window}`. GET gives `{windows, open}`.
- **A window cannot stay open.** An open window closes itself at 2 hours (`SCRIPTED_MAX_MS`) and is marked `timedOut`.
- **What counts as scripted.** A conversation that started inside a window (start at or after the window's start and at or before its end, or the window is still open).
- **For a scripted conversation:**
  - `session-ended` is accepted (200, `{skipped:'scripted-run'}`). Nothing is queued for the noticer. No noticed memory, no episode.
  - `used` with reinforce or confirmed is refused without error (`{memories: [], skipped}`).
  - The page now sends `sessionStartedAt` with each `used` call (`observer.ts`). A call without it is refused while any window is open. That is the safer reading.
- **TAI's own puts.** A put by `tai` (the "remember…" learner) while a window is open is refused without error (`{memory:null, skipped}`). `learner.ts` handles a null memory without a crash.
- **Each refusal is logged.** One line in the TAI learned log: action `skipped`, text "Skipped: a scripted run", no memory id. TAI memory › TAI learned shows it.
- **Never refused:** Ty's own put, edit, delete and correction.
- **Exempt:** the memory probe's own records (session and turn ids starting `locai-probe-`, `PROBE_MARKER`). `pickup-memory` keeps working.
- **The probe kit.** `runStage` opens a window at its start and closes it at its end, also when a step throws. It goes through `scripts/probe/probes/launcher-client.mjs` with a 3 s timeout. If the launcher cannot be reached (Linux CI, LocAI not running) the stage carries on. No probe file changed for this.
- **The speed check.** It opens a window (`speed-check`) before its first sentence and closes it when the part ends or is stopped. An unreachable launcher never stops the check.
- **The continuity part stays honest.** The thread carry (`memory/thread.ts`) reads the transcript store. The handover note is written from memory in idle time. Neither goes through the noticer. So `onit-a-thread` (continued or fresh, gap, carried turns, first sound) and `onit-a-handover-note` (written and loaded, sizes) still measure what their titles say. `onit-a-recall-topic` (recall queries on turn records) is unaffected.
- **One thing changes, and none of the three measures it.** After a scripted first conversation there is no episode. The carried thread brings the last two turns but no summary (`summarized` false). The handover note's "lately" section no longer lists the scripted conversation.
- **Known limit.** A conversation already open before the speed check or a stage starts is not scripted (it did not start inside a window). Its turns can still be noticed. Starting the speed check or a voice probe in a fresh conversation avoids it. This is a question for Ty (see RESUME).
- Tests: `tests/live-session/v688-gate-m-memory.ts`, `scripts/probe/gate-m.test.mjs`.

## Item 2: the forget button forgets everything TAI picked up by himself

Files: `scripts/tai-store/memory.mjs` (`pickedUpCounts`, `forgetNoticed`), `src/components/TaiMemoryPanel.tsx`.

- **Cause.** The old button removed only part of what TAI noticed. Conversation summaries and memories that had grown to `known` stayed.
- **Change.** It removes every live memory whose source is `tai-noticed`, whatever its tier, conversation summaries (kind `episode`) included. It keeps `owner`, `tai-learned`, `imported` and `tai-verified`.
- **One exception, the safer reading.** A noticed memory that Ty then asked TAI to remember in so many words is promoted to tier `core` (`promoteToCore`) without a `tai-learned` copy. It is kept. Question for Ty: does he want those gone too?
- **Label.** "Forget everything TAI picked up by himself" (shared Button).
- **The confirm.** Before deleting, it reads the counts from the store (GET `/tai/memory/forget-noticed`) and says: "This deletes everything TAI picked up by himself: N noticed, K now counted as known, and E conversation summaries. What you told him to remember, what you added, what was imported and verified records stay. It can't be undone."
- Nothing runs by itself. Ty presses Forget them.
- Tests: `tests/live-session/v688-gate-m-memory.ts`, `tests/mounted-ui/v6873-memory-screen.tsx`.

## Item 3: recall scores

Files: `withMemory.ts`, `sessionProtocol.ts`.

- **Cause.** Ty could see which memories were recalled (`ids`) but not how close each one was, so a wrong recall could not be told from a weak one.
- **Change.** `route.memory` gains `scores`: each recalled memory's raw similarity (the store's score before tier and recency weighting), rounded to two decimals, in the same order as `ids`. Numbers only.
- **Unchanged.** The floor (cosine above 0.2), the limit (12) and the ranking.
- Test: `tests/live-session/v688-gate-m-memory.ts`.

## Item 4: five probe fixes

**a. `desk2-where-to-start` is out of `open-1` and `talk-1`.** Its file and probe-list entry stay. Cause: Ty's ruling. A cold "where do I start?" needs context. The Raspberry Pi assembly scene is the 6.8.8.1 test.

**b. `afm2-picture-compare` is now a question.** Cause: the 20-minute poll waited on a table that only appears once desk looks exist (`src/components/insights/PictureCompare.tsx` returns nothing without looks). It now prints "In a conversation with the Desk Lab on, point at three or four objects one at a time and ask 'what is this?'; let TAI answer each", then the Workbench path (LocAI › Hub › Decision Lab › TAI's models › Workbench › Try Apple on a picture › "Ask Apple about all of them", mark each Right or Wrong). Then it asks "Type y when every answer is marked (s to skip)" and reads the row once. `s` gives not run, OWNER_SKIPPED. The poll is gone. With `--no-ask` it reads once.

**c. A run with `--only` gets its own receipt comment.** Cause: a one-step run replaced the full stage's receipt comment for the same commit. `receiptKey(commit, stage, only)` appends `:only.<sorted steps>` (a 16-character hash of them if the key would pass 120 characters). A full stage run keeps `probe:<sha>:<stage>`. The outbox file for `--only` is still the stage's (`<sha>-<stage>.json`), unchanged in this gate.

**d. NOT DONE. The planner's premise was wrong.**
- Putting `tests/support/capability-rows-layout/entry.tsx` on one line in the test's header comment changes nothing. The quick lane strips comments before reading paths (`scripts/quick-lane.mjs` `pathTokens` → `stripComments`). The test names only `tests/support/capability-rows-layout/run.mjs` in code. `run.mjs` reaches `entry.tsx` with `join(here, 'entry.tsx')`, which the lane does not read.
- The D1R and Gate C layout tests are no different. Changing `tests/support/rail-layout/entry.tsx` (Gate C) gives the same UNCOVERED (checked).
- `node scripts/quick-lane.mjs --base 9d1b565ed51a8b7aa0d62122815e055fd65e820b --plan-only --json` still lists UNCOVERED for `capability-rows-layout/entry.tsx`.
- A fix would be a string literal naming the entry path in the test's code, or the lane treating a support folder's `run.mjs` as covering its siblings. Left for the planner.

**e. `talk-lib.mjs` wording.** Cause: the steps named a path that is not where the screen is. It now says "LocAI › Hub › Test Lab › What TAI can do › Discover capabilities › The Hub" and "In LocAI › Hub › Test Lab, choose Qwen + Apple Intelligence and start a new voice conversation."

## Tests changed to the new promises (not weakened)

- `tests/mounted-ui/v6873-memory-screen.tsx`: the forget section is rewritten (counts, label, noticed, promoted-known and summary removed; owner and imported stay). The episode-delete check moved before it.
- `scripts/probe/afm-2.test.mjs` and `scripts/probe/k2-probe-truth.test.mjs`: the wait became a question. "Zero marks never pass" is kept.
- `scripts/probe/open-1.test.mjs` and `talk-1.test.mjs`: stage lists; talk place.
- Found and fixed in passing: two checks in `tests/storage-integrity/v6873-memory-tiers.ts` (`supersede_correct_and_forget_noticed`, `using_a_memory_core_first_and_confirm_once`) were sync `proves()` around an async body, so nothing after their first await was checked. Both now `await provesAsync`, and both pass. The observer's expected `used` calls include `sessionStartedAt`.
- New: `tests/live-session/v688-gate-m-memory.ts` (registered in `V688_REGRESSIONS`; claims `v688.m.scripted_runs`, `v688.m.forget_what_tai_picked_up`, `v688.m.recall_scores` declared in `planIntent.ts`) and `scripts/probe/gate-m.test.mjs`.

## Not in this gate (unchanged)

`src/utils/tai/brains/`, `router/`, `persona.ts`, the Swift Apple files (Gate P1, including the untrue `escalationReason` at `hybridBrain.ts:538`), Desk Lab and Senses files, the recall floor and limit, anything in the Hub.

## Test results

Linux container only.

- `npm run typecheck`: pass.
- `node scripts/boot-check.mjs` (builds the app): BOOT CHECK PASS, 62 views, 0 failed.
- `node scripts/preflight.mjs`: PREFLIGHT_METADATA_PASS.
- `npm run test:quick -- --pre-push`: PRE-PUSH PASS, the boot check and 203 test files (2 NOT RUN, need macOS: `tai-senses.ts`, `v686-mic.ts`). 400 files left to the push (sandbox-ci). For the milestone run it lists: E1 `src/utils/bench/suites.ts` (from earlier work on this branch against `origin/main`, not this registration, which alone reads REGISTERED against HEAD), UNCOVERED `scripts/boot-check.mjs`, and UNCOVERED `entry.tsx` of all three layout tests (capability-rows, desk-capture, rail), which bears out item 4d.
- New: `tests/live-session/v688-gate-m-memory.ts` 8/8 pass (each claim checked to fail with its fix reverted); `scripts/probe/gate-m.test.mjs` 5/5 pass.
- Touched: `v6873-memory-tiers.ts`, `v6873-memory-screen.tsx`, all `scripts/probe/*.test.mjs` and `scripts/tai-store/*.test.mjs` (433/433; one earlier full run had `onit-close.test.mjs` cancelled under load, which then passed alone three times and in the full re-run; it does not use anything changed here), and the related `tai-memory`, `v6874-*` continuity and speed-check, `v6853-reissue-truth`, `v6862-gate-s-r3`, `v688-k2-probe-truth`, `tai-memory-panel`, `v6874-continuity-ui`, `v6862-capability-surfaces`, `v6872-insights-health`, `tai-memory-store`: all pass.
- Not run here: Swift, anything on Ty's Mac.

## Ty's owner check (about 5 minutes, no spend)

1. GitHub Desktop › claude/zealous-lamport-joay5y › Pull origin. Quit and restart LocAI.
2. LocAI › Hub › Test Lab › TAI Activity › TAI memory › the forget button: read the counts, then press it or not.
3. Have one short ordinary conversation and export its transcript: route.memory shows scores.
4. The next time any probe stage runs, TAI memory › TAI learned shows "Skipped: a scripted run", and nothing new is noticed from it.
