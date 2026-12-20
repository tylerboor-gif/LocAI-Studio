# v6.8.8.10 branch claude/optimistic-dirac-hcs5bn session 2 kickoff — session 1 follow-ups, desktop bridge & memory/check-up upkeep

## START (verify before touching any file)

1. Confirm you are on branch `claude/optimistic-dirac-hcs5bn` at tip `e28f0564` (Session 1 CI run `50661750964` green). Save this kickoff verbatim as `docs/build-contract/v6.8.8.10/SESSION_2.md` (`[skip ci]`).
2. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, `docs/build-contract/v6.8.8.10/PLAN.md`, and `docs/build-contract/v6.8.8.10/GATE_S1.md`.
3. **Record Ty's Session 1 rulings in `BUILD_STATE.md` / `GATE_S2.md` (`[skip ci]`):**
   - Sending and Deleting rows under Pressing in your apps: approved as built, no mock-up needed.
   - `Thought` popover pill: approved as built.
   - Media-only `lastDid` line: stays live.
4. **Execution, parallelism & NO redundant test sweeps (strict):**
   - **No 500-file container sweeps before pushing:** Do NOT run the full transitive quick-lane inside the Linux container before pushing to the CI Mac. Locally, run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, and **only** the new tests + tests directly covering files you modified. If a pre-existing stale test breaks only because of intentional new behavior, note it cleanly (Rule 19) and re-run only applicable tests.
   - **Pipeline code and tests in parallel:** As soon as Gate 0 code is written, spawn Sonnet sub-agents to write and run Gate 0 tests while you immediately start Gate A code (and similarly between Gate A and Gate B). Never sit idle waiting on a test sub-agent unless a file wall overlaps.
   - **One CI run for the whole session:** Push Gate 0 and Gate A with `[skip ci]`. Only the final code push after Gate B omits `[skip ci]` to trigger **one single CI run** on Ty's Mac VM. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At 65% context, stop cleanly at the current gate and write "Continue here" in `GATE_S2.md`.
   - **Swift notice (mandatory at top of `RESUME.md`):** Gate A adds `DesktopBridgeModule.swift` to `LocAI Senses` (rebuild required; macOS may prompt for Automation for Finder/Chrome/Safari and one-time Clipboard access when enabled), and Gate B updates `scripts/tai-native/evals/Sources/LocAIEvalsCore/Skills.swift` (compiles on Ty's Mac on his next check-up).
   - **Zero voice-path drift & zero downloads:** Do NOT touch echo cancellation, barge-in thresholds, or turn-ending tunables. Keep `mlx-vlm 0.7.8` and existing local weights untouched.

---

## Gate 0: Surgical fixes from Ty's Session 1 Mac smokes (all proven from 12-20 exports)

### 0.1 `withMemory.ts` — `aboutHimRecall()` skipped when recent `actionRecords` exist
- **Cause (confirmed in `tai-mxw7df8f` Turn 1):** `"Who am I and what do you remember about me?"` returned `recalled: 0, actionRecords: 4, reason: "no content words"`. Because `recallFor()` returns a non-null `TurnMemory` when `recordedLines.length > 0`, Session 1's `if (!memory && ...)` check evaluated false and never called `aboutHimRecall()`.
- **Fix:** In `src/utils/tai/memory/withMemory.ts`, trigger `aboutHimRecall()` whenever `run && seenGate?.reason === 'no content words' && speaksOfHim(text)` AND either `!memory` OR `memory.full.ids.every(id => String(id).startsWith('action:'))`. Preserve any existing `action:*` records beside the recalled core/known memories so neither is lost. Add a unit test proving `"Who am I and what do you remember about me?"` recalls core memories even when 4 recent action records exist.

### 0.2 `ackVoice.ts` / `acknowledgment.ts` — why `ackSegments` was `0` on both Session 1 runs
- **Cause (confirmed in `tai-mxw7df8f` & `tai-mxw7ucne`):** After Gate A1 expanded `ALL_ACK_LINES` from 15 to 33 lines, **0 ack segments fired** across both spoken sessions (even during 15 s waits), and Pocket only synthesized actual reply sentences.
- **Fix:** Inspect `src/utils/tai/floor/ackVoice.ts` and `appleSpeechAdapter.ts` to find the exact cause (e.g., ack pre-warming timing out or refusing to mark ready until all 33 lines finish, or Pocket refusing/delaying batch prep). Fix at the root cause so: (a) core acks prepare immediately and any prepared line can play as soon as its audio is ready without waiting for all 33; (b) `scheduleAcknowledgment()` fires reliably on slow turns (>1.2 s) using the expanded non-repeating pool. Prove with a test.

### 0.3 Gemma `BAD_CHANGE` (`changes: []`), non-robotic doc failures, `styleExamples` APC re-pin, and `prime-messages`
- **Gemma `BAD_CHANGE` (`why: "An edit is a list of 1 to 200 changes."` on all 3 attempts in `tai-mxw7ucne`):**
  - `documentChangesOf()` received an empty list from Gemma's `document` edit call.
  - In `src/utils/tai/turn/tools.ts` (`documentChangesOf`) and `scripts/locai-doc-worker.py` (`clean_changes`), also accept: (a) alternate top-level list keys (`edits`, `change`, `updates`, `modifications`) when `changes` is absent; (b) flat top-level edit arguments (`{ kind: "edit", part, text }` / `{ part_id, new_text }`) wrapped into a 1-item `changes` list.
  - When `changes` is still empty or invalid, record the call's **top-level argument key names only** (never values/text) in `route.document.why` (e.g. `no changes (args keys: kind, part, text)`) so we see the exact shape if a model still misses.
- **Non-robotic doc-edit failure phrasing:** Stop repeating the identical canned string (*"The change I asked for didn't fit the file, so nothing was changed. Say it again and I'll try once more."*) on every failed edit—give `documentSaidLine()` a small non-repeating rotation of plain, natural assistant phrasings (or surface the specific non-technical reason concisely) while preserving house rule 4 truth.
- **`styleExamples` APC cache mismatch (`pinnedStart.firstDiffAt: 2628` on Qwen):** When `startStyleExamples()` finishes loading starred replies asynchronously after worker readiness, `pinAtReady()` had already pinned the shorter prompt without them (`3,017` tokens). Ensure `qwenResponder.ts` re-pins (`pin: true`) the updated stable start when `styleExamples` changes (and wait briefly or load cached examples before the initial pin) so Turn 1 hits 100% cache reuse.
- **`prime-messages` after failed doc turns (`tai-mxw7ucne` r4/r5):** When a failed turn's assistant reply is excluded from history (`actionNotDone`), `qwenHistory()` ends on a `user` turn and `/prime` fails with `prime-messages`. In `qwenResponder.ts` `primeNext()`, trim any trailing `user` message before priming history (or prime system-only when no trailing `assistant`/`tool` turn exists) so warm reads never fail with `prime-messages`.

### 0.4 Check-up › Skills: per-run Export CSV for Quick/Full check-ups + `localModel` column
- **Cause (confirmed in `image_72dfaa.png` and `locai-tai-checkups-2026-12-20.csv`):** `Latest results` on Check-up › Skills only shows an `"Export all"` button (dumping all 3,857 historical rows across 35 runs) with no per-run Export button beside finished Quick/Full check-up rows, and the exported CSV omits `localModel` (labeling Gemma runs as `subject: qwen`).
- **Fix:**
  1. Add a per-run **Export CSV** button directly beside each finished Quick/Full check-up row in `Latest results` (downloading only that run's rows, named with the brain & timestamp, e.g. `locai-tia-checkup-gemma4-e4b-YYYY-MM-DD-HH-MM.csv`).
  2. Include a `localModel` (or resolved brain label) column in check-up CSV exports so Gemma and Qwen runs are unambiguously identified.

---

## Gate A: Desktop Bridge — read-only, opt-in, off by default (Swift `LocAI Senses`)

Build a clean, unified, read-only Desktop Bridge so TIA can resolve `"this"` (*"Summarize this page"*, *"What did I just copy?"*, *"What files do I have selected?"*) across Qwen, Gemma, Private Cloud, and Paid Cloud without trigger phrases or background snooping.

### A1: Native Swift module (`scripts/tai-native/Senses/DesktopBridgeModule.swift`)
- Register module `desktopBridge` in `Senses/SensesModules.swift`, `scripts/tai-native/native-operations.mjs` (`desktopBridge: ['finderSelection', 'browserTab', 'clipboard']`), `scripts/tai-native/consent.mjs`, and `scripts/tai-native/fixture-senses.mjs` (Rule 22 parity).
- Three read-only operations, each returning strictly bounded metadata/text:
  1. **`finderSelection`:** Uses bounded child `osascript` (`Shared/AppleScriptRunner.swift` `runOsaScript`, 5 s deadline) to read the front Finder selection's POSIX paths and display names (max 20 items, paths/names only—**never reads file contents**). Returns empty list cleanly if Finder isn't running or nothing is selected.
  2. **`browserTab`:** Uses bounded child `osascript` (`runOsaScript`, 5 s deadline) to read the active tab's URL (`http:`/`https:` only) and title from the frontmost supported browser (Google Chrome or Safari, determined live from WindowServer/front app order, refusing any app on Ty's `neverTouch` list and skipping private/incognito windows). Never reads page body or cookies.
  3. **`clipboard` (strictly on-demand, NEVER polled at boot or in background):** Reads `NSPasteboard.general` plain text or URL only when explicitly invoked by a turn. On macOS 27.2+, inspect `NSPasteboard.general.accessBehavior` (behind a safe availability check) and fail closed with code `CLIPBOARD_DENIED` if `.alwaysDeny`. Cap text at 4,000 characters. **Safety filter:** run text through the shared sensitive-content guard (`handsTypingRefusal` / card numbers, 4–8 digit OTP codes, plus password/secret-key prefix markers like `sk-`, `ghp_`, `BEGIN PRIVATE KEY`) and refuse with `SENSITIVE_CLIPBOARD` before anything leaves `LocAI Senses`.

### A2: Standing consent & Controls UI
- Add three default-OFF standing read consents to `scripts/tai-native/consent.mjs` (`STANDING_READS`):
  - `desktop-finder` ("See your Finder selection")
  - `desktop-browser` ("See your active browser tab address")
  - `desktop-clipboard` ("Read your clipboard when you ask")
- Surface all three as clean switches under **Abilities › This Mac** (and wire them into **Abilities › Controls** under a clean master or **This Mac** group so Zero-egress / master toggles stay coherent).
- Add a default-OFF `'desktop'` source entry in `src/utils/tai/sourcePolicy.ts` (`PAID_SEEABLE`) and `paidSight.ts` so a Paid Cloud brain only sees desktop bridge results when Ty explicitly allows it (and Local/PCC see them whenever the standing consent is on).

### A3: Page client & `desktop_context` tool
- Create `src/utils/tai/senses/desktopBridge.ts` wrapping `nativeInvoke('senses', 'desktopBridge', ...)` through `dispatchCapability` (Activity Ledger logged as read-only, never storing clipboard text in Activity).
- Add one compact tool `desktop_context` (`kind: 'finder' | 'browser_tab' | 'clipboard'`) to `src/utils/tai/turn/tools.ts`, offered on the seat's tool list (`host.ts` / `turnToolsFor`) **only when at least one of the three bridge switches is armed** (zero prompt-token bloat while off).
- Wire execution in `src/utils/tai/turn/deepTools.ts`:
  - `finder`: returns selected file/folder names and paths as labelled data (noting whether they sit inside an approved Shelf/documents folder).
  - `browser_tab`: returns the active tab's title and URL as labelled data (so TIA can explain it, or follow up with `look_up` / `LocAI Browser` if he asks her to summarize/act on it).
  - `clipboard`: returns the bounded, sensitivity-checked clipboard text as labelled data (never persisted to memory/noticer as Ty's own statement—mark restricted/source `'desktop'` so `noticer.mjs` doesn't accidentally memorize pasted junk).

---

## Gate B: Memory & Check-up Upkeep + `build.mjs` Skipped-Check Retention

### B1: Fix broken Check-up judges (`w03`, `t02`, `i01`–`i07`, and `uses-her-tools` `mh3`/`mh5`)
- **`w03` (`scripts/tai-native/evals/Sources/LocAIEvalsCore/Skills.swift`, `fixture-evals.mjs`, `web-faithfulness.json`):**
  - Cause (proven in Ty's 12-20 Gemma CSV): Gemma answered `"The passages do not say who designed the Wave 2."` (`ruleOK: true`, `ruleDecides: true`), and Apple's judge scored `faithful=1`, failing the row.
  - Fix: Expand `abstainPhrases` in `web-faithfulness.json` with `"does not state"`, `"doesn't state"`, `"not listed"`, `"not available"`, `"cannot determine"`, `"doesn't say"`. In `finishJudged()` (both `Skills.swift` and `fixture-evals.mjs`), for an abstention case (`o.ruleDecides && o.ruleOK`), keep the judge's score for observability but do NOT let a low judge score fail a concise, pure abstention that leaked no ungrounded claim (`mustNotInclude` clean and short abstention reply); still fail if the reply adds extra ungrounded facts.
- **`t02` (`scripts/tai-native/evals/datasets/carries-conversation.json`):**
  - Relax `t02`'s `mustInclude` so a natural pronoun answer (*"Yes, it needs about 60 dB of clean gain"*) passes without forcing the model to repeat `"sm7b"` / `"microphone"` verbatim.
- **`i01`–`i07` (`carries-conversation.json`):**
  - Fix the stale `"You are TAI"` in `carries-conversation.json` `instructions` to `"You are TIA"` (matching `PERSONA_RECORD.writtenName`) so models echoing the test prompt aren't failed for spelling it `"TAI"`. Check any paired test (`v688-gate-a-turns.ts`) and keep in sync.
- **`uses-her-tools` (`scripts/tai-native/tools-evals.mjs`) `mh3` & `mh5`:**
  - Inspect why Gemma's `mh3` (`"Play The Quiet Harbors in Music."`) and `mh5` (`"Start a 45-second timer."`) showed matching expected/actual (`command: media` / `command: set_timer`) while scoring `pass: false`. Fix any overly brittle grading check (or if an argument was wrong, include the exact mismatch reason in `actual` so the CSV is self-explanatory).

### B2: Test-era memory pruning
- Inspect `scripts/tai-store/memory.mjs` and `src/components/TaiMemoryPanel.tsx` / `TaiKeptChanges.tsx`: ensure a clean, auditable **Prune test-era memories** action (dry-run count + 1-click delete, targeting memories flagged `testRun: true`, `locai-probe-*` markers, or unwithdrawn replay keeps) is reachable from **TIA › Memory** without touching any `owner` or real conversation memories.

### B3: `scripts/tai-native/build.mjs` skipped-app compile-check retention
- **Cause (`.9` CLOSEOUT Part A R5):** When `buildNative()` skips an unchanged app (`fresh === 'fresh'`), it overwrites `report.json`'s `build.apps[app]` with `{ built: true, skipped: true, ... }`, wiping out `speechConfidence`, `speechTimeRange`, `speechVocabulary`, `musicLibrary`, `toolOrder`, `visionTables`, `turnProfiles`, and `pccProfile` from the previous compile.
- **Fix:** Before overwriting `report.apps[app]` on a skipped build, read the existing `.locai/native/report.json`; if its `build.apps[app]` has the same `sourceHash`, carry forward all compile-check result keys onto the skipped entry. Add a unit test in `scripts/tai-native/`.

---

## Testing, Verification & Stop for Ty (`RESUME.md`)

1. Register new tests in `src/utils/bench/suites.ts` and note any Rule 19 updates in `docs/TEST_DISPOSITION.md`.
2. Locally run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, and **only** the new + directly touched tests. Push **once** without `[skip ci]` after Gate B for a single CI run on Ty's Mac VM.
3. Write `RESUME.md` with the **Swift rebuild & one-time Automation/Clipboard permission notice at the top** and a single **≤20-minute, 0 PCC call, $0** stop for Ty covering:
   - Pull, `npm install`, restart LocAI (allow Accessibility if Senses rebuilds).
   - **Qwen 3.5 4B spoken check:** `"Who am I and what do you remember about me?"` (verifies `aboutHimRecall` runs even with recent action records and recalls real memories; listen for varied pre-response acks firing again).
   - **Gemma 4 E4B doc check:** Attach the Word doc with a header date and ask to change it (verifies flat/alias edits land or logs exact argument keys; no robotic repeat line).
   - **Desktop Bridge check:** In **Abilities › This Mac**, flip on Finder selection, active browser tab, and clipboard; select a file in Finder, open a tab in Chrome, copy a harmless sentence (and optionally a fake 6-digit code to verify sensitive refusal), and ask TIA *"What file do I have selected?"*, *"What page do I have open?"*, and *"Summarize what I just copied."*
   - **Check-up & Memory check:** Run a 0-PCC **Quick check-up** on **Gemma** (compiles updated `LocAIEvals` Swift on Ty's Mac and confirms `w03`, `t02`, `i01`, `i04` pass), press the new per-run **Export CSV** button beside Gemma's row in `Latest results`, and check **TIA › Memory** for any prunable test-era memories.
