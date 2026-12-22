# v6.8.8.10 session 1 kickoff — `.9` debt closeout, assistant feel & earned autonomy

## START (verify before touching any file)

1. Confirm `v6.8.8.9` (PR #128) is merged into `main` (`git log main -n 3 --oneline` shows the `6.8.8.9` merge). If not merged, **STOP** and tell Ty before creating a branch.
2. Branch off `main` for `v6.8.8.10`.
3. Read `docs/HOUSE_RULES.md`, `docs/LocAI_CODEMAP.md`, `docs/TESTING.md`, and `docs/build-contract/v6.8.8.9/CLOSEOUT.md`.
4. Save the locked `v6.8.8.10` plan verbatim as `docs/build-contract/v6.8.8.10/PLAN.md` and this kickoff as `docs/build-contract/v6.8.8.10/SESSION_1.md` (`[skip ci]`).
5. **Process rules:**
   - Fresh Opus builder writes production code; Sonnet sub-agents write tests, paperwork, and read red CI runs.
   - Push at the end of every gate; never wait on CI. Paperwork commits carry `[skip ci]`.
   - At 65% context, stop cleanly at the current gate and write "Continue here" in `GATE_S1.md`.
   - **Swift notice:** Gate B modifies `scripts/tai-native/Senses/HandsRules.swift` (Rule 22 parity with `hands-acts.mjs`). Announce the Swift change at the very top of `RESUME.md` because macOS may re-prompt for Accessibility.
   - **Zero voice-path drift:** Do NOT touch echo cancellation, barge-in thresholds, or turn-ending tunables.
   - **Zero model/Python downloads:** Keep `mlx-vlm 0.7.8` and existing local model weights untouched.

---

## Gate 0: Closeout fixes from v6.8.8.9 acceptance (all proven from Ty's 12-19/12-20 exports)

### 0.1 `commandRead.ts` — stop hijacking plain questions & Notes, and skip on attached docs
- **Cause:**
  1. In `src/utils/tai/router/commandRead.ts`, `commandOutcome()` accepts `add_event`/`add_reminder` whenever `draftOf()` returns `d.read > 0` even with no day/time/intent. On 12-20 this caused `"I want to bake bread this weekend. What flour should I buy?"` (`g1`) to fire `add_event` on both replays, and `"Write/Type milk and eggs in notes."` to fire `add_reminder` instead of reaching Gemma.
  2. When a document is attached/in-play (`context.document`), `commandRead` ran for 4.9–5.2 s just to return `in_app` before Qwen/Gemma even started.
- **Fix:**
  1. Tighten `commandRead.ts` (`add` tool check / `commandOutcome` / `settle`) so: (a) a turn ending in `?` asking a general question (no explicit calendar/reminder ask) never fires `add_event`/`add_reminder`; (b) a turn naming an app to type/write in (`in_app` / Notes) never gets misrouted to `add_reminder`; (c) `add_reminder` with neither a day nor a time (and no explicit reminder phrasing) routes to the deep brain instead of popping a reminder card. Re-read against Ty's committed fixture (`scripts/probe/fixtures/command-read-28c70b47.jsonl`) and both sample sets (`command-samples.json`, `command-samples-held.json`) before pushing—report exact before/after counts in `GATE_S1.md` with zero new false starts.
  2. Where `commandRead` is invoked in `hybridBrain.ts` / `router.ts`, skip the on-device command read immediately whenever a document is attached or actively in play on the turn (`route.commandFirstSkipped = 'document-in-play'`).

### 0.2 `"Who am I?"` memory recall under `deep-first`
- **Cause:** `src/utils/tai/memory/withMemory.ts` already implements `aboutHimRecall()` for open questions about Ty with no topic nouns (`no content words`), but it only triggers when Apple's old `split`-mode routing decision sets `about_ty: true`. Under `deep-first`, that decision is skipped, so `"Who am I and what do you remember about me?"` returned `recalled: 0` on both Qwen and Gemma.
- **Fix:** Wire `aboutHimRecall()` so when `deep-first` skips the routing decision and ordinary recall returns `recalled: 0` with `reason: 'no content words'` (or on an open self-referential question about Ty/what she remembers), `aboutHimRecall()` supplies up to `ABOUT_HIM_MAX` eligible core/known memories cleanly—without adding a fragile phrase list that triggers on greetings like `"Hey, what's up?"` or `"Thanks."`. Verify with tests that `"Who am I and what do you remember about me?"` recalls core memories while `"Hey, what's up?"` and `"Thanks."` do not bloat context.

### 0.3 Local prefix-cache race (`prime-busy`), tool-ended prime, `topK: null`, and silent `deepTools` empty reply
- **Cause:**
  1. `scripts/locai-qwen-service.mjs` (`pinAtReady`) and `src/utils/tai/qwenResponder.ts` (`prepare()` → `prime()`) both fire `/prime` on worker readiness, causing `409 prime-busy` and pushing Qwen's `herWords` phraser past its 1.5 s bound.
  2. `scripts/locai-qwen-worker.py` `validate_prime()` rejects conversations ending on `role: "tool"`.
  3. `src/utils/tai/qwenResponder.ts` `samplingFields()` omits `topK` when `null`, causing the worker (`body.get("topK", DEFAULT_TOP_K)`) to silently fall back to Gemma's profile `64` instead of `"none"`.
  4. In `src/utils/tai/turn/deepTools.ts`, when a Mac command call parses as empty (`!macRun.length`), the fallback asks the seat again with `keepTools: true`; if the model emits another tool call with zero text (Gemma `"Pause."` on 12-20), the turn ends as a silent `empty-reply`.
- **Fix:**
  1. In `locai-qwen-service.mjs` / `qwenResponder.ts`, coalesce concurrent identical `/prime` requests (or let the browser's `prime()` await/reuse an in-flight `pinAtReady()` of the same key instead of returning `409 prime-busy`). Also prevent a timed-out `herWords` request from blocking the next turn's warm read (`busy-generating`) by cancelling cleanly on timeout.
  2. Allow `validate_prime()` in `locai-qwen-worker.py` to accept a conversation ending in `role: "assistant"` OR `role: "tool"`.
  3. In `qwenResponder.ts` `samplingFields()`, send explicit `topK: null` whenever the owner's sampling explicitly selects `"none"`, and ensure `locai-qwen-worker.py` `validate_sampling()` treats explicit `topK: null` as no `top_k` sent to `mlx_vlm`.
  4. In `deepTools.ts`, when `!macRun.length`, ask the fallback reply with `turnTools: undefined` (or fall back to `NO_WORDS_LINE` if empty), guaranteeing no live turn ever ends completely silent.

### 0.4 Gemma document edits (`BAD_CHANGE`) & image token math
- **Cause:** On 12-20 Gemma called `document` (`op: "edit"`) twice and `locai-doc-worker.py` `clean_changes()` failed with `BAD_CHANGE`, while `deepTools.ts` did not record the worker's error message on the route. `DOCUMENT_TOOL` (`src/utils/tai/turn/tools.ts`) leaves all fields inside `changes.items` optional, and `locai-qwen-worker.py` `image_tokens()` hardcodes Qwen3-VL's 32×32 patch sizing for every profile.
- **Fix:**
  1. Record the bounded error reason (`error` string from `locai-doc-worker.py`, max 160 chars, no document content) on `route.document.why` whenever a doc call fails.
  2. Clarify `DOCUMENT_TOOL`'s `changes` schema in `turn/tools.ts` (`part`, `op`, `text` clearly described; harmless aliases like `new_text` / `newText` / `part_id` / `id` normalized cleanly in `locai-doc-worker.py` `clean_changes()`, and `changes` parsed if a small model serializes the array as a JSON string).
  3. Make `image_tokens()` in `locai-qwen-worker.py` profile-aware (using Gemma's vision token budget when `model_type == "gemma4"`, keeping Qwen's exact arithmetic for `qwen3_5`).

### 0.5 Check-up › Skills Export, `PreviewPane` lattice reset & Grok Realtime user transcripts
- **Check-up › Skills Export:** In `src/components/insights/InsightsSkills.tsx` and `CheckRunCard.tsx` / `useCheckRun.ts`, surface per-brain **Export CSV** directly beside each brain's latest Conversation Replay result on the **Skills** tab (not buried only in Workbench), and ensure any completion/results banner explicitly names the brain that ran (`Qwen 3.5 4B`, `Gemma 4 E4B`, etc.).
- **PreviewPane lattice & stage overlap:** In `src/components/PreviewPane.tsx`, dispatch `window.dispatchEvent(new Event(SURFACE_LAYOUT_EVENT))` (`src/surface/useSurfaceVoid.ts`) whenever `PreviewPane` opens, closes, or finishes resizing (both immediately and on the next animation frame after layout settles) so the void lattice snaps back around the composer cleanly. Also adjust the lookup-result card (`Done · step 3`) positioning/z-stacking so it does not overlap the transcript when the stage narrows.
- **Grok Realtime truncated user transcripts:** In `src/utils/tai/xaiRealtimeAdapter.ts`, stop locking the first interim `conversation.item.input_audio_transcription.completed` event as a single final turn when xAI emits multiple snapshots for the same `item_id` (or updates before `response.created`). Buffer/merge per `item_id` and emit `user.final` with the complete accumulated text when the turn closes (`response.created` / `speech_stopped` / next item), so both the transcript and `keepRealtimeTurn` receive Ty's full sentences.

---

## Gate A: Killing the "Alexa" feel

### A1: Varied immediate pre-response acks (`floor/acknowledgment.ts`, `ackVoice.ts`)
- Inspect the current ack phrase list and selection logic in `src/utils/tai/floor/acknowledgment.ts` and `ackVoice.ts`.
- Expand the immediate spoken ack pool with natural, brief, casual-assistant variations (kept short and TTS-friendly, matching `PERSONA_RECORD` and Ty's casual style), add a non-repeating shuffle/cooldown window (never repeat the last 4 acks), and avoid stacking an ack + duplicate spoken bridge lead-in on `look_up` turns (e.g., when the model already speaks `"I'll look up..."`, do not also read `"Checking the schedule..."` on top of it).

### A2: One-word media controls (`Pause`, `Skip`, `Stop`, `Resume`) on-device
- In `src/utils/tai/router/commandRead.ts` and `router.ts`, enable media-only `lastDid` context (`lastDidOf()` restricted strictly to when the last done Mac command was `play` or `media`) so bare `"Pause."`, `"Resume."`, `"Skip."`, and `"Stop."` after playback resolve fast on-device without bouncing to the deep brain.
- Re-read against both command sample sets (`command-samples.json`, `command-samples-held.json`) and confirm **0 added false starts** on non-command turns.

### A3: Thinking shown in transcript, never spoken
- **Worker & Paid brains:**
  - In `scripts/locai-qwen-worker.py`, update `VisibleText` / `ToolCatcher` so text captured inside `<|channel>thought ... <channel|>` or `<think> ... </think>` is emitted as bounded `{ type: "thought", text }` NDJSON frames (capped at 4,000 chars per turn) while still 100% excluded from `{ type: "text" }` frames.
  - In `src/utils/tai/brains/paidBrain.ts`, forward Claude/Gemini thinking chunks (when returned by the provider) as the same `{ type: "thought", text }` stream frames.
  - In `src/utils/tai/qwenResponder.ts` and `sessionProtocol.ts`, collect `thoughtText` on the assistant turn record via an optional `onThought` callback—**strictly isolated from `onText`, Pocket TTS, `heardText`, rolling summaries, `noticer`, and next-turn history**.
- **UI retrofit:** Inspect how thinking bubbles are rendered in Interact/Projects/Roundtable (`src/components/MessageContent.tsx`, `Conversation*`, `RoundtableWorkspace.tsx`) and retrofit that same collapsible `"Thought"` UI block onto TIA's transcript (`src/components/tai/TaiConversation.tsx`), collapsed by default behind a subtle 1-line toggle in the assistant's style.

### A4: Favorited replies as cached style exemplars
- Read up to 3 of Ty's starred replies (`src/utils/tai/teacher/favorites.ts` / launcher `locai-tai-example/1` rows with `favorite: true`, strictly non-restricted, bounded to ≤600 chars total) and inject them into the **slow** layer of `src/utils/tai/qwenPrompt.ts` as style/cadence examples (`"Examples of tone and brevity Ty likes:"`).
- Because they live in the slow layer, they warm-cache once inside APC (`PinnedOrder`) with zero per-turn cache busting—assert cache stability and token cost (<200 tokens) in tests.

---

## Gate B: Earned autonomy relaxation (Swift touched — announce in `RESUME.md`)

- **Hard safety invariants (unchanged, never relaxable):** `SENSITIVE_FIELD` (passwords/cards/OTPs), `neverTouch` apps, Luhn card blocking (`handsTypingRefusal`), and `pay` (`not-offered` in Desktop Hands).
- **Policy rule (`scripts/tai-native/hands-acts.mjs` + `scripts/tai-native/Senses/HandsRules.swift`):**
  - Extend `handsPressConsent(category, pressing, windowSensitive, relaxed)` (and its Swift twin in `HandsRules.swift`, held equal by `hands-acts.test.mjs` per Rule 22) with independent `'ask' | 'free'` policies for `send` and `delete` (both default `'ask'` / `'card'`).
- **Visible earned streak + immediate toggles (`src/components/HandsAbilities.tsx`, `src/utils/tai/hands/appHands.ts`, `src/utils/tai/capabilities/controls.ts`):**
  - Compute a live trust counter from the Activity Ledger (e.g., *"X verified presses · Y undone"* and an earned-streak indicator at ≥10 clean verified presses with 0 undone).
  - Render immediately toggleable `"Ask first"` / `"On her own"` controls for **Sending** and **Deleting** under **Abilities › This Mac › Pressing in your apps**, clearly showing the earned streak beside them (immediately toggleable regardless of count, per Ty's ruling).
  - Wire both switches into the **Her hands in your apps** master in `controls.ts` so toggling the master off remembers and restores them cleanly.

---

## Testing, Verification & Stop for Ty (`RESUME.md`)

1. Register all new tests in `src/utils/bench/suites.ts` and `docs/TEST_DISPOSITION.md` (Rule 19 rewrites noted explicitly).
2. Run `npx tsc -b`, `node scripts/preflight.mjs --runs-ci`, and all affected tests locally; push cleanly so CI compiles `HandsRules.swift` and passes all four native simulations.
3. Write `RESUME.md` with **Swift rebuild notice at the top** and a single **≤20-minute, 0 PCC call, $0** stop for Ty covering:
   - Pull, `npm install`, restart LocAI (note macOS Accessibility prompt if Senses rebuilds).
   - Quick spoken session with **Qwen 3.5 4B**: `"Who am I and what do you remember about me?"` (recalls real memories), `"Play Dance Gavin Dance."` → `"Pause."` → `"Resume."` (fast, varied natural acks, no silence), `"Type milk and eggs in Notes."`.
   - Quick spoken session with **Gemma 4 E4B**: `"Type milk and eggs in Notes."` (reaches Gemma, not Reminders), `"Pause."` (no silent empty reply), attach Word file and edit the header date (succeeds or reports exact reason; Preview opens and closing Preview snaps the stage lattice cleanly back around the composer).
   - **Check-up › Skills**: confirm per-brain **Export** button sits directly on Skills with the brain clearly named.
   - **Abilities › This Mac › Pressing in your apps**: confirm the earned-streak readout and immediately toggleable `Ask first` / `On her own` controls for Send and Delete (and that toggling the Hands master off/on remembers them).
   - Brief Grok Realtime check (2 turns, a few cents): confirm user transcripts save complete sentences instead of 3-word truncations.

---

## Addendum (Ty, 12-20, during session 1)

5. **Execution & parallelism rules (no sitting idle):**
   - **Pipeline code and tests in parallel:** As soon as Gate 0 code is written, spawn Sonnet sub-agents in parallel to write and run Gate 0's tests (`tests/live-session/`, `tests/mounted-ui/`, `scripts/**/*.test.mjs`) while you **immediately start coding Gate A**—never sit idle waiting for a test sub-agent unless a file wall overlaps. Do the same between Gate A and Gate B.
   - **Independent file walls for parallel lanes:** Inside Gate 0, UI papercuts (`InsightsSkills.tsx`, `PreviewPane.tsx`) and Grok Realtime (`xaiRealtimeAdapter.ts`) share no files with local-model/router fixes and can run concurrently on parallel sub-agents as long as you read every diff before committing.
   - **One CI run for the whole session:** Push Gate 0 and Gate A with `[skip ci]` once their code + Sonnet tests pass locally. Only the final code push after Gate B (holding Gate 0 + A + B code and tests) omits `[skip ci]` to trigger **one single CI run**. Paperwork commits carry `[skip ci]`.
   - **Context guard:** At 65% context, stop cleanly at the current gate and write "Continue here" in `GATE_S1.md`.
   - **Swift notice:** Gate B modifies `scripts/tai-native/Senses/HandsRules.swift` (Rule 22 parity with `hands-acts.mjs`). Announce this at the top of `RESUME.md` because macOS may re-prompt for Accessibility.
   - **Zero voice-path drift & zero downloads:** Do NOT touch echo cancellation, barge-in thresholds, or turn-ending tunables. Keep `mlx-vlm 0.7.8` and existing local weights untouched.

---

## Second addendum (Ty, 12-20, during session 1)

Ty, in his words: "when re-running tests for pre-push or failed CI runs, only make changes where the failure was from the code and not a stale test. Note failed stale tests, do not re-run them. Only re run tests that are applicable to new or changed code. Every single test in the pre-push or CI suite are not always applicable"

It came after this session's push check; the three fixes from that check (`f5675f64`) were already made.
